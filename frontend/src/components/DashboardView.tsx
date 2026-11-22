import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  Users,
  CheckCircle2,
  AlertCircle,
  Clock,
  PhoneCall,
  ArrowRight,
  Shield,
  HeartHandshake,
  Activity,
  MapPin,
  ChevronRight,
  Radio,
  Plus,
  HelpCircle,
  Loader2,
  AlertOctagon,
  X,
  FileCheck,
  UserCheck,
  Building,
  Heart,
  Siren,
  KeyRound,
  Check,
  User,
  ShieldCheck,
  Navigation,
  CheckSquare,
  Bell,
  History,
} from 'lucide-react';
import {
  User as UserType,
  EmergencyContact,
  Incident,
  NotificationItem,
  CommunityAssistanceRequest,
  CommunityHelpCategory,
  VolunteerAvailability,
  AssistanceStatus,
} from '../types/api';
import { apiService } from '../services/api';
import { emergencyAlarm } from '../services/audio';
import { geolocationService } from '../services/geolocation';
import { OnboardingChecklist } from './OnboardingChecklist';
import { LandingPage } from './LandingPage';
import { SecurityStaffDashboardView } from './SecurityStaffDashboardView';
import { SocietyAdminDashboardView } from './SocietyAdminDashboardView';
import { GuardianDashboardView } from './GuardianDashboardView';
import { VolunteerDashboardView } from './VolunteerDashboardView';

