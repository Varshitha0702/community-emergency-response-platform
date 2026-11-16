/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { DashboardView } from './components/DashboardView';
import { SOSEmergencyView } from './components/SOSEmergencyView';
import { IncidentsView } from './components/IncidentsView';
import { ContactsView } from './components/ContactsView';
import { GuardiansView } from './components/GuardiansView';
import { RespondersView } from './components/RespondersView';
import { CommunityRequestView } from './components/CommunityRequestView';
import { NotificationsView } from './components/NotificationsView';
import { ProfileView } from './components/ProfileView';
import { AdminView } from './components/AdminView';
import { EmergencyChatModule } from './components/EmergencyChatModule';
import { AuthModal } from './components/AuthModal';
import { OnboardingChecklist } from './components/OnboardingChecklist';
import { OfflineBanner } from './components/OfflineBanner';
import { PwaReloadPrompt } from './components/PwaReloadPrompt';
import {
  User,
  EmergencyContact,
  Incident,
  NotificationItem,
  CommunityAssistanceRequest,
} from './types/api';
import { apiService } from './services/api';
import { emergencyAlarm } from './services/audio';
import {
  subscribeToCrossDeviceAlerts,
  validateFirestoreConnection,
  silenceAlarmForAllDevices,
  broadcastAlertToFirestore,
  updateAlertInFirestore,
  FirestoreEmergencyAlert,
} from './services/firebase';
import {
  ShieldAlert,
  Volume2,
  VolumeX,
  Radio,
  ArrowRight,
  MapPin,
  Clock,
  X,
  Flame,
  BellOff,
} from 'lucide-react';

