import React, { useState } from 'react';
import {
  AlertTriangle,
  Clock,
  UserCheck,
  MapPin,
  CheckCircle2,
  Send,
  MessageSquare,
  FileCheck,
  ChevronRight,
  X,
  Phone,
  Shield,
  Radio,
  Users,
  Layers,
  AlertCircle,
  History,
  ShieldAlert,
  Navigation,
  CheckSquare,
  UserX,
  Activity,
} from 'lucide-react';
import { Incident, User, EscalationEvent, AssistanceActivity, AssistanceStatus } from '../types/api';
import { apiService } from '../services/api';
import { IncidentLifecyclePanel } from './IncidentLifecyclePanel';
import { EmergencyChatModule } from './EmergencyChatModule';

const ESCALATION_TIERS = [
  { key: 'PRIMARY_GUARDIAN', label: 'Tier 1: Primary Guardian', sub: 'Immediate notification to resident-designated primary guardian', icon: Shield },
  { key: 'SECONDARY_GUARDIAN', label: 'Tier 2: Secondary Guardian', sub: 'Escalated to backup guardian if unacknowledged', icon: Users },
  { key: 'COMMUNITY_BROADCAST', label: 'Tier 3: Security & Community', sub: 'Broadcast to on-duty security desk and certified volunteers', icon: Radio },
] as const;

const ASSISTANCE_STAGES = [
  { key: 'ACCEPTED', label: 'Accepted', sub: 'Responder accepted' },
  { key: 'ON_THE_WAY', label: 'En Route', sub: 'Responder traveling' },
  { key: 'ARRIVED', label: 'Arrived', sub: 'On scene at unit' },
  { key: 'ASSISTANCE_IN_PROGRESS', label: 'Assisting', sub: 'Active emergency aid' },
  { key: 'COMPLETED', label: 'Completed', sub: 'Assistance resolved' },
] as const;

function getTierIndex(stage: string): number {
  if (stage === 'PRIMARY_GUARDIAN') return 0;
  if (stage === 'SECONDARY_GUARDIAN') return 1;
  if (stage === 'COMMUNITY_BROADCAST') return 2;
  return 0;
}

function getAssistanceStageIndex(status?: string): number {
  if (status === 'ACCEPTED') return 0;
  if (status === 'ON_THE_WAY') return 1;
  if (status === 'ARRIVED') return 2;
  if (status === 'ASSISTANCE_IN_PROGRESS') return 3;
  if (status === 'COMPLETED') return 4;
  return -1;
}

interface IncidentsViewProps {
  currentUser: User;
  incidents: Incident[];
  selectedIncident: Incident | null;
  onSelectIncident: (incident: Incident | null) => void;
  onIncidentUpdated: () => void;
}