interface DashboardViewProps {
  currentUser: UserType | null;
  contacts: EmergencyContact[];
  incidents: Incident[];
  communityRequests: CommunityAssistanceRequest[];
  notifications: NotificationItem[];
  onNavigateTab: (tab: string) => void;
  onSelectIncident: (incident: Incident) => void;
  onSOSCreated: (incident: Incident) => void;
  onCommunityRequestCreated: () => void;
  onRefreshData?: () => void;
  onOpenAuthModal?: (mode?: 'login' | 'register' | 'welcome') => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  currentUser,
  contacts,
  incidents,
  communityRequests,
  notifications,
  onNavigateTab,
  onSelectIncident,
  onSOSCreated,
  onCommunityRequestCreated,
  onRefreshData,
  onOpenAuthModal,
}) => {
  // One-Tap SOS State
  const [isActivatingSOS, setIsActivatingSOS] = useState(false);
  const [sosSuccessBanner, setSosSuccessBanner] = useState<string | null>(null);
  const [sosErrorBanner, setSosErrorBanner] = useState<string | null>(null);
  const [activeSOSIncident, setActiveSOSIncident] = useState<Incident | null>(null);
  const [showAddDetailsModal, setShowAddDetailsModal] = useState(false);
  const [postDetailsMessage, setPostDetailsMessage] = useState('');

  // Community Assistance Request Modal State
  const [showCommunityHelpModal, setShowCommunityHelpModal] = useState(false);
  const [communityCategory, setCommunityCategory] = useState<CommunityHelpCategory>('WELLNESS_CHECK');
  const [communityDesc, setCommunityDesc] = useState('');
  const [submittingCommunityHelp, setSubmittingCommunityHelp] = useState(false);

  // Volunteer / Responder Action State
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [volunteerAvailability, setVolunteerAvailability] = useState<VolunteerAvailability | null>(null);
  const [updatingStageId, setUpdatingStageId] = useState<number | null>(null);

  useEffect(() => {
    if (currentUser?.primary_role === 'VOLUNTEER') {
      apiService.getVolunteerAvailability().then((data) => {
        if (data) setVolunteerAvailability(data);
      });
    }
  }, [currentUser]);

  const handleUpdateVolunteerAvailability = async (status: 'AVAILABLE' | 'BUSY' | 'UNAVAILABLE') => {
    setActionError(null);
    setActionMessage(null);
    const res = await apiService.updateVolunteerAvailability(status);
    if (res.success && res.data) {
      setVolunteerAvailability(res.data);
      setActionMessage(`Volunteer availability updated to ${status}.`);
      if (onRefreshData) onRefreshData();
    } else {
      setActionError(res.error || 'Failed to update availability.');
    }
  };

  // Volunteer advance assistance progress stage
  const handleProgressAssistance = async (incidentId: number, nextStatus: AssistanceStatus, notes: string) => {
    setUpdatingStageId(incidentId);
    setActionError(null);
    setActionMessage(null);
    const res = await apiService.updateAssistanceProgress(incidentId, nextStatus, notes);
    setUpdatingStageId(null);
    if (res.success) {
      setActionMessage(`Assistance stage updated to ${nextStatus.replace(/_/g, ' ')}.`);
      if (onRefreshData) onRefreshData();
    } else {
      setActionError(res.error || 'Failed to update assistance progress.');
    }
  };

  // Escalation Countdown for Guardian View (120s timer)
  const [escalationSeconds, setEscalationSeconds] = useState(84);

  useEffect(() => {
    const timer = setInterval(() => {
      setEscalationSeconds((prev) => (prev > 0 ? prev - 1 : 120));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  if (!currentUser) {
    return <LandingPage onOpenAuthModal={(mode) => onOpenAuthModal?.(mode)} />;
  }

  // =========================================================================
  // 4. SECURITY STAFF DASHBOARD: COMPACT SECURITY DESK MONITORING
  // =========================================================================
  if (currentUser.primary_role === 'SECURITY_STAFF') {
    return (
      <SecurityStaffDashboardView
        currentUser={currentUser}
        incidents={incidents}
        notifications={notifications}
        onNavigateTab={onNavigateTab}
        onRefreshData={onRefreshData || (() => {})}
        onSelectIncident={onSelectIncident}
      />
    );
  }

  // =========================================================================
  // 5. SOCIETY ADMIN / PLATFORM ADMIN DASHBOARD: OVERVIEW-ONLY MONITORING
  // =========================================================================
  if (currentUser.primary_role === 'SOCIETY_ADMIN' || currentUser.primary_role === 'PLATFORM_ADMIN') {
    return (
      <SocietyAdminDashboardView
        currentUser={currentUser}
        incidents={incidents}
        notifications={notifications}
        onNavigateTab={onNavigateTab}
        onSelectIncident={onSelectIncident}
        onRefreshData={onRefreshData}
      />
    );
  }

  // =========================================================================
  // 6. GUARDIAN DASHBOARD: WARD STATUS, ALERTS & ACTIONS
  // =========================================================================
  if (currentUser.primary_role === 'GUARDIAN') {
    return (
      <GuardianDashboardView
        currentUser={currentUser}
        incidents={incidents}
        notifications={notifications}
        onNavigateTab={onNavigateTab}
        onSelectIncident={onSelectIncident}
        onRefreshData={onRefreshData}
      />
    );
  }

  // =========================================================================
  // 7. VOLUNTEER DASHBOARD: AVAILABILITY, ASSIGNMENTS & DISPATCH
  // =========================================================================
  if (currentUser.primary_role === 'VOLUNTEER') {
    return (
      <VolunteerDashboardView
        currentUser={currentUser}
        incidents={incidents}
        communityRequests={communityRequests}
        notifications={notifications}
        onNavigateTab={onNavigateTab}
        onSelectIncident={onSelectIncident}
        onRefreshData={onRefreshData}
      />
    );
  }

  // Data helpers for Resident, Volunteer, and Guardian dashboards
  const primaryGuardian = contacts.find((c) => c.priority_tier === 'PRIMARY');
  const secondaryGuardian = contacts.find((c) => c.priority_tier === 'SECONDARY');
  const activeIncidents = incidents.filter((i) => i.status === 'OPEN' || i.status === 'ACTIVE_RESPONSE');
  const openCommunityRequests = communityRequests.filter((r) => r.status === 'OPEN' || r.status === 'ACCEPTED');

  // Contact readiness score
  const hasPrimary = !!primaryGuardian;
  const hasSecondary = !!secondaryGuardian;
  const primaryVerified = primaryGuardian?.is_verified ?? false;
  const secondaryVerified = secondaryGuardian?.is_verified ?? false;
  const readinessPercent =
    (hasPrimary ? 25 : 0) + (primaryVerified ? 25 : 0) + (hasSecondary ? 25 : 0) + (secondaryVerified ? 25 : 0);

  // Volunteer's active assignments
  const myVolunteerAssignments = incidents.filter(
    (i) =>
      (i.status === 'ACTIVE_RESPONSE' || i.status === 'OPEN') &&
      !i.resolved_at &&
      currentUser &&
      (i.assigned_responder === currentUser.id ||
        i.assigned_responder_id === currentUser.id ||
        (i.responder_name &&
          (i.responder_name.toLowerCase() === currentUser.username.toLowerCase() ||
            i.responder_name.toLowerCase() === `${currentUser.first_name} ${currentUser.last_name}`.trim().toLowerCase())))
  );

  // Resident's recent incidents
  const matchedResidentIncidents = incidents.filter((i) => {
    if (!currentUser) return false;
    const fullName = `${currentUser.first_name || ''} ${currentUser.last_name || ''}`.trim().toLowerCase();
    const uname = (currentUser.username || '').toLowerCase();
    const rName = (i.resident_name || '').toLowerCase();
    return (
      (fullName && rName.includes(fullName)) ||
      (uname && rName.includes(uname)) ||
      (currentUser.phone_number && i.resident_phone === currentUser.phone_number)
    );
  });
  const residentIncidents = (matchedResidentIncidents.length > 0 ? matchedResidentIncidents : incidents).slice(0, 5);

  // Guardian ward notifications
  const guardianNotifications = notifications.slice(0, 4);

  // --- INSTANT ONE-TAP SOS ACTION ---
  const handleInstantSOS = async () => {
    if (isActivatingSOS) return;
    setSosErrorBanner(null);
    setSosSuccessBanner(null);

    // Guard: Prevent offline SOS submission or queuing
    if (typeof window !== 'undefined' && !navigator.onLine) {
      emergencyAlarm.stopEmergencySiren();
      setIsActivatingSOS(false);
      setSosErrorBanner(
        'Offline Mode: Emergency SOS requires an active network connection and cannot be dispatched offline. Please dial emergency services (112 / 100) or call Security (+91 98765 43210) directly.'
      );
      return;
    }

    setIsActivatingSOS(true);

    // Immediately start emergency siren
    emergencyAlarm.unlockAudio();
    emergencyAlarm.playEmergencySiren();

    let lat: number | null = null;
    let lng: number | null = null;
    let acc: number | null = null;

    if (geolocationService.isSupported()) {
      try {
        const res = await Promise.race([
          geolocationService.requestDeviceLocation({ timeout: 2000 }),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 2000)),
        ]);
        if (res && res.success && res.coords) {
          lat = res.coords.latitude;
          lng = res.coords.longitude;
          acc = res.coords.accuracy;
        } else {
          const lastKnown = geolocationService.getLastKnownCoordinates();
          if (lastKnown) {
            lat = lastKnown.latitude;
            lng = lastKnown.longitude;
            acc = lastKnown.accuracy;
          }
        }
      } catch {
        // Non-blocking location capture
      }
    }

    const res = await apiService.triggerOneTapSOS({
      category: 'GENERAL_EMERGENCY',
      latitude: lat,
      longitude: lng,
      accuracy_meters: acc,
    });

    setIsActivatingSOS(false);

    if (res.success && res.incident) {
      setActiveSOSIncident(res.incident);
      setSosSuccessBanner(`EMERGENCY ALERT CONFIRMED: Incident #${res.incident.id} registered. Dispatch broadcast to Guardians and Security.`);
      onSOSCreated(res.incident);
    } else {
      emergencyAlarm.stopEmergencySiren();
      setSosErrorBanner(res.error || 'Emergency alert could not reach backend. Please tap RETRY or call Security directly.');
    }
  };

  // Submit Community Help (Non-Emergency)
  const handleCommunityHelpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingCommunityHelp(true);
    await apiService.createCommunityRequest(communityCategory, communityDesc);
    setSubmittingCommunityHelp(false);
    setShowCommunityHelpModal(false);
    setCommunityDesc('');
    onCommunityRequestCreated();
  };

  const handleSavePostDetails = async () => {
    if (activeSOSIncident && postDetailsMessage.trim()) {
      await apiService.addIncidentDiscussion(activeSOSIncident.id, `Situation guidance: ${postDetailsMessage.trim()}`);
      setShowAddDetailsModal(false);
      setPostDetailsMessage('');
      if (onRefreshData) onRefreshData();
    }
  };

  // Volunteer accept community request
  const handleAcceptCommunityHelp = async (requestId: number) => {
    setActionError(null);
    setActionMessage(null);
    const res = await apiService.acceptCommunityRequest(requestId);
    if (res.success) {
      setActionMessage('You have accepted this community request. The resident has been notified of your assistance.');
      if (onRefreshData) onRefreshData();
      onCommunityRequestCreated();
    } else {
      setActionError(res.error || 'Could not accept request.');
    }
  };

  // Acknowledge incident
  const handleAcknowledgeIncident = async (incidentId: number) => {
    setActionError(null);
    setActionMessage(null);
    const res = await apiService.acknowledgeIncident(incidentId);
    if (res.success) {
      setActionMessage(`Incident #${incidentId} acknowledged. You are now designated as active responder.`);
      if (onRefreshData) onRefreshData();
    } else {
      setActionError(res.error || 'Incident was already acknowledged by another responder.');
    }
  };

  const communityCategoriesList: Array<{ id: CommunityHelpCategory; label: string; desc: string }> = [
    { id: 'WELLNESS_CHECK', label: 'Check On Me / Wellness Check', desc: 'Need a friendly neighbor to check in' },
    { id: 'MINOR_FALL', label: 'Assistance After Minor Fall', desc: 'Slipped safely, need a hand standing up' },
    { id: 'SECURITY_DESK', label: 'Help Reaching Security Desk', desc: 'Package, gate assistance, or inquiry' },
    { id: 'FIRST_AID', label: 'Nearby First-Aid / Bandage Support', desc: 'Minor cut, burn, or basic dressing' },
    { id: 'MOBILITY_SUPPORT', label: 'Mobility & Stairwell Assistance', desc: 'Elevator power cut or heavy bag assistance' },
  ];

  return (
    <div className="space-y-6">
      {/* 1. Temporary Action Alerts / Success Banners */}
      {actionMessage && (
        <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-500 rounded-2xl p-4 text-emerald-950 dark:text-emerald-300 flex items-center justify-between shadow-sm animate-fadeIn">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <p className="font-bold text-xs text-emerald-900 dark:text-emerald-300">{actionMessage}</p>
          </div>
          <button onClick={() => setActionMessage(null)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {actionError && (
        <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-500 rounded-2xl p-4 text-amber-950 dark:text-amber-300 flex items-center justify-between shadow-sm animate-fadeIn">
          <div className="flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
            <p className="font-bold text-xs text-amber-900 dark:text-amber-300">{actionError}</p>
          </div>
          <button onClick={() => setActionError(null)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {sosSuccessBanner && (
        <div className="bg-emerald-50 dark:bg-emerald-950/40 border-2 border-emerald-500 rounded-2xl p-4 text-emerald-950 dark:text-emerald-300 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-md animate-fadeIn">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <div>
              <p className="font-bold text-sm text-emerald-900 dark:text-emerald-200">{sosSuccessBanner}</p>
              <p className="text-xs text-emerald-700 dark:text-emerald-400">Immediate response window running &bull; T1 Primary Guardian notified.</p>
            </div>
          </div>
          <div className="flex items-center gap-2 self-end sm:self-center">
            <button
              onClick={() => setShowAddDetailsModal(true)}
              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-sm"
            >
              + Add Situation Note
            </button>
            <button
              onClick={() => setSosSuccessBanner(null)}
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {sosErrorBanner && (
        <div className="bg-red-50 dark:bg-red-950/40 border-2 border-red-500 rounded-2xl p-4 text-red-950 dark:text-red-300 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-md">
          <div className="flex items-center gap-3">
            <AlertCircle className="w-6 h-6 text-red-600 dark:text-red-400 shrink-0" />
            <div>
              <p className="font-bold text-sm text-red-900 dark:text-red-200">{sosErrorBanner}</p>
              <p className="text-xs text-red-700 dark:text-red-400">Call Security immediately at +91 98765 43210 if connection is down.</p>
            </div>
          </div>
          <button
            onClick={handleInstantSOS}
            className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-xl shadow-sm flex items-center gap-1.5"
          >
            <span>RETRY SOS NOW</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 2. Urgent Active Emergency Status for Resident */}
      {currentUser.primary_role === 'RESIDENT' && (activeSOSIncident || activeIncidents.length > 0) && (
        <div className="bg-red-50 dark:bg-red-950/40 border-2 border-red-500 rounded-2xl p-5 shadow-sm animate-pulse">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-600 text-white flex items-center justify-center shrink-0 shadow-md">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-red-700 dark:text-red-300 bg-red-100 dark:bg-red-950/60 px-2 py-0.5 rounded">
                    Active Emergency Status
                  </span>
                  <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Incident #{activeIncidents[0]?.id || activeSOSIncident?.id} &bull; {activeIncidents[0]?.category_display || 'General Emergency'}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                  Status: <strong className="text-slate-800 dark:text-slate-200">{activeIncidents[0]?.status_display || 'Broadcasting'}</strong>
                  {activeIncidents[0]?.responder_name ? (
                    <span className="text-emerald-700 dark:text-emerald-400 font-semibold ml-2">
                      &bull; Assigned Responder: {activeIncidents[0].responder_name} ({activeIncidents[0].responder_role})
                    </span>
                  ) : (
                    <span className="text-amber-700 dark:text-amber-400 font-semibold ml-2">
                      &bull; Awaiting Responder Acceptance
                    </span>
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowAddDetailsModal(true)}
                className="px-3 py-2 bg-slate-800 hover:bg-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 text-white font-semibold text-xs rounded-xl shadow-sm"
              >
                + Note
              </button>
              <button
                type="button"
                onClick={() => activeIncidents[0] && onSelectIncident(activeIncidents[0])}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-semibold text-xs rounded-xl shadow-sm flex items-center gap-1.5 transition-colors"
              >
                <span>Incident Tracking</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* 1. RESIDENT DASHBOARD: SIMPLIFIED SOS, GUARDIANS & HISTORY */}
      {/* ========================================================= */}
      {currentUser.primary_role === 'RESIDENT' && (
        <>
          <OnboardingChecklist
            currentUser={currentUser}
            contacts={contacts}
            onNavigateTab={onNavigateTab}
          />

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* ONE-TAP INSTANT SOS CARD (Primary Action) */}
            <div className="lg:col-span-1 bg-gradient-to-br from-red-600 to-red-700 rounded-2xl p-6 text-white shadow-xl flex flex-col justify-between relative overflow-hidden">
              <div className="relative z-10">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider bg-white/20 px-2.5 py-1 rounded-full text-white">
                    Primary Emergency Action
                  </span>
                  <Radio className="w-5 h-5 text-white animate-pulse" />
                </div>
                <h2 className="text-2xl font-black tracking-tight leading-tight">
                  INSTANT SOS
                </h2>
                <p className="text-xs text-white/90 mt-1 leading-relaxed">
                  <strong>Press once.</strong> Instant loud alarm and emergency dispatch to your Caregivers &amp; Security Desk.
                </p>
              </div>

              {/* Large SOS Button */}
              <div className="my-6 flex justify-center relative z-10">
                <button
                  type="button"
                  onClick={handleInstantSOS}
                  disabled={isActivatingSOS}
                  className="w-40 h-40 rounded-full bg-white hover:bg-red-50 active:scale-95 text-red-600 font-black text-3xl tracking-wider shadow-[0_0_40px_rgba(255,255,255,0.4)] flex flex-col items-center justify-center gap-1.5 transition-all transform cursor-pointer border-4 border-red-200 disabled:opacity-60"
                >
                  {isActivatingSOS ? (
                    <>
                      <Loader2 className="w-10 h-10 animate-spin text-red-600" />
                      <span className="text-xs font-bold uppercase tracking-normal">Dispatching...</span>
                    </>
                  ) : (
                    <>
                      <ShieldAlert className="w-12 h-12 text-red-600 animate-bounce" />
                      <span>SOS</span>
                    </>
                  )}
                </button>
              </div>

              <div className="text-center relative z-10 text-[11px] text-white/90 font-medium">
                <span>Auto GPS Coordinates &bull; Instant Siren Broadcast</span>
              </div>
            </div>

            {/* GUARDIANS & COMMUNITY HELP READINESS */}
            <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between space-y-5">
              {/* Caregiver & Guardian Readiness */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm">Emergency Guardian Readiness</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Family guardians and caregivers notified during your emergency ({currentUser.flat_number || 'Palm Meadows'})
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300 font-mono">{readinessPercent}%</span>
                    <div className="w-20 bg-slate-100 dark:bg-slate-800 rounded-full h-2 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          readinessPercent === 100 ? 'bg-emerald-500' : readinessPercent >= 50 ? 'bg-amber-500' : 'bg-red-500'
                        }`}
                        style={{ width: `${readinessPercent}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Guardian Status Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Primary Guardian */}
                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-800/60">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400">Tier 1 &bull; Primary Guardian</span>
                      {primaryGuardian?.is_verified ? (
                        <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-950/50 px-2 py-0.5 rounded-full flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> Verified
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold text-amber-700 dark:text-amber-300 bg-amber-100 dark:bg-amber-950/50 px-2 py-0.5 rounded-full">
                          {primaryGuardian ? 'Unverified' : 'Not Set'}
                        </span>
                      )}
                    </div>
                    {primaryGuardian ? (
                      <div>
                        <p className="font-bold text-slate-900 dark:text-slate-100 text-xs">{primaryGuardian.name}</p>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400 font-mono">{primaryGuardian.phone_number}</p>
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-400 dark:text-slate-500 italic">No primary guardian configured.</p>
                    )}
                  </div>

                  {/* Secondary Guardian */}
                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-800/60">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400">Tier 2 &bull; Secondary Guardian</span>
                      {secondaryGuardian?.is_verified ? (
                        <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-950/50 px-2 py-0.5 rounded-full flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> Verified
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold text-amber-700 dark:text-amber-300 bg-amber-100 dark:bg-amber-950/50 px-2 py-0.5 rounded-full">
                          {secondaryGuardian ? 'Unverified' : 'Not Set'}
                        </span>
                      )}
                    </div>
                    {secondaryGuardian ? (
                      <div>
                        <p className="font-bold text-slate-900 dark:text-slate-100 text-xs">{secondaryGuardian.name}</p>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400 font-mono">{secondaryGuardian.phone_number}</p>
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-400 dark:text-slate-500 italic">No secondary guardian configured.</p>
                    )}
                  </div>
                </div>

                <div className="pt-2 flex items-center justify-between text-xs">
                  <span className="text-slate-500 dark:text-slate-400">
                    Total Contacts: <strong className="text-slate-800 dark:text-slate-200">{contacts.length}</strong>
                  </span>
                  <button
                    onClick={() => onNavigateTab('contacts')}
                    className="text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 font-bold inline-flex items-center gap-1"
                  >
                    <span>Manage Caregivers</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Non-Emergency Community Help Request */}
              <div className="p-4 rounded-xl border border-blue-200 dark:border-blue-800/70 bg-blue-50/50 dark:bg-blue-950/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                    <HeartHandshake className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 dark:text-slate-100 text-xs">Need Non-Emergency Neighbor Help?</h3>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                      Request volunteer neighbor assistance for wellness checks, mobility, or elevator assistance without activating SOS.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowCommunityHelpModal(true)}
                  className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-1.5 shrink-0 transition-colors"
                >
                  <HeartHandshake className="w-3.5 h-3.5" />
                  <span>Request Help</span>
                </button>
              </div>
            </div>
          </div>

          {/* Recent Incident History for Resident */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm flex items-center gap-2">
                <History className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                <span>Recent Emergency &amp; Assistance History</span>
              </h3>
              <button
                onClick={() => onNavigateTab('incidents')}
                className="text-xs text-blue-600 dark:text-blue-400 hover:text-blue-700 font-semibold flex items-center gap-1"
              >
                <span>View All Incidents</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {residentIncidents.length === 0 ? (
              <div className="p-4 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 text-xs text-center">
                No past emergency incidents on record. Your safety status is clear.
              </div>
            ) : (
              <div className="space-y-2">
                {residentIncidents.map((inc) => (
                  <div
                    key={inc.id}
                    onClick={() => onSelectIncident(inc)}
                    className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/60 dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900 dark:text-slate-100">
                          #{inc.id} &bull; {inc.category_display || inc.category}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                            inc.status === 'RESOLVED'
                              ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300'
                              : 'bg-red-100 dark:bg-red-950/70 text-red-800 dark:text-red-300'
                          }`}
                        >
                          {inc.status_display}
                        </span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-400 text-[11px] mt-0.5">
                        {inc.message || 'One-tap emergency alert'} &bull; {new Date(inc.created_at).toLocaleString()}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-center">
                      {inc.responder_name && (
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                          Responder: <strong className="text-slate-700 dark:text-slate-300">{inc.responder_name}</strong>
                        </span>
                      )}
                      <ChevronRight className="w-4 h-4 text-slate-400" />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {/* 6. Post-SOS Add Details Modal */}
      {showAddDetailsModal && activeSOSIncident && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 dark:border-slate-800 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base">Add Situation Note to SOS #{activeSOSIncident.id}</h3>
              <button
                onClick={() => setShowAddDetailsModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-slate-500 dark:text-slate-400">
              Your SOS was already dispatched! You can add extra situation guidance (e.g. door unlocked, chest pain, floor location) for responders.
            </p>

            <textarea
              rows={3}
              value={postDetailsMessage}
              onChange={(e) => setPostDetailsMessage(e.target.value)}
              placeholder="e.g. Unlocked front door, inhaler in kitchen, severe dizziness..."
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500 placeholder:text-slate-400 dark:placeholder:text-slate-500"
            />

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddDetailsModal(false)}
                className="flex-1 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handleSavePostDetails}
                disabled={!postDetailsMessage.trim()}
                className="flex-1 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold"
              >
                Update Responders
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 7. Community Help Request Modal */}
      {showCommunityHelpModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 dark:border-slate-800 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <HeartHandshake className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base">Request Community Help</h3>
              </div>
              <button
                onClick={() => setShowCommunityHelpModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-slate-600 dark:text-slate-300">
              This broadcasts a neighbor assistance request to verified volunteers and security at{' '}
              <strong className="text-slate-800 dark:text-slate-200">{currentUser.society_name || 'Palm Meadows'}</strong>.
            </p>

            <form onSubmit={handleCommunityHelpSubmit} className="space-y-4">
              <div>
                <label className="font-bold text-slate-800 dark:text-slate-200 block mb-2">Select Assistance Type</label>
                <div className="space-y-2">
                  {communityCategoriesList.map((cat) => {
                    const isSelected = communityCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setCommunityCategory(cat.id)}
                        className={`w-full text-left p-3 rounded-xl border transition-all ${
                          isSelected
                            ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 text-slate-900 dark:text-slate-100 ring-1 ring-blue-600 font-semibold'
                            : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800/40'
                        }`}
                      >
                        <p className="font-bold">{cat.label}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">{cat.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-800 dark:text-slate-200 block mb-1">Optional Details or Message</label>
                <textarea
                  rows={2}
                  value={communityDesc}
                  onChange={(e) => setCommunityDesc(e.target.value)}
                  placeholder="e.g. Slipped in hallway, need assistance standing up..."
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCommunityHelpModal(false)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingCommunityHelp}
                  className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold"
                >
                  {submittingCommunityHelp ? 'Broadcasting...' : 'Broadcast to Volunteers'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