export default function App() {
  const [currentTab, setCurrentTab] = useState<string>('dashboard');
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isInitializing, setIsInitializing] = useState(true);
  const [contacts, setContacts] = useState<EmergencyContact[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [communityRequests, setCommunityRequests] = useState<CommunityAssistanceRequest[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [selectedIncident, setSelectedIncident] = useState<Incident | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'welcome' | 'login' | 'register'>('welcome');
  const [showChecklistModal, setShowChecklistModal] = useState(false);
  const [isAlarmPlaying, setIsAlarmPlaying] = useState(false);
  const [isFirebaseConnected, setIsFirebaseConnected] = useState(true);
  const [liveFirebaseAlerts, setLiveFirebaseAlerts] = useState<FirestoreEmergencyAlert[]>([]);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [throttleMessage, setThrottleMessage] = useState<string | null>(null);

  // Listen to API Rate Limit / Throttle notifications
  useEffect(() => {
    const unsub = apiService.onThrottleStateChange((isThrottled, waitSec) => {
      if (isThrottled) {
        setThrottleMessage(`API Request Throttled: Retrying allowed in ${waitSec} seconds.`);
      } else {
        setThrottleMessage(null);
      }
    });
    return unsub;
  }, []);

  const prevActiveIncidentCountRef = useRef<number>(0);

  // Validate Firestore Connection on initial mount
  useEffect(() => {
    validateFirestoreConnection()
      .then((ok) => setIsFirebaseConnected(ok))
      .catch(() => setIsFirebaseConnected(false));
  }, []);

  // Real-time Firebase Cross-Device Sounding Listener
  // Automatically triggers audio siren and high-priority visual alert across all devices when any resident triggers SOS
  useEffect(() => {
    const unsubscribe = subscribeToCrossDeviceAlerts((alerts) => {
      setLiveFirebaseAlerts(alerts);
      const activeSoundingAlert = alerts.find(
        (a) => a.sound_alarm && (a.status === 'OPEN' || a.status === 'ACTIVE_RESPONSE')
      );

      if (activeSoundingAlert) {
        emergencyAlarm.unlockAudio();
        emergencyAlarm.playEmergencySiren();
        setIsAlarmPlaying(true);
      } else {
        // If all active alerts have been silenced or resolved, mute siren
        if (isAlarmPlaying) {
          emergencyAlarm.stopEmergencySiren();
          setIsAlarmPlaying(false);
        }
      }
    });

    return () => unsubscribe();
  }, [isAlarmPlaying]);

  // Authoritative data refresh from real Django REST backend
  const refreshData = useCallback(async () => {
    try {
      const [loadedContacts, loadedIncidents, loadedCommunityRequests, loadedNotifications] =
        await Promise.all([
          apiService.getEmergencyContacts(),
          apiService.getIncidents(),
          apiService.getCommunityRequests(),
          apiService.getNotifications(),
        ]);

      setContacts(loadedContacts);
      setIncidents(loadedIncidents);
      setCommunityRequests(loadedCommunityRequests);
      setNotifications(loadedNotifications);
      setSelectedIncident((prev) => (prev ? loadedIncidents.find((i) => i.id === prev.id) || prev : null));

      const activeCount = loadedIncidents.filter(
        (i) => i.status === 'OPEN' || i.status === 'ACTIVE_RESPONSE'
      ).length;

      // Fallback sound trigger if Firebase is blocked by browser network policy
      if (activeCount > prevActiveIncidentCountRef.current && activeCount > 0 && !isAlarmPlaying) {
        emergencyAlarm.unlockAudio();
        emergencyAlarm.playEmergencySiren();
        setIsAlarmPlaying(true);
      } else if (activeCount === 0 && isAlarmPlaying) {
        emergencyAlarm.stopEmergencySiren();
        setIsAlarmPlaying(false);
      }

      prevActiveIncidentCountRef.current = activeCount;
    } catch (err) {
      console.warn('[Sync] Could not refresh authoritative state:', err);
    }
  }, [isAlarmPlaying]);

  // Initial Auth Session Check
  useEffect(() => {
    const init = async () => {
      setIsInitializing(true);
      const user = await apiService.initSession();
      setCurrentUser(user);
      if (user) {
        await refreshData();
      }
      setIsInitializing(false);
    };
    init();
  }, [refreshData]);

  // Real-time Event Delivery: SSE stream with resilient polling fallback
  useEffect(() => {
    if (!currentUser) return;

    let isSubscribed = true;
    let pollInterval: ReturnType<typeof setInterval> | null = null;

    const startPollingFallback = () => {
      if (pollInterval) return;
      let isPollingInProgress = false;

      pollInterval = setInterval(async () => {
        if (!isSubscribed || isPollingInProgress) return;
        if (apiService.isThrottled()) return;

        isPollingInProgress = true;
        try {
          const { events } = await apiService.pollEvents();
          if (isSubscribed && events && events.length > 0) {
            await refreshData();
          }
        } catch {
          // ignore transient polling errors
        } finally {
          isPollingInProgress = false;
        }
      }, 10000); // Respectful 10-second non-overlapping polling interval fallback
    };

    // Attempt SSE stream first
    const sseStarted = apiService.startSSEStream(
      async () => {
        if (isSubscribed) {
          await refreshData();
        }
      },
      () => {
        // SSE disconnected -> fall back to polling
        if (isSubscribed) {
          startPollingFallback();
        }
      }
    );

    // If SSE could not be started, run polling fallback immediately
    if (!sseStarted) {
      startPollingFallback();
    }

    return () => {
      isSubscribed = false;
      apiService.stopSSEStream();
      if (pollInterval) {
        clearInterval(pollInterval);
      }
    };
  }, [currentUser, refreshData]);

  const handleLogout = () => {
    apiService.logout();
    setCurrentUser(null);
    setContacts([]);
    setIncidents([]);
    setCommunityRequests([]);
    setNotifications([]);
    setSelectedIncident(null);
    emergencyAlarm.stopEmergencySiren();
    setIsAlarmPlaying(false);
    setShowAuthModal(true);
    setAuthModalMode('login');
  };

  const handleSOSCreated = (newIncident: Incident) => {
    refreshData();
    setSelectedIncident(newIncident);
    setCurrentTab('incidents');
    setIsAlarmPlaying(true);

    // Instantaneously broadcast to Firebase Firestore for sub-second cross-device sounding
    broadcastAlertToFirestore({
      incident_id: newIncident.id,
      resident_id: currentUser?.id,
      resident_name: `${currentUser?.first_name || ''} ${currentUser?.last_name || ''}`.trim() || currentUser?.username || 'Resident',
      flat_display: newIncident.flat_display || currentUser?.flat_number || 'Community Unit',
      category: newIncident.category || 'GENERAL_EMERGENCY',
      message: newIncident.message || 'One-Tap SOS Activated',
      status: 'OPEN',
      sound_alarm: true,
      latitude: newIncident.latitude ? Number(newIncident.latitude) : null,
      longitude: newIncident.longitude ? Number(newIncident.longitude) : null,
      created_at: new Date().toISOString(),
    }).catch((err) => console.warn('[Firebase] Broadcast SOS error:', err));
  };

  const handleSilenceAllDevices = async (incidentId: number) => {
    emergencyAlarm.stopEmergencySiren();
    setIsAlarmPlaying(false);
    try {
      await silenceAlarmForAllDevices(incidentId);
    } catch (err) {
      console.warn('[Firebase] Failed to silence remote devices:', err);
    }
  };

  const handleSelectIncidentById = (id: number) => {
    const inc = incidents.find((i) => i.id === id);
    if (inc) {
      setSelectedIncident(inc);
      setCurrentTab('incidents');
    }
  };

  const toggleAlarmSound = () => {
    emergencyAlarm.unlockAudio();
    if (isAlarmPlaying) {
      emergencyAlarm.stopEmergencySiren();
      setIsAlarmPlaying(false);
    } else {
      emergencyAlarm.playEmergencySiren();
      setIsAlarmPlaying(true);
    }
  };

  const unreadNotificationsCount = notifications.filter((n) => !n.is_read).length;
  const activeIncidents = incidents.filter(
    (i) => i.status === 'OPEN' || i.status === 'ACTIVE_RESPONSE'
  );
  const primaryActiveIncident = activeIncidents[0] || null;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col font-sans selection:bg-red-600/20 selection:text-red-900">
      {/* PWA Offline Connectivity Banner (Milestone 3 Requirement 9) */}
      <OfflineBanner />

      {/* Rate Limit / Throttling Notice Banner */}
      {throttleMessage && (
        <div className="bg-amber-600 text-white px-4 py-2 text-xs font-semibold flex items-center justify-between sticky top-0 z-50 shadow-md">
          <div className="flex items-center space-x-2">
            <span className="w-2 h-2 rounded-full bg-white animate-ping" />
            <span>{throttleMessage}</span>
          </div>
          <button
            onClick={() => {
              apiService.resetThrottleBackoff();
              setThrottleMessage(null);
              refreshData();
            }}
            className="bg-amber-800 hover:bg-amber-900 text-white px-2.5 py-1 rounded text-[11px] font-bold"
          >
            Reset Rate Limit &amp; Retry
          </button>
        </div>
      )}

      {/* 1. FLASHING HIGH-CONTRAST EMERGENCY ALARM BANNER (Across all views when active SOS is in progress) */}
      {primaryActiveIncident && (
        <div className="bg-red-600 text-white px-4 py-2.5 shadow-lg border-b-2 border-red-800 z-50 sticky top-0 animate-pulse">
          <div className="w-full px-3 sm:px-6 lg:px-8 xl:px-10 flex flex-col sm:flex-row items-center justify-between gap-2.5 text-xs">
            <div className="flex items-center gap-3">
              <div className="w-7 h-7 rounded-lg bg-white text-red-600 flex items-center justify-center font-black animate-bounce shadow">
                <ShieldAlert className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-black text-sm uppercase tracking-wide">
                    CRITICAL SOS IN PROGRESS: #{primaryActiveIncident.id}
                  </span>
                  <span className="bg-red-950/70 border border-red-400 px-2 py-0.5 rounded text-[10px] font-bold uppercase">
                    {primaryActiveIncident.category_display}
                  </span>
                  <span className="bg-emerald-950/70 border border-emerald-400 text-emerald-200 px-2 py-0.5 rounded text-[10px] font-bold flex items-center gap-1">
                    <Flame className="w-3 h-3 text-amber-400" />
                    Firebase Live Sounding
                  </span>
                </div>
                <p className="text-red-100 text-[11px] flex items-center gap-2 mt-0.5">
                  <span className="font-semibold">{primaryActiveIncident.resident_name}</span>
                  <span>&bull;</span>
                  <span className="flex items-center gap-1">
                    <MapPin className="w-3 h-3" /> {primaryActiveIncident.flat_display}
                  </span>
                  {primaryActiveIncident.responder_name ? (
                    <span className="bg-emerald-700/80 px-2 py-0.2 rounded text-[10px] font-bold">
                      Responding: {primaryActiveIncident.responder_name}
                    </span>
                  ) : (
                    <span className="bg-amber-700/80 px-2 py-0.2 rounded text-[10px] font-bold">
                      Awaiting Responder
                    </span>
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
              {/* Silence Alarm on ALL connected devices via Firebase */}
              <button
                type="button"
                onClick={() => handleSilenceAllDevices(primaryActiveIncident.id)}
                className="px-2.5 py-1.5 rounded-lg bg-red-950/80 hover:bg-red-900 border border-red-400 text-white font-bold text-xs flex items-center gap-1.5 transition-colors"
                title="Silence audible emergency siren on this device and all connected recipient devices"
              >
                <BellOff className="w-3.5 h-3.5 text-amber-300" />
                <span>Silence All Devices</span>
              </button>

              {/* Local Audio Toggle */}
              <button
                type="button"
                onClick={toggleAlarmSound}
                className="px-2.5 py-1.5 rounded-lg bg-red-900/60 hover:bg-red-900 border border-red-400 text-white font-bold text-xs flex items-center gap-1.5 transition-colors"
                title={isAlarmPlaying ? 'Mute local siren sound' : 'Sound siren'}
              >
                {isAlarmPlaying ? (
                  <>
                    <VolumeX className="w-3.5 h-3.5 text-amber-300" />
                    <span>Mute Local</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>Test Siren</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedIncident(primaryActiveIncident);
                  setCurrentTab('incidents');
                }}
                className="px-3.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-red-700 font-bold text-xs shadow-sm flex items-center gap-1.5 transition-colors"
              >
                <span>Incident Command</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. Real Production Header */}
      <Header
        currentUser={currentUser}
        unreadNotificationsCount={unreadNotificationsCount}
        onNavigateNotifications={() => setCurrentTab('notifications')}
        activeIncidentsCount={activeIncidents.length}
        isFirebaseConnected={isFirebaseConnected}
        isMobileMenuOpen={isMobileMenuOpen}
        onToggleMobileMenu={() => setIsMobileMenuOpen((prev) => !prev)}
        onOpenAuthModal={(mode) => {
          setAuthModalMode(mode || 'login');
          setShowAuthModal(true);
        }}
        onLogout={handleLogout}
        onOpenChecklist={() => setShowChecklistModal(true)}
        onNavigateProfile={() => setCurrentTab('profile')}
      />

      {/* 3. Main Workspace Layout */}
      <div className="flex-1 flex flex-col md:flex-row w-full">
        <Sidebar
          currentTab={currentTab}
          onSelectTab={setCurrentTab}
          activeIncidentsCount={activeIncidents.length}
          unreadNotificationsCount={unreadNotificationsCount}
          openCommunityRequestsCount={
            communityRequests.filter((r) => r.status === 'OPEN').length +
            (['VOLUNTEER', 'SECURITY_STAFF', 'SOCIETY_ADMIN', 'PLATFORM_ADMIN'].includes(currentUser?.primary_role || '')
              ? incidents.filter((i) => (i.status === 'OPEN' || i.status === 'ESCALATED') && !i.assigned_responder).length
              : 0)
          }
          currentUser={currentUser}
          isOpen={isMobileMenuOpen}
          onClose={() => setIsMobileMenuOpen(false)}
        />

        <main className="flex-1 p-3 sm:p-5 md:p-6 lg:p-8 xl:p-10 min-w-0 w-full overflow-y-auto">
          {currentTab === 'dashboard' && (
            <DashboardView
              currentUser={currentUser}
              contacts={contacts}
              incidents={incidents}
              communityRequests={communityRequests}
              notifications={notifications}
              onNavigateTab={setCurrentTab}
              onSelectIncident={(inc) => {
                setSelectedIncident(inc);
                setCurrentTab('incidents');
              }}
              onSOSCreated={handleSOSCreated}
              onCommunityRequestCreated={refreshData}
              onRefreshData={refreshData}
              onOpenAuthModal={() => {
                setAuthModalMode('login');
                setShowAuthModal(true);
              }}
            />
          )}

          {currentTab === 'sos' && (
            <SOSEmergencyView
              currentUser={
                currentUser || {
                  id: 0,
                  username: 'guest',
                  email: '',
                  first_name: 'Guest',
                  last_name: 'User',
                  phone_number: '',
                  primary_role: 'RESIDENT',
                  is_phone_verified: false,
                }
              }
              onSOSCreated={handleSOSCreated}
              activeIncident={primaryActiveIncident}
              onSelectIncident={(inc) => {
                setSelectedIncident(inc);
                setCurrentTab('incidents');
              }}
            />
          )}

          {currentTab === 'incidents' && (
            <IncidentsView
              currentUser={
                currentUser || {
                  id: 0,
                  username: 'guest',
                  email: '',
                  first_name: 'Guest',
                  last_name: 'User',
                  phone_number: '',
                  primary_role: 'RESIDENT',
                  is_phone_verified: false,
                }
              }
              incidents={incidents}
              selectedIncident={selectedIncident}
              onSelectIncident={setSelectedIncident}
              onIncidentUpdated={refreshData}
            />
          )}

          {currentTab === 'emergency-chat' && (
            <div className="space-y-4">
              <EmergencyChatModule
                incident={selectedIncident}
                currentUser={currentUser}
                allIncidents={incidents}
                onSelectIncident={setSelectedIncident}
                onRefreshData={refreshData}
                isStandalone={true}
              />
            </div>
          )}

          {currentTab === 'contacts' && (
            <ContactsView
              currentUser={
                currentUser || {
                  id: 0,
                  username: 'guest',
                  email: '',
                  first_name: 'Guest',
                  last_name: 'User',
                  phone_number: '',
                  primary_role: 'RESIDENT',
                  is_phone_verified: false,
                }
              }
              contacts={contacts}
              onContactsUpdated={refreshData}
              onNavigateGuardians={() => setCurrentTab('guardians')}
            />
          )}

          {currentTab === 'guardians' && (
            <GuardiansView
              currentUser={currentUser}
              contacts={contacts}
              onNavigateContacts={() => setCurrentTab('contacts')}
              onRefreshData={refreshData}
            />
          )}

          {currentTab === 'community-requests' && (
            <CommunityRequestView
              currentUser={
                currentUser || {
                  id: 0,
                  username: 'guest',
                  email: '',
                  first_name: 'Guest',
                  last_name: 'User',
                  phone_number: '',
                  primary_role: 'RESIDENT',
                  is_phone_verified: false,
                }
              }
              communityRequests={communityRequests}
              incidents={incidents}
              onRequestCreated={refreshData}
              onViewIncidents={() => setCurrentTab('incidents')}
            />
          )}

          {currentTab === 'responders' && (
            <RespondersView
              currentUser={
                currentUser || {
                  id: 0,
                  username: 'guest',
                  email: '',
                  first_name: 'Guest',
                  last_name: 'User',
                  phone_number: '',
                  primary_role: 'RESIDENT',
                  is_phone_verified: false,
                }
              }
              incidents={incidents}
              onIncidentAccepted={refreshData}
              onRefreshData={refreshData}
            />
          )}

          {currentTab === 'notifications' && (
            <NotificationsView
              notifications={notifications}
              onNotificationsUpdated={refreshData}
              onSelectIncidentById={handleSelectIncidentById}
            />
          )}

          {currentTab === 'profile' && (
            currentUser ? (
              <ProfileView
                currentUser={currentUser}
                contacts={contacts}
                onContactsUpdated={refreshData}
                onUpdateUser={(updated) => {
                  apiService.setCurrentUser(updated);
                  setCurrentUser(updated);
                }}
              />
            ) : (
              <div className="bg-white border border-slate-200 rounded-2xl p-8 max-w-xl mx-auto my-8 shadow-sm text-center space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-700 flex items-center justify-center mx-auto">
                  <ShieldAlert className="w-6 h-6" />
                </div>
                <h2 className="text-lg font-bold text-slate-900">Authentication Required</h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Please sign in to view and manage your profile details, residency unit, and medical vitals.
                </p>
                <button
                  onClick={() => {
                    setAuthModalMode('login');
                    setShowAuthModal(true);
                  }}
                  className="px-5 py-2.5 bg-red-600 text-white rounded-xl text-xs font-bold hover:bg-red-700 shadow-sm"
                >
                  Sign In to Continue
                </button>
              </div>
            )
          )}

          {currentTab === 'admin' && (
            (currentUser?.primary_role === 'SOCIETY_ADMIN' || currentUser?.primary_role === 'PLATFORM_ADMIN') ? (
              <AdminView
                currentUser={currentUser}
                incidents={incidents}
              />
            ) : (
              <div className="bg-white border border-red-200 rounded-2xl p-8 max-w-xl mx-auto my-8 shadow-sm text-center space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center mx-auto">
                  <ShieldAlert className="w-6 h-6" />
                </div>
                <h2 className="text-lg font-bold text-slate-900">Access Denied: Society Admin Privileges Required</h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  The Society Administration Console is restricted to authorized society administrators and platform administrators.
                  Your current account ({currentUser ? `${currentUser.username} (${currentUser.primary_role})` : 'Unauthenticated'}) does not have permission to access this area.
                </p>
                <div className="flex gap-2 justify-center pt-2">
                  <button
                    onClick={() => setCurrentTab('dashboard')}
                    className="px-4 py-2 bg-slate-900 text-white rounded-xl text-xs font-semibold hover:bg-slate-800"
                  >
                    Return to Dashboard
                  </button>
                  <button
                    onClick={() => {
                      setAuthModalMode('login');
                      setShowAuthModal(true);
                    }}
                    className="px-4 py-2 bg-red-600 text-white rounded-xl text-xs font-semibold hover:bg-red-700"
                  >
                    Switch / Sign In as Admin
                  </button>
                </div>
              </div>
            )
          )}
        </main>
      </div>

      {/* 4. Onboarding Checklist Modal (if opened via header) */}
      {showChecklistModal && currentUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-xl w-full">
            <OnboardingChecklist
              currentUser={currentUser}
              contacts={contacts}
              onNavigateTab={(tab) => {
                setShowChecklistModal(false);
                setCurrentTab(tab);
              }}
              onClose={() => setShowChecklistModal(false)}
            />
          </div>
        </div>
      )}

      {/* 5. Production Authentication Modal (Login / Register / Forgot) */}
      <AuthModal
        isOpen={showAuthModal}
        initialMode={authModalMode}
        onClose={() => setShowAuthModal(false)}
        onLoginSuccess={(user) => {
          setCurrentUser(user);
          refreshData();
        }}
      />

      {/* 6. Production Clean Footer */}
      <footer className="bg-white border-t border-slate-200 py-4 text-xs text-slate-600">
        <div className="w-full px-4 sm:px-6 lg:px-8 xl:px-10 flex flex-col sm:flex-row items-center justify-between gap-2 text-center sm:text-left">
          <p className="font-semibold text-slate-700">
            ResQCommunity &bull; Community Emergency Response Platform
          </p>
          <p className="text-[11px] text-slate-600">
            Protected Emergency Network &bull; Django REST Framework &bull; Database Backed &bull; Multi-Device Real-Time Sync
          </p>
        </div>
      </footer>

      {/* PWA Update Notification with Refresh Action (Milestone 3 Requirement 11) */}
      <PwaReloadPrompt />
    </div>
  );
}
