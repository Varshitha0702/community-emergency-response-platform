import React, { useState, useEffect } from 'react';
import {
  Shield,
  ShieldAlert,
  CheckCircle2,
  AlertCircle,
  PhoneCall,
  Clock,
  Heart,
  Bell,
  ArrowRight,
  KeyRound,
  ExternalLink,
  ChevronRight,
  RefreshCw,
  UserCheck,
} from 'lucide-react';
import {
  User as UserType,
  Incident,
  NotificationItem,
  GuardianInvitation,
} from '../types/api';
import { apiService } from '../services/api';

interface GuardianDashboardViewProps {
  currentUser: UserType;
  incidents: Incident[];
  notifications: NotificationItem[];
  onNavigateTab: (tab: string) => void;
  onSelectIncident: (incident: Incident) => void;
  onRefreshData?: () => void;
}

export const GuardianDashboardView: React.FC<GuardianDashboardViewProps> = ({
  currentUser,
  incidents,
  notifications,
  onNavigateTab,
  onSelectIncident,
  onRefreshData,
}) => {
  const [invitations, setInvitations] = useState<GuardianInvitation[]>([]);
  const [loadingInvitations, setLoadingInvitations] = useState(true);

  // Invitation token linking state
  const [tokenInput, setTokenInput] = useState('');
  const [tokenSubmitting, setTokenSubmitting] = useState(false);
  const [tokenMessage, setTokenMessage] = useState<string | null>(null);
  const [tokenError, setTokenError] = useState<string | null>(null);

  // Acknowledging emergency state
  const [acknowledgingId, setAcknowledgingId] = useState<number | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Escalation timer countdown
  const [escalationSeconds, setEscalationSeconds] = useState(90);

  const fetchInvitations = async () => {
    setLoadingInvitations(true);
    try {
      const data = await apiService.getGuardianInvitations();
      setInvitations(data);
    } catch {
      // Fallback
    } finally {
      setLoadingInvitations(false);
    }
  };

  useEffect(() => {
    fetchInvitations();
  }, [currentUser]);

  useEffect(() => {
    const timer = setInterval(() => {
      setEscalationSeconds((prev) => (prev > 0 ? prev - 1 : 120));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const handleAcceptByToken = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tokenInput.trim()) return;
    setTokenError(null);
    setTokenMessage(null);
    setTokenSubmitting(true);

    const res = await apiService.acceptGuardianInvitationByToken(tokenInput.trim());
    setTokenSubmitting(false);

    if (res.success) {
      setTokenMessage(res.message || 'Resident ward successfully linked to your guardian account!');
      setTokenInput('');
      fetchInvitations();
      if (onRefreshData) onRefreshData();
    } else {
      setTokenError(res.error || 'Failed to validate invitation code. Please check with the resident.');
    }
  };

  const handleAcknowledgeIncident = async (incidentId: number) => {
    setAcknowledgingId(incidentId);
    setActionError(null);
    setActionSuccess(null);
    const res = await apiService.acknowledgeIncident(incidentId);
    setAcknowledgingId(null);
    if (res.success) {
      setActionSuccess('Emergency alert acknowledged. Caregiver response logged on the incident ledger.');
      if (onRefreshData) onRefreshData();
    } else {
      setActionError(res.error || 'Failed to acknowledge emergency alert.');
    }
  };

  // Determine linked resident status
  const acceptedInvitations = invitations.filter((i) => i.status === 'ACCEPTED');
  const isLinked = acceptedInvitations.length > 0 || incidents.length > 0;

  // Active incidents for ward
  const activeEmergency = incidents.find(
    (i) => i.status === 'OPEN' || i.status === 'ACTIVE_RESPONSE' || i.status === 'ESCALATED'
  );
  const pastIncidents = incidents.filter(
    (i) => i.status === 'RESOLVED' || i.status === 'CANCELLED'
  );
  const guardianNotifications = notifications.slice(0, 5);

  // Ward information
  const primaryInvitation = acceptedInvitations[0];
  const wardName = activeEmergency?.resident_name || primaryInvitation?.resident_name || (incidents[0]?.resident_name ?? null);
  const wardPhone = activeEmergency?.resident_phone || primaryInvitation?.guardian_phone || (incidents[0]?.resident_phone ?? null);
  const wardUnit = activeEmergency?.flat_display || incidents[0]?.flat_display || currentUser.flat_number || null;
  const societyName = activeEmergency?.society_name || incidents[0]?.society_name || currentUser.society_name || 'Palm Meadows Estates';

  return (
    <div className="space-y-6 w-full text-xs">
      {/* Action / Success / Error Banners */}
      {actionSuccess && (
        <div className="p-4 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-300 rounded-2xl flex items-center justify-between shadow-sm">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="font-semibold text-xs">{actionSuccess}</span>
          </div>
          <button onClick={() => setActionSuccess(null)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 font-bold">
            &times;
          </button>
        </div>
      )}

      {actionError && (
        <div className="p-4 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-900 dark:text-red-300 rounded-2xl flex items-center justify-between shadow-sm">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0" />
            <span className="font-semibold text-xs">{actionError}</span>
          </div>
          <button onClick={() => setActionError(null)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 font-bold">
            &times;
          </button>
        </div>
      )}

      {/* ========================================================= */}
      {/* CASE A: NO RESIDENT LINKED YET                            */}
      {/* ========================================================= */}
      {!isLinked && !loadingInvitations && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-sm space-y-6">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800 flex items-center justify-center shrink-0">
              <KeyRound className="w-6 h-6 text-amber-700 dark:text-amber-400" />
            </div>
            <div className="space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50 px-2.5 py-0.5 rounded-full border border-amber-200 dark:border-amber-800">
                Guardian Account Not Linked
              </span>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 mt-1">
                Link to a Resident to Monitor Emergencies
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 max-w-2xl">
                You are registered as an authorized family guardian, but your account is not yet linked to any resident ward. Once linked, you will receive real-time SOS alerts, priority phone escalations, and live incident updates for your ward.
              </p>
            </div>
          </div>

          <div className="bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/60 rounded-xl p-5 space-y-3">
            <h3 className="font-bold text-slate-900 dark:text-slate-100 text-xs uppercase tracking-wider flex items-center gap-1.5">
              <Shield className="w-4 h-4 text-amber-700 dark:text-amber-400" />
              <span>Enter Resident Invitation Code or Token</span>
            </h3>
            <p className="text-slate-600 dark:text-slate-400 text-xs">
              Residents generate a secure, single-use invitation code from their Guardians &amp; Escalation roster. Enter that token below to securely link your guardian account:
            </p>

            <form onSubmit={handleAcceptByToken} className="flex flex-col sm:flex-row gap-2 pt-1">
              <input
                type="text"
                required
                placeholder="Paste invitation token (e.g. secure 64-char token or code)"
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                className="flex-1 px-3.5 py-2.5 bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700/60 text-slate-900 dark:text-slate-100 rounded-xl font-mono text-xs focus:outline-none focus:ring-2 focus:ring-amber-500 placeholder:text-slate-400 dark:placeholder:text-slate-500"
              />
              <button
                type="submit"
                disabled={tokenSubmitting}
                className="px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl shadow-sm transition-colors disabled:opacity-50 shrink-0 cursor-pointer text-xs"
              >
                {tokenSubmitting ? 'Linking...' : 'Accept & Link Ward'}
              </button>
            </form>

            {tokenMessage && (
              <p className="text-emerald-700 dark:text-emerald-400 font-semibold text-xs flex items-center gap-1 pt-1">
                <CheckCircle2 className="w-4 h-4" /> {tokenMessage}
              </p>
            )}
            {tokenError && (
              <p className="text-red-700 dark:text-red-400 font-semibold text-xs flex items-center gap-1 pt-1">
                <AlertCircle className="w-4 h-4" /> {tokenError}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30">
              <span className="font-bold text-slate-900 dark:text-slate-100 text-xs block mb-1">1. Resident Invites</span>
              <p className="text-slate-500 dark:text-slate-400 text-[11px]">The resident adds you as Tier 1 or Tier 2 guardian in their emergency contacts roster.</p>
            </div>
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30">
              <span className="font-bold text-slate-900 dark:text-slate-100 text-xs block mb-1">2. Enter Token</span>
              <p className="text-slate-500 dark:text-slate-400 text-[11px]">Paste the secure invitation token here to establish cryptographic authorization.</p>
            </div>
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30">
              <span className="font-bold text-slate-900 dark:text-slate-100 text-xs block mb-1">3. Automated Monitoring</span>
              <p className="text-slate-500 dark:text-slate-400 text-[11px]">Receive instant push, SMS, and direct escalation whenever your ward needs urgent aid.</p>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* CASE B: LINKED RESIDENT DASHBOARD                         */}
      {/* ========================================================= */}
      {isLinked && (
        <div className="space-y-6">
          {/* 1. Ward Profile & Readiness Header */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300 bg-amber-100 dark:bg-amber-950/60 px-2.5 py-0.5 rounded-full border border-amber-200 dark:border-amber-800">
                    Primary Guardian Ward Care Monitor
                  </span>
                  <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 px-2 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800 flex items-center gap-1">
                    <UserCheck className="w-3 h-3" />
                    Authorized Caregiver
                  </span>
                </div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 mt-1.5">
                  Ward: {wardName || 'Authorized Resident Ward'}
                </h2>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {wardUnit && <span>Unit: <strong className="text-slate-700 dark:text-slate-300">{wardUnit}</strong></span>}
                  <span>Society: <strong className="text-slate-700 dark:text-slate-300">{societyName}</strong></span>
                  {wardPhone && <span>Phone: <strong className="text-slate-700 dark:text-slate-300">{wardPhone}</strong></span>}
                </div>
              </div>

              {/* Direct Quick Actions */}
              <div className="flex items-center gap-2 shrink-0">
                {wardPhone && (
                  <a
                    href={`tel:${wardPhone}`}
                    className="px-3.5 py-2.5 bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
                  >
                    <PhoneCall className="w-3.5 h-3.5" />
                    <span>Call Resident</span>
                  </a>
                )}
                <a
                  href="tel:+919876543210"
                  className="px-3.5 py-2.5 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
                >
                  <Shield className="w-3.5 h-3.5 text-blue-400" />
                  <span>Call Security Desk</span>
                </a>
              </div>
            </div>

            {/* 2. Resident Safety / Readiness Status */}
            {activeEmergency ? (
              <div className="p-5 rounded-2xl border-2 border-red-500 bg-red-50/60 dark:bg-red-950/30 space-y-4 shadow-sm animate-fadeIn">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-red-200 dark:border-red-900/60 pb-3">
                  <div className="flex items-center gap-2.5">
                    <span className="w-3.5 h-3.5 rounded-full bg-red-600 animate-ping shrink-0" />
                    <div>
                      <h3 className="font-bold text-red-950 dark:text-red-200 text-sm">
                        ACTIVE EMERGENCY ALERT &bull; Incident #{activeEmergency.id}
                      </h3>
                      <p className="text-xs text-red-800 dark:text-red-300">
                        {activeEmergency.category_display} &bull; Location: {activeEmergency.flat_display}
                      </p>
                    </div>
                  </div>

                  {/* Escalation Countdown */}
                  <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
                    <span className="font-mono text-xs font-bold text-red-700 dark:text-red-300 bg-red-100 dark:bg-red-950/70 border border-red-300 dark:border-red-800 px-2.5 py-1 rounded-lg flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-red-600 animate-spin" />
                      <span>T1 Window: {escalationSeconds}s left</span>
                    </span>
                    <span className="text-[10px] font-bold uppercase bg-red-600 text-white px-2 py-1 rounded-lg">
                      {activeEmergency.status_display}
                    </span>
                  </div>
                </div>

                {/* Situation Message & Telemetry */}
                <div className="text-xs text-slate-800 dark:text-slate-200 bg-white/70 dark:bg-slate-900/60 p-3 rounded-xl border border-red-100 dark:border-red-900/40">
                  <p className="font-medium">
                    &ldquo;{activeEmergency.message || 'Ward activated one-tap SOS emergency alert.'}&rdquo;
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    Escalation Stage: <strong className="text-slate-700 dark:text-slate-300">{activeEmergency.stage_display || activeEmergency.escalation_stage}</strong> &bull; Logged: {new Date(activeEmergency.created_at).toLocaleTimeString()}
                  </p>
                </div>

                {/* Action Buttons */}
                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => handleAcknowledgeIncident(activeEmergency.id)}
                    disabled={acknowledgingId === activeEmergency.id}
                    className="px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-xl shadow-md transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {acknowledgingId === activeEmergency.id ? 'Logging Acknowledgment...' : 'I Acknowledge & Am Responding Now'}
                  </button>

                  <button
                    type="button"
                    onClick={() => onSelectIncident(activeEmergency)}
                    className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 text-white font-semibold text-xs rounded-xl shadow-sm transition-colors cursor-pointer flex items-center gap-1.5"
                  >
                    <span>View Emergency Details &amp; Chat</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-900/60 border border-emerald-300 dark:border-emerald-700 flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                  </div>
                  <div>
                    <p className="font-bold text-emerald-950 dark:text-emerald-300 text-xs">
                      Ward Status: Safe &bull; No Active Emergencies
                    </p>
                    <p className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-0.5">
                      Caregiver telemetry online. Automated push, SMS, and telephone escalation will trigger immediately if your ward initiates SOS.
                    </p>
                  </div>
                </div>
                <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 px-3 py-1 rounded-full uppercase self-start sm:self-center shrink-0">
                  Normal &bull; Guard Active
                </span>
              </div>
            )}

            {/* 3. Caregiver Medical Directives & Elevator Notes */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-800/60 space-y-1.5">
              <h4 className="font-bold text-slate-900 dark:text-slate-100 text-xs uppercase tracking-wider flex items-center gap-1.5">
                <Heart className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
                <span>Authorized Caregiver Directives &amp; Vitals</span>
              </h4>
              <p className="text-xs text-slate-700 dark:text-slate-300">
                Caregiver authorization is active to access resident medical directives, elevator assist notes, and emergency doctor dispatch in case of power failure or medical distress.
              </p>
            </div>
          </div>

          {/* 4. Guardian Escalation Status & Policy Info */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm uppercase tracking-wider flex items-center gap-2">
                <Shield className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span>Guardian Escalation Hierarchy</span>
              </h3>
              <span className="text-[11px] font-mono text-slate-400 dark:text-slate-500">
                Configured: T1 (120s) &rarr; T2 (180s) &rarr; Security Broadcast
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3.5 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/50 dark:bg-blue-950/20 space-y-1">
                <span className="text-[10px] font-bold text-blue-700 dark:text-blue-300 uppercase tracking-wider block">
                  Tier 1: Primary Guardian
                </span>
                <p className="font-bold text-slate-900 dark:text-slate-100">Direct Alert &bull; 0 &ndash; 120s</p>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  Instant push notification, priority SMS, and caregiver chime dispatch.
                </p>
              </div>

              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-1">
                <span className="text-[10px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider block">
                  Tier 2: Secondary Guardian
                </span>
                <p className="font-bold text-slate-900 dark:text-slate-100">Escalation &bull; 120 &ndash; 300s</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Secondary caregiver phone alert if Tier 1 does not acknowledge in time.
                </p>
              </div>

              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-1">
                <span className="text-[10px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider block">
                  Tier 3: Security &amp; Responders
                </span>
                <p className="font-bold text-slate-900 dark:text-slate-100">Broadcast &bull; &gt; 300s</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Gate security desk alarm, on-duty volunteer dispatch, and ambulance access.
                </p>
              </div>
            </div>
          </div>

          {/* 5. Recent Emergency History */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm uppercase tracking-wider flex items-center gap-2">
                <Clock className="w-4 h-4 text-slate-700 dark:text-slate-300" />
                <span>Recent Ward Emergency History ({pastIncidents.length})</span>
              </h3>
              <button
                onClick={() => onNavigateTab('incidents')}
                className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <span>View Full Log</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>

            {pastIncidents.length === 0 ? (
              <div className="p-6 text-center bg-slate-50/70 dark:bg-slate-800/30 rounded-xl border border-dashed border-slate-200 dark:border-slate-700 text-slate-400 dark:text-slate-500 text-xs">
                No past emergency incidents on record for this resident.
              </div>
            ) : (
              <div className="space-y-2">
                {pastIncidents.slice(0, 4).map((inc) => (
                  <div
                    key={inc.id}
                    onClick={() => onSelectIncident(inc)}
                    className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 hover:bg-slate-100 dark:hover:bg-slate-800/60 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 cursor-pointer text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900 dark:text-slate-100">
                          Incident #{inc.id} &bull; {inc.category_display || inc.category}
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full uppercase bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                          {inc.status_display}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {inc.message || 'Emergency alert'} &bull; {new Date(inc.created_at).toLocaleString()}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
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

          {/* 6. Ward Safety Notifications Preview */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm uppercase tracking-wider flex items-center gap-2">
                <Bell className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>Ward Safety Notifications &amp; Alerts</span>
              </h3>
              <button
                onClick={() => onNavigateTab('notifications')}
                className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <span>View All Notifications</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>

            {guardianNotifications.length === 0 ? (
              <p className="text-xs text-slate-400 dark:text-slate-500 italic p-4 text-center bg-slate-50/70 dark:bg-slate-800/40 rounded-xl">
                No notifications recorded yet.
              </p>
            ) : (
              <div className="space-y-1.5">
                {guardianNotifications.map((n) => (
                  <div
                    key={n.id}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/50 dark:bg-slate-800/40 flex items-center justify-between text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${n.is_read ? 'bg-slate-400' : 'bg-blue-600'}`} />
                      <span className="font-semibold text-slate-800 dark:text-slate-200">{n.title}</span>
                    </div>
                    <span className="text-[10px] text-slate-400 dark:text-slate-500 font-mono shrink-0">
                      {new Date(n.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 7. Link Additional Ward Option (Expandable / Inline) */}
          <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="space-y-0.5">
              <span className="font-bold text-slate-800 dark:text-slate-200">Need to link another resident ward?</span>
              <p className="text-slate-500 dark:text-slate-400 text-[11px]">
                Enter an invitation token from another family member to monitor multiple residents from this account.
              </p>
            </div>
            <form onSubmit={handleAcceptByToken} className="flex items-center gap-2 shrink-0">
              <input
                type="text"
                placeholder="Paste code or token"
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                className="px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg font-mono text-xs w-48 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
              <button
                type="submit"
                disabled={tokenSubmitting || !tokenInput.trim()}
                className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 rounded-lg font-bold text-xs disabled:opacity-50 transition-colors cursor-pointer"
              >
                {tokenSubmitting ? '...' : 'Link'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