export const IncidentsView: React.FC<IncidentsViewProps> = ({
  currentUser,
  incidents,
  selectedIncident: propSelectedIncident,
  onSelectIncident,
  onIncidentUpdated,
}) => {
  // Always synchronize the selected incident with the latest authoritative incidents list
  const selectedIncident =
    (propSelectedIncident && incidents.find((i) => i.id === propSelectedIncident.id)) ||
    propSelectedIncident;
  const [filter, setFilter] = useState<'ALL' | 'ACTIVE' | 'RESOLVED'>('ALL');
  const [newUpdateMessage, setNewUpdateMessage] = useState('');
  const [closureNotes, setClosureNotes] = useState('');
  const [showResolveModal, setShowResolveModal] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [escalationEvents, setEscalationEvents] = useState<EscalationEvent[]>([]);
  const [showTimeline, setShowTimeline] = useState(false);
  const [guardianResponding, setGuardianResponding] = useState(false);
  const [assistanceActivities, setAssistanceActivities] = useState<AssistanceActivity[]>([]);
  const [showAssistanceActivities, setShowAssistanceActivities] = useState(false);
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  const fetchEscalationTimeline = async (id: number) => {
    if (showTimeline) {
      setShowTimeline(false);
      return;
    }
    const events = await apiService.getEscalationHistory(id);
    setEscalationEvents(events);
    setShowTimeline(true);
  };

  const fetchAssistanceActivities = async (id: number) => {
    if (showAssistanceActivities) {
      setShowAssistanceActivities(false);
      return;
    }
    const activities = await apiService.getAssistanceActivities(id);
    setAssistanceActivities(activities);
    setShowAssistanceActivities(true);
  };

  const handleGuardianRespond = async (id: number) => {
    setGuardianResponding(true);
    await apiService.guardianRespond(id, 'Guardian acknowledged alert from dashboard');
    setGuardianResponding(false);
    onIncidentUpdated();
  };

  const handleUpdateAssistance = async (status: AssistanceStatus, defaultNotes: string) => {
    if (!selectedIncident) return;
    setActionLoading(true);
    setFeedbackMessage(null);
    const res = await apiService.updateAssistanceProgress(selectedIncident.id, status, defaultNotes);
    setActionLoading(false);
    if (res.success) {
      if (res.incident) {
        onSelectIncident(res.incident);
      }
      onIncidentUpdated();
      const updated = await apiService.getAssistanceActivities(selectedIncident.id);
      setAssistanceActivities(updated);
      setFeedbackMessage(`Assistance stage updated to ${status.replace(/_/g, ' ')}`);
    } else {
      setFeedbackMessage(res.error || 'Failed to update assistance progress');
    }
  };

  const handleDeclineAssignment = async () => {
    if (!selectedIncident) return;
    setActionLoading(true);
    setFeedbackMessage(null);
    const res = await apiService.rejectIncident(selectedIncident.id, rejectReason || 'Responder unable to attend');
    setActionLoading(false);
    setShowRejectModal(false);
    setRejectReason('');
    if (res.success) {
      onIncidentUpdated();
      onSelectIncident(null);
    } else {
      setFeedbackMessage(res.error || 'Failed to decline assignment');
    }
  };

  // Strict role detection: only authorized responders and staff can accept or resolve incidents
  const isResponder = Boolean(
    currentUser &&
    currentUser.primary_role &&
    currentUser.primary_role !== 'RESIDENT' &&
    ['SECURITY_STAFF', 'VOLUNTEER', 'GUARDIAN', 'SOCIETY_ADMIN', 'PLATFORM_ADMIN'].includes(currentUser.primary_role)
  );

  const isAssignedToCurrentUser = Boolean(
    currentUser &&
    selectedIncident && (
      selectedIncident.assigned_responder === currentUser.id ||
      selectedIncident.assigned_responder_id === currentUser.id ||
      (selectedIncident.responder_name && (
        selectedIncident.responder_name.toLowerCase() === currentUser.username.toLowerCase() ||
        selectedIncident.responder_name.toLowerCase() === `${currentUser.first_name} ${currentUser.last_name}`.trim().toLowerCase()
      ))
    )
  );

  const isAdmin = Boolean(
    currentUser &&
    (currentUser.primary_role === 'PLATFORM_ADMIN' || currentUser.primary_role === 'SOCIETY_ADMIN')
  );

  const canManageAssistance = isAssignedToCurrentUser || isAdmin;

  const filteredIncidents = incidents.filter((i) => {
    if (filter === 'ACTIVE') return i.status === 'OPEN' || i.status === 'ACTIVE_RESPONSE';
    if (filter === 'RESOLVED') return i.status === 'RESOLVED';
    return true;
  });

  const handleAcknowledge = async (id: number) => {
    setActionLoading(true);
    setFeedbackMessage(null);
    const res = await apiService.acknowledgeIncident(id);
    setActionLoading(false);
    if (res.success) {
      if (res.incident) {
        onSelectIncident(res.incident);
      }
      onIncidentUpdated();
      setFeedbackMessage('Incident accepted. You are now designated as active responder.');
    } else {
      setFeedbackMessage(res.error || 'Failed to accept incident.');
    }
  };

  const handleResolve = async (id: number) => {
    if (!closureNotes.trim()) return;
    setActionLoading(true);
    setFeedbackMessage(null);

    // If incident is in active assistance, complete via assistance-progress
    const currentStatus = selectedIncident?.current_assistance_status;
    let res;
    if (currentStatus === 'ASSISTANCE_IN_PROGRESS') {
      res = await apiService.updateAssistanceProgress(id, 'COMPLETED', closureNotes.trim());
    } else {
      res = await apiService.resolveIncident(id, closureNotes.trim());
    }

    setActionLoading(false);
    setShowResolveModal(false);
    setClosureNotes('');
    if (res && res.success) {
      if (res.incident) {
        onSelectIncident(res.incident);
      }
      onIncidentUpdated();
      setFeedbackMessage('Incident safely resolved and closed.');
    } else if (res && !res.success) {
      setFeedbackMessage(res.error || 'Failed to resolve incident');
    }
  };

  const handleSendMessage = async (id: number) => {
    if (!newUpdateMessage.trim()) return;
    await apiService.addIncidentUpdate(id, newUpdateMessage.trim());
    setNewUpdateMessage('');
    onIncidentUpdated();
  };

  return (
    <div className="space-y-6">
      {/* Top Header & Filter Tabs */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Incident Command &amp; Response Center</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Real-time emergency tracking, guardian escalation logs, and responder dispatching
          </p>
        </div>

        <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl self-start">
          <button
            onClick={() => setFilter('ALL')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              filter === 'ALL' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All Incidents ({incidents.length})
          </button>
          <button
            onClick={() => setFilter('ACTIVE')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              filter === 'ACTIVE' ? 'bg-red-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Active Alerts ({incidents.filter((i) => i.status === 'OPEN' || i.status === 'ACTIVE_RESPONSE').length})
          </button>
          <button
            onClick={() => setFilter('RESOLVED')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              filter === 'RESOLVED' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Resolved ({incidents.filter((i) => i.status === 'RESOLVED').length})
          </button>
        </div>
      </div>

      {/* Incidents List */}
      <div className="space-y-3">
        {filteredIncidents.length === 0 ? (
          <div className="bg-white rounded-2xl p-12 text-center border border-slate-200 shadow-sm">
            <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto mb-3" />
            <h3 className="font-bold text-slate-900 text-base">No Incidents Found</h3>
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
              There are currently no incidents matching the selected filter.
            </p>
          </div>
        ) : (
          filteredIncidents.map((incident) => {
            const isActive = incident.status === 'OPEN' || incident.status === 'ACTIVE_RESPONSE';
            return (
              <div
                key={incident.id}
                onClick={() => onSelectIncident(incident)}
                className={`bg-white rounded-2xl p-5 border transition-all cursor-pointer hover:shadow-md flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                  isActive ? 'border-red-200 bg-red-50/20' : 'border-slate-200'
                }`}
              >
                <div className="flex items-start gap-4">
                  <div
                    className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 font-bold text-sm shadow-sm ${
                      incident.status === 'RESOLVED'
                        ? 'bg-emerald-100 text-emerald-700'
                        : incident.status === 'ACTIVE_RESPONSE'
                        ? 'bg-blue-100 text-blue-700'
                        : 'bg-red-600 text-white animate-pulse'
                    }`}
                  >
                    #{incident.id}
                  </div>

                  <div>
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="font-bold text-slate-900 text-sm">{incident.category_display}</span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                          incident.status === 'RESOLVED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : incident.status === 'ACTIVE_RESPONSE'
                            ? 'bg-blue-100 text-blue-800'
                            : 'bg-red-100 text-red-800'
                        }`}
                      >
                        {incident.status_display}
                      </span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                        incident.escalation_stage === 'COMMUNITY_BROADCAST'
                          ? 'bg-red-50 text-red-700 border-red-200'
                          : incident.escalation_stage === 'SECONDARY_GUARDIAN'
                          ? 'bg-amber-50 text-amber-700 border-amber-200'
                          : 'bg-blue-50 text-blue-700 border-blue-200'
                      }`}>
                        {incident.stage_display || incident.escalation_stage}
                      </span>
                      {incident.status === 'ESCALATED' && (
                        <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-red-600 text-white animate-pulse">
                          ESCALATED
                        </span>
                      )}
                      {incident.current_assistance_status && (
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                          incident.current_assistance_status === 'COMPLETED'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : incident.current_assistance_status === 'ASSISTANCE_IN_PROGRESS'
                            ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                            : incident.current_assistance_status === 'ARRIVED'
                            ? 'bg-purple-50 text-purple-700 border-purple-200'
                            : incident.current_assistance_status === 'ON_THE_WAY'
                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                            : 'bg-blue-50 text-blue-700 border-blue-200'
                        }`}>
                          Assistance: {incident.current_assistance_status.replace(/_/g, ' ')}
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-700 font-medium mb-1.5">{incident.message}</p>

                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                      <span className="flex items-center gap-1 font-semibold text-slate-800">
                        Resident: {incident.resident_name} ({incident.flat_display})
                      </span>
                      <span>&bull;</span>
                      <span className="flex items-center gap-1 font-mono text-slate-600">
                        <Clock className="w-3 h-3" />
                        {new Date(incident.created_at).toLocaleString()}
                      </span>
                      {incident.latitude && (
                        <>
                          <span>&bull;</span>
                          <span className="flex items-center gap-1 text-slate-600">
                            <MapPin className="w-3 h-3 text-red-500" />
                            GPS: {incident.latitude}, {incident.longitude}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 self-end md:self-center shrink-0">
                  {incident.responder_name ? (
                    <div className="text-right">
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">Assigned Responder</span>
                      <span className="text-xs font-bold text-blue-700">{incident.responder_name}</span>
                    </div>
                  ) : (
                    <span className="text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg">
                      Pending Acceptance
                    </span>
                  )}
                  <ChevronRight className="w-5 h-5 text-slate-400" />
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Incident Detail Modal */}
      {selectedIncident && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-slate-100 overflow-hidden">
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-3">
                <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-red-600 text-white font-mono">
                  #{selectedIncident.id}
                </span>
                <div>
                  <h3 className="font-bold text-slate-900 text-base">{selectedIncident.category_display}</h3>
                  <p className="text-xs text-slate-500">
                    {selectedIncident.resident_name} &bull; {selectedIncident.flat_display}
                  </p>
                </div>
              </div>

              <button
                onClick={() => onSelectIncident(null)}
                className="w-8 h-8 rounded-full bg-slate-200 hover:bg-slate-300 flex items-center justify-center text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Scrollable Body */}
            <div className="p-6 overflow-y-auto space-y-5 text-xs">
              {/* Emergency Summary */}
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="font-bold text-slate-700">Situation Message:</span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                      selectedIncident.status === 'RESOLVED'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-red-100 text-red-800'
                    }`}
                  >
                    {selectedIncident.status_display}
                  </span>
                </div>
                <p className="text-slate-900 text-sm font-medium">{selectedIncident.message}</p>
                <div className="pt-2 border-t border-slate-200 flex flex-wrap gap-4 text-slate-600 font-mono text-[11px]">
                  <span>Location: {selectedIncident.flat_display}</span>
                  <span>Phone: {selectedIncident.resident_phone}</span>
                  {selectedIncident.latitude && (
                    <span>
                      GPS: {selectedIncident.latitude}, {selectedIncident.longitude}
                    </span>
                  )}
                  <span>Logged: {new Date(selectedIncident.created_at).toLocaleTimeString()}</span>
                </div>
              </div>

              {/* Escalation Stage Progression Stepper */}
              <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <Layers className="w-4 h-4 text-slate-700" />
                    <span className="font-bold text-slate-900 text-xs">Guardian Escalation Pipeline</span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 font-mono">
                      Level {selectedIncident.escalation_level ?? 1}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase border ${
                      selectedIncident.status === 'RESOLVED' || selectedIncident.escalation_status === 'COMPLETED'
                        ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                        : selectedIncident.status === 'CANCELLED' || selectedIncident.escalation_status === 'CANCELLED'
                        ? 'bg-slate-100 text-slate-700 border-slate-200'
                        : selectedIncident.escalation_status === 'ACKNOWLEDGED'
                        ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                        : selectedIncident.escalation_status === 'ESCALATED'
                        ? 'bg-red-100 text-red-800 border-red-200'
                        : 'bg-amber-100 text-amber-800 border-amber-200'
                    }`}>
                      Status: {
                        selectedIncident.status === 'RESOLVED' || selectedIncident.escalation_status === 'COMPLETED'
                          ? 'COMPLETED (RESOLVED)'
                          : selectedIncident.status === 'CANCELLED' || selectedIncident.escalation_status === 'CANCELLED'
                          ? 'CANCELLED'
                          : selectedIncident.escalation_status || 'PENDING'
                      }
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700">
                      Current: {selectedIncident.stage_display}
                    </span>
                  </div>
                </div>

                {/* Response Deadline / Guardian Response Status Details */}
                <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-white border border-slate-200 rounded-lg text-xs">
                  <div className="flex items-center gap-2">
                    {selectedIncident.status === 'RESOLVED' || selectedIncident.escalation_status === 'COMPLETED' ? (
                      <span className="flex items-center gap-1.5 text-emerald-700 font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        Incident resolved &bull; Guardian escalation pipeline completed
                      </span>
                    ) : selectedIncident.status === 'CANCELLED' || selectedIncident.escalation_status === 'CANCELLED' ? (
                      <span className="flex items-center gap-1.5 text-slate-600 font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5 text-slate-500" />
                        Incident cancelled &bull; Guardian escalation pipeline stopped
                      </span>
                    ) : selectedIncident.guardian_responded_at ? (
                      <span className="flex items-center gap-1 text-emerald-700 font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        Guardian Responded at {new Date(selectedIncident.guardian_responded_at).toLocaleTimeString()}
                      </span>
                    ) : selectedIncident.response_deadline ? (
                      <span className="flex items-center gap-1 text-amber-800 font-mono">
                        <Clock className="w-3.5 h-3.5 text-amber-600 animate-spin" />
                        Current Tier Deadline: {new Date(selectedIncident.response_deadline).toLocaleTimeString()}
                      </span>
                    ) : (
                      <span className="text-slate-500">Escalation completed / community broadcast active</span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {/* Guardian Respond Action button */}
                    {(currentUser.primary_role === 'GUARDIAN' || isResponder) &&
                      !selectedIncident.guardian_responded_at &&
                      selectedIncident.status !== 'RESOLVED' && (
                        <button
                          type="button"
                          onClick={() => handleGuardianRespond(selectedIncident.id)}
                          disabled={guardianResponding}
                          className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 shadow-xs"
                        >
                          <ShieldAlert className="w-3 h-3" />
                          <span>{guardianResponding ? 'Recording...' : 'Guardian Acknowledge'}</span>
                        </button>
                      )}

                    <button
                      type="button"
                      onClick={() => fetchEscalationTimeline(selectedIncident.id)}
                      className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-semibold flex items-center gap-1"
                    >
                      <History className="w-3 h-3" />
                      <span>{showTimeline ? 'Hide History' : 'Escalation History'}</span>
                    </button>
                  </div>
                </div>

                {/* Audit Timeline List */}
                {showTimeline && (
                  <div className="p-3 bg-white border border-slate-200 rounded-xl space-y-2 mt-2">
                    <span className="text-[11px] font-bold text-slate-800 block border-b border-slate-100 pb-1">
                      Escalation Audit Trail ({escalationEvents.length} events recorded)
                    </span>
                    {escalationEvents.length === 0 ? (
                      <p className="text-slate-400 text-[11px]">No escalation events recorded yet.</p>
                    ) : (
                      <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1 font-mono text-[11px]">
                        {escalationEvents.map((ev) => (
                          <div key={ev.id} className="p-2 rounded bg-slate-50 border border-slate-100 flex items-start justify-between gap-2">
                            <div>
                              <span className="font-bold text-slate-800">[Tier {ev.level}] {ev.event_type_display}</span>
                              {ev.target_name && <p className="text-slate-600 text-[10px]">Target: {ev.target_name} ({ev.target_phone || 'User'})</p>}
                              {ev.notes && <p className="text-slate-500 text-[10px] italic">{ev.notes}</p>}
                            </div>
                            <span className="text-[10px] text-slate-400 shrink-0">
                              {new Date(ev.created_at).toLocaleTimeString()}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {selectedIncident.status === 'ESCALATED' && (
                  <div className="flex items-center gap-2 p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800 font-semibold">
                    <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                    <span>Incident has been escalated due to response timeout. Alerting higher-priority responders.</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                  {ESCALATION_TIERS.map((tier, idx) => {
                    const currentIdx = getTierIndex(selectedIncident.escalation_stage);
                    const isResolved = selectedIncident.status === 'RESOLVED' || selectedIncident.escalation_status === 'COMPLETED';
                    const isCancelled = selectedIncident.status === 'CANCELLED' || selectedIncident.escalation_status === 'CANCELLED';
                    const isCurrent = currentIdx === idx;
                    const isPassed = currentIdx > idx;
                    const isFuture = currentIdx < idx;
                    const TierIcon = tier.icon;

                    let statusBadge;
                    let cardClass;

                    if (isResolved) {
                      if (isPassed) {
                        statusBadge = <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">PASSED</span>;
                        cardClass = 'bg-emerald-50/60 border-emerald-200 text-emerald-900';
                      } else if (isCurrent) {
                        statusBadge = <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-600 text-white">RESOLVED</span>;
                        cardClass = 'bg-emerald-50 border-emerald-300 ring-1 ring-emerald-300 text-emerald-900 shadow-sm';
                      } else {
                        statusBadge = <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-400">CANCELLED</span>;
                        cardClass = 'bg-slate-50/50 border-slate-200 text-slate-400 opacity-60';
                      }
                    } else if (isCancelled) {
                      if (isPassed) {
                        statusBadge = <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">PASSED</span>;
                        cardClass = 'bg-slate-50 border-slate-200 text-slate-600';
                      } else {
                        statusBadge = <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-400">CANCELLED</span>;
                        cardClass = 'bg-slate-50/50 border-slate-200 text-slate-400 opacity-60';
                      }
                    } else {
                      if (isPassed) {
                        statusBadge = <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">PASSED</span>;
                        cardClass = 'bg-emerald-50/60 border-emerald-200 text-emerald-900';
                      } else if (isCurrent) {
                        statusBadge = <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-blue-600 text-white animate-pulse">ACTIVE</span>;
                        cardClass = 'bg-blue-50 border-blue-300 ring-1 ring-blue-300 text-blue-900 shadow-sm';
                      } else {
                        statusBadge = <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-400">QUEUED</span>;
                        cardClass = 'bg-white border-slate-200 text-slate-400';
                      }
                    }

                    return (
                      <div
                        key={tier.key}
                        className={`p-2.5 rounded-xl border transition-all text-xs ${cardClass}`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-bold text-[11px] flex items-center gap-1.5">
                            <TierIcon className={`w-3.5 h-3.5 ${
                              isResolved && isCurrent
                                ? 'text-emerald-600'
                                : isCurrent
                                ? 'text-blue-600'
                                : isPassed
                                ? 'text-emerald-600'
                                : 'text-slate-400'
                            }`} />
                            {tier.label.split(':')[0]}
                          </span>
                          {statusBadge}
                        </div>
                        <p className={`text-[10px] leading-tight ${
                          isResolved && isCurrent
                            ? 'text-emerald-700 font-semibold'
                            : isCurrent
                            ? 'text-blue-700'
                            : isPassed
                            ? 'text-emerald-700'
                            : 'text-slate-400'
                        }`}>
                          {isResolved && isFuture
                            ? 'Notification cancelled (Incident resolved)'
                            : tier.label.split(':')[1]?.trim()}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Assistance Lifecycle Tracking Stepper (Milestone 3) */}
              <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <Activity className="w-4 h-4 text-emerald-600" />
                    <span className="font-bold text-slate-900 text-xs">Community Assistance Lifecycle</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase border ${
                      selectedIncident.current_assistance_status === 'COMPLETED'
                        ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                        : selectedIncident.current_assistance_status === 'ASSISTANCE_IN_PROGRESS'
                        ? 'bg-indigo-100 text-indigo-800 border-indigo-200'
                        : selectedIncident.current_assistance_status === 'ARRIVED'
                        ? 'bg-purple-100 text-purple-800 border-purple-200'
                        : selectedIncident.current_assistance_status === 'ON_THE_WAY'
                        ? 'bg-amber-100 text-amber-800 border-amber-200'
                        : selectedIncident.current_assistance_status === 'ACCEPTED'
                        ? 'bg-blue-100 text-blue-800 border-blue-200'
                        : 'bg-slate-100 text-slate-700 border-slate-200'
                    }`}>
                      Current: {selectedIncident.current_assistance_status ? selectedIncident.current_assistance_status.replace(/_/g, ' ') : (selectedIncident.responder_name ? 'ACCEPTED' : 'AWAITING RESPONDER')}
                    </span>

                    {selectedIncident.responder_name && (
                      <button
                        type="button"
                        onClick={() => fetchAssistanceActivities(selectedIncident.id)}
                        className="px-2.5 py-1 bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 rounded-lg text-[11px] font-semibold flex items-center gap-1 shadow-2xs"
                      >
                        <History className="w-3 h-3 text-slate-500" />
                        <span>{showAssistanceActivities ? 'Hide Log' : 'Assistance Log'}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Stepper display */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1">
                  {ASSISTANCE_STAGES.map((stg, idx) => {
                    const currentIdx = getAssistanceStageIndex(selectedIncident.current_assistance_status || (selectedIncident.responder_name ? 'ACCEPTED' : undefined));
                    const isPassed = currentIdx > idx;
                    const isCurrent = currentIdx === idx;
                    return (
                      <div
                        key={stg.key}
                        className={`p-2 rounded-xl border text-center transition-all ${
                          isCurrent
                            ? 'bg-emerald-50 border-emerald-300 ring-1 ring-emerald-300 text-emerald-900 shadow-xs'
                            : isPassed
                            ? 'bg-slate-50 border-emerald-200 text-emerald-800'
                            : 'bg-white border-slate-200 text-slate-400'
                        }`}
                      >
                        <div className="flex items-center justify-center gap-1 mb-0.5">
                          {isPassed ? (
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          ) : isCurrent ? (
                            <span className="w-2 h-2 rounded-full bg-emerald-600 animate-ping inline-block" />
                          ) : (
                            <span className="w-2 h-2 rounded-full bg-slate-300 inline-block" />
                          )}
                          <span className="font-bold text-[10px] uppercase">{stg.label}</span>
                        </div>
                        <p className="text-[9px] text-slate-500 leading-none">{stg.sub}</p>
                      </div>
                    );
                  })}
                </div>

                {/* Assistance Activity Log list */}
                {showAssistanceActivities && (
                  <div className="p-3 bg-white border border-slate-200 rounded-xl space-y-2 mt-2">
                    <span className="text-[11px] font-bold text-slate-800 block border-b border-slate-100 pb-1">
                      Assistance Activity Audit Trail ({assistanceActivities.length} logs recorded)
                    </span>
                    {assistanceActivities.length === 0 ? (
                      <p className="text-slate-400 text-[11px]">No assistance activity logged yet.</p>
                    ) : (
                      <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1 font-mono text-[11px]">
                        {assistanceActivities.map((act) => (
                          <div key={act.id} className="p-2 rounded bg-slate-50 border border-slate-100 flex items-start justify-between gap-2">
                            <div>
                              <span className="font-bold text-emerald-800">[{act.status_display || act.status}]</span>
                              <span className="text-slate-700 ml-1.5 font-semibold">by {act.responder_name || 'Responder'} ({act.responder_role})</span>
                              {act.notes && <p className="text-slate-600 text-[10px] italic mt-0.5">{act.notes}</p>}
                            </div>
                            <span className="text-[10px] text-slate-400 shrink-0">
                              {new Date(act.created_at).toLocaleTimeString()}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Response Status / Action Box */}
              <div className="p-4 rounded-xl border border-blue-200 bg-blue-50/50 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-blue-900 text-xs">Response Status &amp; Action Dispatch</span>
                  {feedbackMessage && (
                    <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                      {feedbackMessage}
                    </span>
                  )}
                </div>

                {isResponder ? (
                  <>
                    {selectedIncident.responder_name ? (
                      <div className="flex items-center justify-between text-xs">
                        <div>
                          <p className="font-bold text-slate-900">{selectedIncident.responder_name}</p>
                          <p className="text-slate-500">Role: {selectedIncident.responder_role}</p>
                        </div>
                        {selectedIncident.acknowledged_at && (
                          <span className="text-slate-500 text-[11px] font-mono">
                            Accepted at {new Date(selectedIncident.acknowledged_at).toLocaleTimeString()}
                          </span>
                        )}
                      </div>
                    ) : (
                      <p className="text-amber-800 text-xs">
                        No responder has formally accepted this incident yet.
                      </p>
                    )}

                    {/* Responder Action Buttons: Displayed exclusively to authorized responders */}
                    {selectedIncident.status !== 'RESOLVED' && (
                      <div className="flex flex-col gap-2.5 pt-2 border-t border-blue-200">
                        {!selectedIncident.responder_name && !selectedIncident.assigned_responder_id ? (
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <button
                              type="button"
                              onClick={() => handleAcknowledge(selectedIncident.id)}
                              disabled={actionLoading}
                              className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-sm"
                            >
                              <UserCheck className="w-4 h-4" />
                              <span>Accept &amp; Respond (I am heading there)</span>
                            </button>
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => setShowResolveModal(true)}
                                className="px-3 py-2 bg-slate-700 hover:bg-slate-800 text-slate-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 ml-auto"
                              >
                                <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
                                <span>Admin Force Resolve</span>
                              </button>
                            )}
                          </div>
                        ) : canManageAssistance ? (
                          <>
                            {/* Sequential assistance progress actions: ACCEPTED -> ON_THE_WAY -> ARRIVED -> ASSISTANCE_IN_PROGRESS -> COMPLETED */}
                            <div className="flex flex-wrap items-center gap-2">
                              {/* Stage 1 to 2 transition: Mark On The Way */}
                              {(!selectedIncident.current_assistance_status || selectedIncident.current_assistance_status === 'ACCEPTED') && (
                                <button
                                  type="button"
                                  onClick={() => handleUpdateAssistance('ON_THE_WAY', 'Responder is en route to resident flat')}
                                  disabled={actionLoading}
                                  className="px-4 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-sm"
                                >
                                  <Navigation className="w-4 h-4" />
                                  <span>Departing: Mark On The Way</span>
                                </button>
                              )}

                              {/* Stage 2 to 3 transition: Mark Arrived at Scene */}
                              {selectedIncident.current_assistance_status === 'ON_THE_WAY' && (
                                <button
                                  type="button"
                                  onClick={() => handleUpdateAssistance('ARRIVED', 'Responder arrived at scene / flat')}
                                  disabled={actionLoading}
                                  className="px-4 py-2.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-sm"
                                >
                                  <MapPin className="w-4 h-4" />
                                  <span>Arrived: Mark On Scene</span>
                                </button>
                              )}

                              {/* Stage 3 to 4 transition: Start Active Assistance */}
                              {selectedIncident.current_assistance_status === 'ARRIVED' && (
                                <button
                                  type="button"
                                  onClick={() => handleUpdateAssistance('ASSISTANCE_IN_PROGRESS', 'Active emergency aid is being provided')}
                                  disabled={actionLoading}
                                  className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-sm"
                                >
                                  <Activity className="w-4 h-4" />
                                  <span>Start Aid: Assistance In Progress</span>
                                </button>
                              )}

                              {/* Stage 4 to 5 transition: Complete Aid & Resolve Incident */}
                              {selectedIncident.current_assistance_status === 'ASSISTANCE_IN_PROGRESS' && (
                                <button
                                  type="button"
                                  onClick={() => setShowResolveModal(true)}
                                  disabled={actionLoading}
                                  className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-sm animate-pulse"
                                >
                                  <CheckSquare className="w-4 h-4" />
                                  <span>Complete Aid &amp; Close Incident</span>
                                </button>
                              )}

                              {/* Decline / Release Assignment button */}
                              <button
                                type="button"
                                onClick={() => setShowRejectModal(true)}
                                disabled={actionLoading}
                                className="px-3 py-2 bg-white hover:bg-red-50 text-red-700 border border-red-300 rounded-xl text-xs font-semibold flex items-center gap-1.5"
                              >
                                <UserX className="w-3.5 h-3.5 text-red-600" />
                                <span>Decline / Release Assignment</span>
                              </button>

                              {/* Admin force resolve override */}
                              {isAdmin && selectedIncident.current_assistance_status !== 'ASSISTANCE_IN_PROGRESS' && (
                                <button
                                  type="button"
                                  onClick={() => setShowResolveModal(true)}
                                  className="px-3 py-2 bg-slate-700 hover:bg-slate-800 text-slate-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 ml-auto"
                                  title="Administrative override to close incident directly"
                                >
                                  <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
                                  <span>Admin Force Resolve</span>
                                </button>
                              )}
                            </div>

                            {/* Sequential assistance workflow enforcement notice */}
                            {selectedIncident.current_assistance_status !== 'ASSISTANCE_IN_PROGRESS' && (
                              <p className="text-[11px] text-slate-500 bg-white/70 border border-blue-100 rounded-lg px-2.5 py-1 flex items-center gap-1.5">
                                <Clock className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                                <span>
                                  Sequential stages: <strong>ACCEPTED &rarr; ON THE WAY &rarr; ARRIVED &rarr; IN PROGRESS &rarr; RESOLVED</strong>. Skipping stages is restricted.
                                </span>
                              </p>
                            )}
                          </>
                        ) : (
                          <div className="text-xs text-slate-600 bg-white/60 p-2.5 rounded-xl border border-slate-200">
                            Currently assigned to <strong>{selectedIncident.responder_name}</strong>. Only the designated responder or estate administrator can update assistance progress stages.
                          </div>
                        )}
                      </div>
                    )}
                  </>
                ) : (
                  /* Resident View: Clear status indicating whether a responder has accepted, without internal coordination controls */
                  <div>
                    {selectedIncident.responder_name ? (
                      <div className="flex items-start gap-2.5 text-xs text-emerald-800 bg-emerald-50 px-3.5 py-2.5 rounded-xl border border-emerald-200">
                        <UserCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <div>
                          <p className="font-semibold">
                            Responder <strong>{selectedIncident.responder_name}</strong> ({selectedIncident.responder_role}) has accepted your emergency request.
                          </p>
                          <p className="text-xs font-medium text-emerald-900 mt-1">
                            {selectedIncident.current_assistance_status === 'COMPLETED'
                              ? 'Assistance has been completed successfully.'
                              : selectedIncident.current_assistance_status === 'ASSISTANCE_IN_PROGRESS'
                              ? 'Responder is currently on scene providing assistance.'
                              : selectedIncident.current_assistance_status === 'ARRIVED'
                              ? 'Responder has arrived at your flat / location.'
                              : selectedIncident.current_assistance_status === 'ON_THE_WAY'
                              ? 'Responder is currently traveling to your location.'
                              : 'Responder is preparing to assist you.'}
                          </p>
                          {selectedIncident.acknowledged_at && (
                            <p className="text-[11px] text-emerald-700 font-mono mt-0.5">
                              Accepted at {new Date(selectedIncident.acknowledged_at).toLocaleTimeString()}
                            </p>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 text-xs text-amber-800 bg-amber-50 px-3.5 py-2.5 rounded-xl border border-amber-200">
                        <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 animate-pulse" />
                        <span>
                          {selectedIncident.escalation_stage === 'COMMUNITY_BROADCAST'
                            ? 'Emergency broadcast active. Awaiting responder acceptance.'
                            : 'Incident active. Awaiting responder acceptance.'}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Closure Notes (if resolved) */}
              {selectedIncident.status === 'RESOLVED' && (
                <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-950 space-y-1">
                  <span className="font-bold text-xs flex items-center gap-1.5 text-emerald-800">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    Formal Incident Closure Report
                  </span>
                  <p className="text-xs mt-1">{selectedIncident.closure_notes || 'Resolved safely.'}</p>
                  <p className="text-[10px] text-emerald-700 font-mono mt-1">
                    Resolved at: {selectedIncident.resolved_at ? new Date(selectedIncident.resolved_at).toLocaleString() : 'N/A'}
                  </p>
                </div>
              )}

              {/* Incident lifecycle, closure documentation & history (Milestone 3 Steps 5-6) */}
              <IncidentLifecyclePanel
                incident={selectedIncident}
                canManage={isResponder}
                onChanged={onIncidentUpdated}
              />

              {/* Emergency Chat Module (Milestone 3 - Step 3: Anand) */}
              <div className="pt-2">
                <EmergencyChatModule
                  incident={selectedIncident}
                  currentUser={currentUser}
                  onRefreshData={onIncidentUpdated}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Resolve Incident Closure Modal - Restricted to Authorized Responders */}
      {isResponder && showResolveModal && selectedIncident && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-4">
            <h3 className="text-base font-bold text-slate-900">Close Incident #{selectedIncident.id}</h3>
            <p className="text-xs text-slate-500">
              Please enter official closure documentation explaining the assistance rendered and final resident status.
            </p>

            <textarea
              rows={3}
              value={closureNotes}
              onChange={(e) => setClosureNotes(e.target.value)}
              placeholder="e.g. Resident assisted to bed safely, vitals normal, family member on site."
              className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowResolveModal(false)}
                className="flex-1 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleResolve(selectedIncident.id)}
                disabled={!closureNotes.trim() || actionLoading}
                className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold"
              >
                Submit Closure Report
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Decline / Release Assignment Modal */}
      {isResponder && showRejectModal && selectedIncident && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-4">
            <h3 className="text-base font-bold text-slate-900">Release Incident #{selectedIncident.id} Assignment</h3>
            <p className="text-xs text-slate-500">
              Releasing this assignment will return the incident to open status so other verified volunteers or security can respond immediately.
            </p>

            <input
              type="text"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Reason for releasing (e.g. Traffic delay, higher priority emergency)..."
              className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500"
            />

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowRejectModal(false)}
                className="flex-1 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeclineAssignment}
                disabled={actionLoading}
                className="flex-1 py-2 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-bold"
              >
                Release Assignment
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
