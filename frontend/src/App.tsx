/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Header } from './components/Header';
import { StickyBottomNav } from './components/StickyBottomNav';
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
import { SecurityDashboardView } from './components/SecurityDashboardView';
import { EmergencyChatModule } from './components/EmergencyChatModule';
import { AuthModal } from './components/AuthModal';
import { OnboardingChecklist } from './components/OnboardingChecklist';
import { OfflineBanner } from './components/OfflineBanner';
import { PwaReloadPrompt } from './components/PwaReloadPrompt';
import { LandingPage } from './components/LandingPage';
import { ThemeProvider } from './context/ThemeContext';
import {
  User,
  EmergencyContact,
  Incident,
  NotificationItem,
  CommunityAssistanceRequest,
} from './types/api';
import { apiService } from './services/api';
import { emergencyAlarm, shouldTriggerEmergencySiren } from './services/audio';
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

  // Browser Navigation & Hash History Synchronization
  const handleSelectTab = useCallback((tab: string) => {
    setCurrentTab(tab);
    if (typeof window !== 'undefined') {
      window.history.pushState({ tab }, '', `#${tab}`);
    }
  }, []);

  useEffect(() => {
    const handlePopState = (event: PopStateEvent) => {
      const hashTab = window.location.hash.replace(/^#/, '');
      if (event.state?.tab) {
        setCurrentTab(event.state.tab);
      } else if (hashTab) {
        setCurrentTab(hashTab);
      } else {
        setCurrentTab('dashboard');
      }
    };
    window.addEventListener('popstate', handlePopState);
    if (typeof window !== 'undefined' && window.location.hash) {
      const initialTab = window.location.hash.replace(/^#/, '');
      if (initialTab) {
        setCurrentTab(initialTab);
      }
    }
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Siren Tracking & Safety Controls (Prevents unwanted/duplicate siren playback)
  const isInitialLoadRef = useRef<boolean>(true);
  const knownIncidentIdsRef = useRef<Set<number>>(new Set());
  const alertedIncidentIdsRef = useRef<Set<number>>(new Set());
  const silencedIncidentIdsRef = useRef<Set<number>>(new Set());
  const isAlarmPlayingRef = useRef<boolean>(false);
  const isRefreshingRef = useRef<boolean>(false);
  const pendingRefreshRef = useRef<boolean>(false);
  const currentUserRef = useRef<User | null>(null);
  currentUserRef.current = currentUser;

  // Validate Firestore Connection on initial mount
  useEffect(() => {
    validateFirestoreConnection()
      .then((ok) => setIsFirebaseConnected(ok))
      .catch(() => setIsFirebaseConnected(false));
  }, []);

  // Real-time Firebase Cross-Device Sounding Listener
  // Automatically triggers audio siren only for genuinely new incoming emergencies
  useEffect(() => {
    const unsubscribe = subscribeToCrossDeviceAlerts((alerts) => {
      setLiveFirebaseAlerts(alerts);
      const activeSoundingAlert = alerts.find((a) => {
        if (!a.sound_alarm) return false;
        return shouldTriggerEmergencySiren({
          incident: {
            id: a.incident_id,
            status: a.status,
            created_at: a.created_at,
          },
          currentUser: currentUserRef.current,
          isInitialLoad: isInitialLoadRef.current,
          knownIncidentIds: knownIncidentIdsRef.current,
          alertedIncidentIds: alertedIncidentIdsRef.current,
          silencedIncidentIds: silencedIncidentIdsRef.current,
        });
      });

      if (activeSoundingAlert) {
        alertedIncidentIdsRef.current.add(activeSoundingAlert.incident_id);
        emergencyAlarm.unlockAudio();
        emergencyAlarm.playEmergencySiren();
        setIsAlarmPlaying(true);
        isAlarmPlayingRef.current = true;
      } else {
        // If all active alerts have been silenced or resolved, mute siren
        const anyActiveSounding = alerts.some(
          (a) =>
            a.sound_alarm &&
            (a.status === 'OPEN' || a.status === 'ACTIVE_RESPONSE') &&
            !silencedIncidentIdsRef.current.has(a.incident_id)
        );
        if (!anyActiveSounding && isAlarmPlayingRef.current) {
          emergencyAlarm.stopEmergencySiren();
          setIsAlarmPlaying(false);
          isAlarmPlayingRef.current = false;
        }
      }
    });

    return () => unsubscribe();
  }, []);

  // Authoritative data refresh from real Django REST backend with deduplicated queue loop
  const refreshData = useCallback(async () => {
    if (isRefreshingRef.current) {
      pendingRefreshRef.current = true;
      return;
    }
    isRefreshingRef.current = true;
    try {
      do {
        pendingRefreshRef.current = false;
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

        const activeIncidents = loadedIncidents.filter(
          (i) => i.status === 'OPEN' || i.status === 'ACTIVE_RESPONSE'
        );

        if (isInitialLoadRef.current) {
          // On initial app mount or login:
          // Populate baseline of existing incident IDs so they NEVER trigger auto-siren.
          activeIncidents.forEach((inc) => {
            knownIncidentIdsRef.current.add(inc.id);
          });
          isInitialLoadRef.current = false;
          emergencyAlarm.stopEmergencySiren();
          setIsAlarmPlaying(false);
          isAlarmPlayingRef.current = false;
        } else {
          // On subsequent polls or updates:
          // Only trigger siren for a genuinely new incoming SOS incident
          const genuinelyNewAlert = activeIncidents.find((inc) =>
            shouldTriggerEmergencySiren({
              incident: {
                id: inc.id,
                status: inc.status,
                created_at: inc.created_at,
                society: inc.society,
              },
              currentUser: currentUserRef.current,
              isInitialLoad: false,
              knownIncidentIds: knownIncidentIdsRef.current,
              alertedIncidentIds: alertedIncidentIdsRef.current,
              silencedIncidentIds: silencedIncidentIdsRef.current,
            })
          );

          // Record all active incidents as known
          activeIncidents.forEach((inc) => knownIncidentIdsRef.current.add(inc.id));

          if (genuinelyNewAlert && !isAlarmPlayingRef.current) {
            alertedIncidentIdsRef.current.add(genuinelyNewAlert.id);
            emergencyAlarm.unlockAudio();
            emergencyAlarm.playEmergencySiren();
            setIsAlarmPlaying(true);
            isAlarmPlayingRef.current = true;
          } else if (activeIncidents.length === 0 && isAlarmPlayingRef.current) {
            emergencyAlarm.stopEmergencySiren();
            setIsAlarmPlaying(false);
            isAlarmPlayingRef.current = false;
          }
        }
      } while (pendingRefreshRef.current);
    } catch (err) {
      console.warn('[Sync] Could not refresh authoritative state:', err);
    } finally {
      isRefreshingRef.current = false;
    }
  }, []);

  // Initial Auth Session Check
  useEffect(() => {
    const init = async () => {
      setIsInitializing(true);
      const user = await apiService.initSession();
      setCurrentUser(user);
      if (user) {
        if (user.primary_role === 'SECURITY_STAFF') {
          setCurrentTab('security-soc');
        } else if (user.primary_role === 'SOCIETY_ADMIN' || user.primary_role === 'PLATFORM_ADMIN') {
          setCurrentTab('admin');
        }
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
    currentUserRef.current = null;
    setContacts([]);
    setIncidents([]);
    setCommunityRequests([]);
    setNotifications([]);
    setSelectedIncident(null);
    isInitialLoadRef.current = true;
    knownIncidentIdsRef.current.clear();
    alertedIncidentIdsRef.current.clear();
    silencedIncidentIdsRef.current.clear();
    emergencyAlarm.stopEmergencySiren();
    setIsAlarmPlaying(false);
    isAlarmPlayingRef.current = false;
    setShowAuthModal(true);
    setAuthModalMode('login');
  };

  const handleSOSCreated = (newIncident: Incident) => {
    // Immediately update local state for instant responsive feedback
    setIncidents((prev) => [newIncident, ...prev.filter((i) => i.id !== newIncident.id)]);
    knownIncidentIdsRef.current.add(newIncident.id);
    alertedIncidentIdsRef.current.add(newIncident.id);
    setSelectedIncident(newIncident);
    setCurrentTab('incidents');
    emergencyAlarm.unlockAudio();
    emergencyAlarm.playEmergencySiren();
    setIsAlarmPlaying(true);
    isAlarmPlayingRef.current = true;
    refreshData();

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
    silencedIncidentIdsRef.current.add(incidentId);
    emergencyAlarm.stopEmergencySiren();
    setIsAlarmPlaying(false);
    isAlarmPlayingRef.current = false;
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

  const handleIncidentUpdated = (updatedIncident?: Incident) => {
    if (updatedIncident && updatedIncident.id) {
      setIncidents((prev) =>
        prev.map((inc) => (inc.id === updatedIncident.id ? updatedIncident : inc))
      );
      setSelectedIncident((prev) => (prev && prev.id === updatedIncident.id ? updatedIncident : prev));
    }
    refreshData();
  };

  const toggleAlarmSound = () => {
    emergencyAlarm.unlockAudio();
    if (isAlarmPlaying) {
      if (primaryActiveIncident) {
        silencedIncidentIdsRef.current.add(primaryActiveIncident.id);
      }
      emergencyAlarm.stopEmergencySiren();
      setIsAlarmPlaying(false);
      isAlarmPlayingRef.current = false;
    } else {
      emergencyAlarm.playEmergencySiren();
      setIsAlarmPlaying(true);
      isAlarmPlayingRef.current = true;
    }
  };

  const unreadNotificationsCount = notifications.filter((n) => !n.is_read).length;
  const activeIncidents = incidents.filter(
    (i) => i.status === 'OPEN' || i.status === 'ACTIVE_RESPONSE'
  );
  const primaryActiveIncident = activeIncidents[0] || null;

  return (
    <ThemeProvider>
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col font-sans selection:bg-red-600/20 selection:text-red-900 transition-colors duration-200">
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

      {/* 2. Real Production Header */}
      <Header
        currentUser={currentUser}
        unreadNotificationsCount={unreadNotificationsCount}
        onNavigateNotifications={() => handleSelectTab('notifications')}
        activeIncidentsCount={activeIncidents.length}
        isFirebaseConnected={isFirebaseConnected}
        onOpenAuthModal={(mode) => {
          setAuthModalMode(mode || 'login');
          setShowAuthModal(true);
        }}
        onLogout={handleLogout}
        onOpenChecklist={() => setShowChecklistModal(true)}
        onNavigateProfile={() => handleSelectTab('profile')}
      />

      {/* 3. Main Workspace Layout */}
      {!currentUser ? (
        <main className="flex-1 w-full min-w-0">
          <LandingPage
            onOpenAuthModal={(mode) => {
              setAuthModalMode(mode || 'login');
              setShowAuthModal(true);
            }}
          />
        </main>
      ) : (
        <div className="flex-1 flex flex-col w-full relative">
          <main className="flex-1 p-3 sm:p-5 md:p-6 lg:p-8 xl:p-10 min-w-0 w-full pb-28 sm:pb-32 overflow-y-auto">
          {currentTab === 'dashboard' && (
            <DashboardView
              currentUser={currentUser}
              contacts={contacts}
              incidents={incidents}
              communityRequests={communityRequests}
              notifications={notifications}
              onNavigateTab={handleSelectTab}
              onSelectIncident={(inc) => {
                setSelectedIncident(inc);
                if (currentUser?.primary_role === 'SECURITY_STAFF') {
                  handleSelectTab('security-soc');
                } else {
                  handleSelectTab('incidents');
                }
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
                if (currentUser?.primary_role === 'SECURITY_STAFF') {
                  setCurrentTab('security-soc');
                } else {
                  setCurrentTab('incidents');
                }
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
              onIncidentUpdated={handleIncidentUpdated}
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
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 max-w-xl mx-auto my-8 shadow-sm text-center space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center mx-auto">
                  <ShieldAlert className="w-6 h-6" />
                </div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">Authentication Required</h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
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

           {currentTab === 'security-soc' && (
            currentUser?.primary_role === 'SECURITY_STAFF' ? (
              <SecurityDashboardView
                currentUser={currentUser}
                incidents={incidents}
                notifications={notifications}
                onRefreshData={refreshData}
                onSelectIncident={(inc) => {
                  setSelectedIncident(inc);
                  setCurrentTab('incidents');
                }}
              />
            ) : (
              <div className="bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900/50 rounded-2xl p-8 max-w-xl mx-auto my-8 shadow-sm text-center space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto">
                  <ShieldAlert className="w-6 h-6" />
                </div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">Access Denied: Security Personnel Privileges Required</h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  The Security Operations Center (SOC) Console is restricted to verified on-premises security staff.
                  Your current account ({currentUser ? `${currentUser.username} (${currentUser.primary_role})` : 'Unauthenticated'}) does not have permission to access this area.
                </p>
                <div className="flex gap-2 justify-center pt-2">
                  <button
                    onClick={() => setCurrentTab('dashboard')}
                    className="px-4 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white rounded-xl text-xs font-semibold"
                  >
                    Return to Dashboard
                  </button>
                </div>
              </div>
            )
          )}

          {currentTab === 'admin' && (
            (currentUser?.primary_role === 'SOCIETY_ADMIN' || currentUser?.primary_role === 'PLATFORM_ADMIN') ? (
              <AdminView
                currentUser={currentUser}
                incidents={incidents}
                onIncidentUpdated={refreshData}
              />
            ) : (
              <div className="bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900/50 rounded-2xl p-8 max-w-xl mx-auto my-8 shadow-sm text-center space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto">
                  <ShieldAlert className="w-6 h-6" />
                </div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">Access Denied: Society Admin Privileges Required</h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  The Society Administration Console is restricted to authorized society administrators and platform administrators.
                  Your current account ({currentUser ? `${currentUser.username} (${currentUser.primary_role})` : 'Unauthenticated'}) does not have permission to access this area.
                </p>
                <div className="flex gap-2 justify-center pt-2">
                  <button
                    onClick={() => setCurrentTab('dashboard')}
                    className="px-4 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white rounded-xl text-xs font-semibold"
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

        {/* Floating Pill Sticky Bottom Navigation (Awwwards-inspired) */}
        <StickyBottomNav
          currentTab={currentTab}
          onSelectTab={handleSelectTab}
          currentUser={currentUser}
          activeIncidentsCount={activeIncidents.length}
          unreadNotificationsCount={unreadNotificationsCount}
          openCommunityRequestsCount={
            communityRequests.filter((r) => r.status === 'OPEN').length +
            (['VOLUNTEER', 'SECURITY_STAFF', 'SOCIETY_ADMIN', 'PLATFORM_ADMIN'].includes(currentUser?.primary_role || '')
              ? incidents.filter((i) => (i.status === 'OPEN' || i.status === 'ESCALATED') && !i.assigned_responder).length
              : 0)
          }
        />
      </div>
      )}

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
          if (user.primary_role === 'SECURITY_STAFF') {
            setCurrentTab('security-soc');
          } else if (user.primary_role === 'SOCIETY_ADMIN' || user.primary_role === 'PLATFORM_ADMIN') {
            setCurrentTab('admin');
          }
          refreshData();
        }}
      />

      {/* 6. Production Clean Footer */}
      <footer className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 py-4 text-xs text-slate-600 dark:text-slate-400">
        <div className="w-full px-4 sm:px-6 lg:px-8 xl:px-10 flex flex-col sm:flex-row items-center justify-between gap-2 text-center sm:text-left">
          <p className="font-semibold text-slate-700 dark:text-slate-200">
            ResQCommunity &bull; Community Emergency Response Platform
          </p>
          <p className="text-[11px] text-slate-600 dark:text-slate-400">
            Protected Emergency Network &bull; Django REST Framework &bull; Database Backed &bull; Multi-Device Real-Time Sync
          </p>
        </div>
      </footer>

      {/* PWA Update Notification with Refresh Action (Milestone 3 Requirement 11) */}
      <PwaReloadPrompt />
    </div>
  </ThemeProvider>
  );
}
