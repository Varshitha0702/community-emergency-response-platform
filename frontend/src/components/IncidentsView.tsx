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
  UserPlus,
  Loader2,
} from 'lucide-react';
import { Incident, User, EscalationEvent, AssistanceActivity, AssistanceStatus, VolunteerAvailability } from '../types/api';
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
  onIncidentUpdated?: (updatedIncident?: Incident) => void;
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

  // Admin Incident Assignment State
  const [volunteers, setVolunteers] = useState<VolunteerAvailability[]>([]);
  const [loadingVolunteers, setLoadingVolunteers] = useState(false);
  const [showAdminAssign, setShowAdminAssign] = useState(false);
  const [selectedVolunteerId, setSelectedVolunteerId] = useState<number | null>(null);
  const [assignError, setAssignError] = useState<string | null>(null);

  const fetchAvailableVolunteers = async () => {
    setLoadingVolunteers(true);
    try {
      const list = await apiService.getVolunteers();
      setVolunteers(list);
    } finally {
      setLoadingVolunteers(false);
    }
  };

  const handleAdminAssign = async (incidentId: number) => {
    if (!selectedVolunteerId) {
      setAssignError('Please select a volunteer from the available list.');
      return;
    }
    setActionLoading(true);
    setAssignError(null);
    setFeedbackMessage(null);
    const res = await apiService.assignIncident(incidentId, selectedVolunteerId);
    setActionLoading(false);
    if (res.success) {
      if (res.incident) {
        onSelectIncident(res.incident);
      }
      if (onIncidentUpdated) onIncidentUpdated(res.incident);
      setShowAdminAssign(false);
      setSelectedVolunteerId(null);
      setFeedbackMessage(res.message || 'Incident successfully assigned to volunteer.');
    } else {
      setAssignError(res.error || 'Failed to assign incident.');
    }
  };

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
    if (onIncidentUpdated) onIncidentUpdated();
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
      if (onIncidentUpdated) onIncidentUpdated(res.incident);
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
      if (onIncidentUpdated) onIncidentUpdated();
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
      if (onIncidentUpdated) onIncidentUpdated(res.incident);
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
      if (onIncidentUpdated) onIncidentUpdated(res.incident);
      setFeedbackMessage('Incident safely resolved and closed.');
    } else if (res && !res.success) {
      setFeedbackMessage(res.error || 'Failed to resolve incident');
    }
  };

  const handleSendMessage = async (id: number) => {
    if (!newUpdateMessage.trim()) return;
    await apiService.addIncidentUpdate(id, newUpdateMessage.trim());
    setNewUpdateMessage('');
    if (onIncidentUpdated) onIncidentUpdated();
  };

  return (
    <div className="space-y-6">
      {/* Top Header & Filter Tabs */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">Incident Command &amp; Response Center</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Real-time emergency tracking, guardian escalation logs, and responder dispatching
          </p>
        </div>

        <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl self-start">
          <button
            onClick={() => setFilter('ALL')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              filter === 'ALL' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            All Incidents ({incidents.length})
          </button>
          <button
            onClick={() => setFilter('ACTIVE')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              filter === 'ACTIVE' ? 'bg-red-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Active Alerts ({incidents.filter((i) => i.status === 'OPEN' || i.status === 'ACTIVE_RESPONSE').length})
          </button>
          <button
            onClick={() => setFilter('RESOLVED')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              filter === 'RESOLVED' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Resolved ({incidents.filter((i) => i.status === 'RESOLVED').length})
          </button>
        </div>
      </div>

      {/* Incidents List */}
      <div className="space-y-3">
        {filteredIncidents.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-12 text-center border border-slate-200 dark:border-slate-800 shadow-sm">
            <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto mb-3" />
            <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base">No Incidents Found</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">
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
                className={`bg-white dark:bg-slate-900 rounded-2xl p-5 border transition-all cursor-pointer hover:shadow-md flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                  isActive ? 'border-red-200 dark:border-red-900/60 bg-red-50/20 dark:bg-red-950/20' : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-start gap-4">
                  <div
                    className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 font-bold text-sm shadow-sm ${
                      incident.status === 'RESOLVED'
                        ? 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                        : incident.status === 'ACTIVE_RESPONSE'
                        ? 'bg-blue-100 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                        : 'bg-red-600 text-white animate-pulse'
                    }`}
                  >
                    #{incident.id}
                  </div>

                  <div>
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="font-bold text-slate-900 dark:text-slate-100 text-sm">{incident.category_display}</span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                          incident.status === 'RESOLVED'
                            ? 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
                            : incident.status === 'ACTIVE_RESPONSE'
                            ? 'bg-blue-100 dark:bg-blue-950/50 text-blue-800 dark:text-blue-300'
                            : 'bg-red-100 dark:bg-red-950/50 text-red-800 dark:text-red-300'
                        }`}
                      >
                        {incident.status_display}
                      </span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                        incident.escalation_stage === 'COMMUNITY_BROADCAST'
                          ? 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800'
                          : incident.escalation_stage === 'SECONDARY_GUARDIAN'
                          ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                          : 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800'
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
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                            : incident.current_assistance_status === 'ASSISTANCE_IN_PROGRESS'
                            ? 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800'
                            : incident.current_assistance_status === 'ARRIVED'
                            ? 'bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800'
                            : incident.current_assistance_status === 'ON_THE_WAY'
                            ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                            : 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                        }`}>
                          Assistance: {incident.current_assistance_status.replace(/_/g, ' ')}
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-700 dark:text-slate-300 font-medium mb-1.5">{incident.message}</p>

                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="flex items-center gap-1 font-semibold text-slate-800 dark:text-slate-200">
                        Resident: {incident.resident_name} ({incident.flat_display})
                      </span>
                      <span>&bull;</span>
                      <span className="flex items-center gap-1 font-mono text-slate-600 dark:text-slate-400">
                        <Clock className="w-3 h-3" />
                        {new Date(incident.created_at).toLocaleString()}
                      </span>
                      {incident.latitude && (
                        <>
                          <span>&bull;</span>
                          <span className="flex items-center gap-1 text-slate-600 dark:text-slate-400">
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
                      <span className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 block">Assigned Responder</span>
                      <span className="text-xs font-bold text-blue-700 dark:text-blue-400">{incident.responder_name}</span>
                    </div>
                  ) : (
                    <span className="text-xs font-semibold text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-2.5 py-1 rounded-lg">
                      Pending Acceptance
                    </span>
                  )}
                  <ChevronRight className="w-5 h-5 text-slate-400 dark:text-slate-500" />
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Incident Detail Modal */}
      {selectedIncident && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-slate-100 dark:border-slate-800 overflow-hidden">
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-800/50">
              <div className="flex items-center gap-3">
                <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-red-600 text-white font-mono">
                  #{selectedIncident.id}
                </span>
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base">{selectedIncident.category_display}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {selectedIncident.resident_name} &bull; {selectedIncident.flat_display}
                  </p>
                </div>
              </div>

              <button
                onClick={() => onSelectIncident(null)}
                className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Scrollable Body */}
            <div className="p-6 overflow-y-auto space-y-5 text-xs">
              {/* Emergency Summary */}
              <div className="bg-slate-50 dark:bg-slate-800/40 p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="font-bold text-slate-700 dark:text-slate-300">Situation Message:</span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                      selectedIncident.status === 'RESOLVED'
                        ? 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
                        : 'bg-red-100 dark:bg-red-950/50 text-red-800 dark:text-red-300'
                    }`}
                  >
                    {selectedIncident.status_display}
                  </span>
                </div>
                <p className="text-slate-900 dark:text-slate-100 text-sm font-medium">{selectedIncident.message}</p>
                <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex flex-wrap gap-4 text-slate-600 dark:text-slate-400 font-mono text-[11px]">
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
              <div className="bg-slate-50 dark:bg-slate-800/40 rounded-xl p-4 border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <Layers className="w-4 h-4 text-slate-700 dark:text-slate-300" />
                    <span className="font-bold text-slate-900 dark:text-slate-100 text-xs">Guardian Escalation Pipeline</span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950/50 text-blue-800 dark:text-blue-300 font-mono">
                      Level {selectedIncident.escalation_level ?? 1}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase border ${
                      selectedIncident.status === 'RESOLVED' || selectedIncident.escalation_status === 'COMPLETED'
                        ? 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                        : selectedIncident.status === 'CANCELLED' || selectedIncident.escalation_status === 'CANCELLED'
                        ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        : selectedIncident.escalation_status === 'ACKNOWLEDGED'
                        ? 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                        : selectedIncident.escalation_status === 'ESCALATED'
                        ? 'bg-red-100 dark:bg-red-950/50 text-red-800 dark:text-red-300 border-red-200 dark:border-red-800'
                        : 'bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                    }`}>
                      Status: {
                        selectedIncident.status === 'RESOLVED' || selectedIncident.escalation_status === 'COMPLETED'
                          ? 'COMPLETED (RESOLVED)'
                          : selectedIncident.status === 'CANCELLED' || selectedIncident.escalation_status === 'CANCELLED'
                          ? 'CANCELLED'
                          : selectedIncident.escalation_status || 'PENDING'
                      }
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300">
                      Current: {selectedIncident.stage_display}
                    </span>
                  </div>
                </div>

                {/* Response Deadline / Guardian Response Status Details */}
                <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs">
                  <div className="flex items-center gap-2">
                    {selectedIncident.status === 'RESOLVED' || selectedIncident.escalation_status === 'COMPLETED' ? (
                      <span className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        Incident resolved &bull; Guardian escalation pipeline completed
                      </span>
                    ) : selectedIncident.status === 'CANCELLED' || selectedIncident.escalation_status === 'CANCELLED' ? (
                      <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400 font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                        Incident cancelled &bull; Guardian escalation pipeline stopped
                      </span>
                    ) : selectedIncident.guardian_responded_at ? (
                      <span className="flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        Guardian Responded at {new Date(selectedIncident.guardian_responded_at).toLocaleTimeString()}
                      </span>
                    ) : selectedIncident.response_deadline ? (
                      <span className="flex items-center gap-1 text-amber-800 dark:text-amber-300 font-mono">
                        <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 animate-spin" />
                        Current Tier Deadline: {new Date(selectedIncident.response_deadline).toLocaleTimeString()}
                      </span>
                    ) : (
                      <span className="text-slate-500 dark:text-slate-400">Escalation completed / community broadcast active</span>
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
                      className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg text-[11px] font-semibold flex items-center gap-1"
                    >
                      <History className="w-3 h-3" />
                      <span>{showTimeline ? 'Hide History' : 'Escalation History'}</span>
                    </button>
                  </div>
                </div>

                {/* Audit Timeline List */}
                {showTimeline && (
                  <div className="p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-2 mt-2">
                    <span className="text-[11px] font-bold text-slate-800 dark:text-slate-200 block border-b border-slate-100 dark:border-slate-800 pb-1">
                      Escalation Audit Trail ({escalationEvents.length} events recorded)
                    </span>
                    {escalationEvents.length === 0 ? (
                      <p className="text-slate-400 dark:text-slate-500 text-[11px]">No escalation events recorded yet.</p>
                    ) : (
                      <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1 font-mono text-[11px]">
                        {escalationEvents.map((ev) => (
                          <div key={ev.id} className="p-2 rounded bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 flex items-start justify-between gap-2">
                            <div>
                              <span className="font-bold text-slate-800 dark:text-slate-200">[Tier {ev.level}] {ev.event_type_display}</span>
                              {ev.target_name && <p className="text-slate-600 dark:text-slate-400 text-[10px]">Target: {ev.target_name} ({ev.target_phone || 'User'})</p>}
                              {ev.notes && <p className="text-slate-500 dark:text-slate-400 text-[10px] italic">{ev.notes}</p>}
                            </div>
                            <span className="text-[10px] text-slate-400 dark:text-slate-500 shrink-0">
                              {new Date(ev.created_at).toLocaleTimeString()}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {selectedIncident.status === 'ESCALATED' && (
                  <div className="flex items-center gap-2 p-2.5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-lg text-xs text-red-800 dark:text-red-300 font-semibold">
                    <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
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
                        statusBadge = <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300">PASSED</span>;
                        cardClass = 'bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-300';
                      } else if (isCurrent) {
                        statusBadge = <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-600 text-white">RESOLVED</span>;
                        cardClass = 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-700 ring-1 ring-emerald-300 dark:ring-emerald-700 text-emerald-900 dark:text-emerald-200 shadow-sm';
                      } else {
                        statusBadge = <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500">CANCELLED</span>;
                        cardClass = 'bg-slate-50/50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500 opacity-60';
                      }
                    } else if (isCancelled) {
                      if (isPassed) {
                        statusBadge = <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300">PASSED</span>;
                        cardClass = 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400';
                      } else {
                        statusBadge = <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500">CANCELLED</span>;
                        cardClass = 'bg-slate-50/50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500 opacity-60';
                      }
                    } else {
                      if (isPassed) {
                        statusBadge = <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300">PASSED</span>;
                        cardClass = 'bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-300';
                      } else if (isCurrent) {
                        statusBadge = <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-blue-600 text-white animate-pulse">ACTIVE</span>;
                        cardClass = 'bg-blue-50 dark:bg-blue-950/30 border-blue-300 dark:border-blue-700 ring-1 ring-blue-300 dark:ring-blue-700 text-blue-900 dark:text-blue-200 shadow-sm';
                      } else {
                        statusBadge = <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500">QUEUED</span>;
                        cardClass = 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500';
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
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : isCurrent
                                ? 'text-blue-600 dark:text-blue-400'
                                : isPassed
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-slate-400 dark:text-slate-500'
                            }`} />
                            {tier.label.split(':')[0]}
                          </span>
                          {statusBadge}
                        </div>
                        <p className={`text-[10px] leading-tight ${
                          isResolved && isCurrent
                            ? 'text-emerald-700 dark:text-emerald-300 font-semibold'
                            : isCurrent
                            ? 'text-blue-700 dark:text-blue-300'
                            : isPassed
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : 'text-slate-400 dark:text-slate-500'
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
              <div className="bg-slate-50 dark:bg-slate-800/40 rounded-xl p-4 border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <Activity className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span className="font-bold text-slate-900 dark:text-slate-100 text-xs">Community Assistance Lifecycle</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase border ${
                      selectedIncident.current_assistance_status === 'COMPLETED'
                        ? 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                        : selectedIncident.current_assistance_status === 'ASSISTANCE_IN_PROGRESS'
                        ? 'bg-indigo-100 dark:bg-indigo-950/50 text-indigo-800 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800'
                        : selectedIncident.current_assistance_status === 'ARRIVED'
                        ? 'bg-purple-100 dark:bg-purple-950/50 text-purple-800 dark:text-purple-300 border-purple-200 dark:border-purple-800'
                        : selectedIncident.current_assistance_status === 'ON_THE_WAY'
                        ? 'bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                        : selectedIncident.current_assistance_status === 'ACCEPTED'
                        ? 'bg-blue-100 dark:bg-blue-950/50 text-blue-800 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}>
                      Current: {selectedIncident.current_assistance_status ? selectedIncident.current_assistance_status.replace(/_/g, ' ') : (selectedIncident.responder_name ? 'ACCEPTED' : 'AWAITING RESPONDER')}
                    </span>

                    {selectedIncident.responder_name && (
                      <button
                        type="button"
                        onClick={() => fetchAssistanceActivities(selectedIncident.id)}
                        className="px-2.5 py-1 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-[11px] font-semibold flex items-center gap-1 shadow-2xs"
                      >
                        <History className="w-3 h-3 text-slate-500 dark:text-slate-400" />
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
                            ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-700 ring-1 ring-emerald-300 dark:ring-emerald-700 text-emerald-900 dark:text-emerald-200 shadow-xs'
                            : isPassed
                            ? 'bg-slate-50 dark:bg-slate-800 border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-400'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        <div className="flex items-center justify-center gap-1 mb-0.5">
                          {isPassed ? (
                            <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                          ) : isCurrent ? (
                            <span className="w-2 h-2 rounded-full bg-emerald-600 dark:bg-emerald-400 animate-ping inline-block" />
                          ) : (
                            <span className="w-2 h-2 rounded-full bg-slate-300 dark:bg-slate-600 inline-block" />
                          )}
                          <span className="font-bold text-[10px] uppercase">{stg.label}</span>
                        </div>
                        <p className="text-[9px] text-slate-500 dark:text-slate-400 leading-none">{stg.sub}</p>
                      </div>
                    );
                  })}
                </div>

                {/* Assistance Activity Log list */}
                {showAssistanceActivities && (
                  <div className="p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-2 mt-2">
                    <span className="text-[11px] font-bold text-slate-800 dark:text-slate-200 block border-b border-slate-100 dark:border-slate-800 pb-1">
                      Assistance Activity Audit Trail ({assistanceActivities.length} logs recorded)
                    </span>
                    {assistanceActivities.length === 0 ? (
                      <p className="text-slate-400 dark:text-slate-500 text-[11px]">No assistance activity logged yet.</p>
                    ) : (
                      <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1 font-mono text-[11px]">
                        {assistanceActivities.map((act) => (
                          <div key={act.id} className="p-2 rounded bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 flex items-start justify-between gap-2">
                            <div>
                              <span className="font-bold text-emerald-800 dark:text-emerald-400">[{act.status_display || act.status}]</span>
                              <span className="text-slate-700 dark:text-slate-300 ml-1.5 font-semibold">by {act.responder_name || 'Responder'} ({act.responder_role})</span>
                              {act.notes && <p className="text-slate-600 dark:text-slate-400 text-[10px] italic mt-0.5">{act.notes}</p>}
                            </div>
                            <span className="text-[10px] text-slate-400 dark:text-slate-500 shrink-0">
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
              <div className="p-4 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50/50 dark:bg-blue-950/20 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-blue-900 dark:text-blue-300 text-xs">Response Status &amp; Action Dispatch</span>
                  {feedbackMessage && (
                    <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
                      {feedbackMessage}
                    </span>
                  )}
                </div>

                {isResponder ? (
                  <>
                    {selectedIncident.responder_name ? (
                      <div className="flex items-center justify-between text-xs">
                        <div>
                          <p className="font-bold text-slate-900 dark:text-slate-100">{selectedIncident.responder_name}</p>
                          <p className="text-slate-500 dark:text-slate-400">Role: {selectedIncident.responder_role}</p>
                        </div>
                        {selectedIncident.acknowledged_at && (
                          <span className="text-slate-500 dark:text-slate-400 text-[11px] font-mono">
                            Accepted at {new Date(selectedIncident.acknowledged_at).toLocaleTimeString()}
                          </span>
                        )}
                      </div>
                    ) : (
                      <p className="text-amber-800 dark:text-amber-400 text-xs">
                        No responder has formally accepted this incident yet.
                      </p>
                    )}

                    {/* Responder Action Buttons: Displayed exclusively to authorized responders */}
                    {selectedIncident.status !== 'RESOLVED' && (
                      <div className="flex flex-col gap-2.5 pt-2 border-t border-blue-200 dark:border-blue-800">
                        {!selectedIncident.responder_name && !selectedIncident.assigned_responder_id ? (
                          <div className="space-y-3">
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
                                <div className="flex items-center gap-2 ml-auto flex-wrap">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const nextShow = !showAdminAssign;
                                      setShowAdminAssign(nextShow);
                                      if (nextShow) {
                                        fetchAvailableVolunteers();
                                      }
                                    }}
                                    className="px-3.5 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm"
                                  >
                                    <UserPlus className="w-3.5 h-3.5" />
                                    <span>{showAdminAssign ? 'Cancel Assign' : 'Assign to Volunteer'}</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => setShowResolveModal(true)}
                                    className="px-3 py-2 bg-slate-700 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold flex items-center gap-1.5"
                                  >
                                    <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
                                    <span>Admin Force Resolve</span>
                                  </button>
                                </div>
                              )}
                            </div>

                            {/* Admin Volunteer Assignment Drawer */}
                            {showAdminAssign && isAdmin && (
                              <div className="p-3.5 bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800 rounded-xl space-y-2.5">
                                <div className="flex items-center justify-between text-xs">
                                  <span className="font-bold text-purple-900 dark:text-purple-300 flex items-center gap-1.5">
                                    <UserPlus className="w-4 h-4 text-purple-700 dark:text-purple-400" />
                                    Dispatch Available Volunteer
                                  </span>
                                  <span className="text-[11px] text-purple-700 dark:text-purple-300 font-medium">
                                    {
                                      volunteers.filter(
                                        (v) =>
                                          v.is_available &&
                                          v.availability_status === 'AVAILABLE' &&
                                          (!selectedIncident.society || !v.society || v.society === selectedIncident.society)
                                      ).length
                                    }{' '}
                                    available in society
                                  </span>
                                </div>

                                {assignError && (
                                  <div className="p-2.5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-lg text-xs text-red-700 dark:text-red-300 flex items-center gap-1.5">
                                    <AlertCircle className="w-3.5 h-3.5 text-red-500 shrink-0" />
                                    <span>{assignError}</span>
                                  </div>
                                )}

                                {loadingVolunteers ? (
                                  <div className="py-2 text-center text-slate-500 dark:text-slate-400 text-xs flex items-center justify-center gap-2">
                                    <Loader2 className="w-3.5 h-3.5 animate-spin text-purple-600 dark:text-purple-400" />
                                    <span>Loading verified volunteers...</span>
                                  </div>
                                ) : (
                                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                                    <select
                                      value={selectedVolunteerId || ''}
                                      onChange={(e) => setSelectedVolunteerId(Number(e.target.value) || null)}
                                      className="flex-1 px-3 py-2 bg-white dark:bg-slate-900 border border-purple-300 dark:border-purple-700 text-slate-900 dark:text-slate-100 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-purple-500"
                                    >
                                      <option value="">-- Choose an available volunteer --</option>
                                      {volunteers
                                        .filter(
                                          (v) =>
                                            v.is_available &&
                                            v.availability_status === 'AVAILABLE' &&
                                            (!selectedIncident.society || !v.society || v.society === selectedIncident.society)
                                        )
                                        .map((v) => (
                                          <option key={v.user_id} value={v.user_id}>
                                            {v.full_name || v.username} (@{v.username}) &bull; {v.society_name || 'Society'}
                                            {v.first_aid_certified ? ' [First Aid]' : ''}
                                            {v.cpr_trained ? ' [CPR]' : ''}
                                          </option>
                                        ))}
                                    </select>

                                    <button
                                      type="button"
                                      onClick={() => handleAdminAssign(selectedIncident.id)}
                                      disabled={!selectedVolunteerId || actionLoading}
                                      className="px-4 py-2 bg-purple-700 hover:bg-purple-800 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition shrink-0"
                                    >
                                      {actionLoading ? (
                                        <>
                                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                          <span>Assigning...</span>
                                        </>
                                      ) : (
                                        <>
                                          <UserCheck className="w-3.5 h-3.5" />
                                          <span>Assign Volunteer</span>
                                        </>
                                      )}
                                    </button>
                                  </div>
                                )}
                              </div>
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
                                className="px-3 py-2 bg-white dark:bg-slate-800 hover:bg-red-50 dark:hover:bg-red-950/40 text-red-700 dark:text-red-300 border border-red-300 dark:border-red-800 rounded-xl text-xs font-semibold flex items-center gap-1.5"
                              >
                                <UserX className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
                                <span>Decline / Release Assignment</span>
                              </button>

                              {/* Admin force resolve override */}
                              {isAdmin && selectedIncident.current_assistance_status !== 'ASSISTANCE_IN_PROGRESS' && (
                                <button
                                  type="button"
                                  onClick={() => setShowResolveModal(true)}
                                  className="px-3 py-2 bg-slate-700 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 ml-auto"
                                  title="Administrative override to close incident directly"
                                >
                                  <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
                                  <span>Admin Force Resolve</span>
                                </button>
                              )}
                            </div>

                            {/* Sequential assistance workflow enforcement notice */}
                            {selectedIncident.current_assistance_status !== 'ASSISTANCE_IN_PROGRESS' && (
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 bg-white/70 dark:bg-slate-800 border border-blue-100 dark:border-blue-900/40 rounded-lg px-2.5 py-1 flex items-center gap-1.5">
                                <Clock className="w-3.5 h-3.5 text-blue-500 dark:text-blue-400 shrink-0" />
                                <span>
                                  Sequential stages: <strong>ACCEPTED &rarr; ON THE WAY &rarr; ARRIVED &rarr; IN PROGRESS &rarr; RESOLVED</strong>. Skipping stages is restricted.
                                </span>
                              </p>
                            )}
                          </>
                        ) : (
                          <div className="text-xs text-slate-600 dark:text-slate-400 bg-white/60 dark:bg-slate-800 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800">
                            Currently assigned to <strong className="text-slate-900 dark:text-slate-200">{selectedIncident.responder_name}</strong>. Only the designated responder or estate administrator can update assistance progress stages.
                          </div>
                        )}
                      </div>
                    )}
                  </>
                ) : (
                  /* Resident View: Clear status indicating whether a responder has accepted, without internal coordination controls */
                  <div>
                    {selectedIncident.responder_name ? (
                      <div className="flex items-start gap-2.5 text-xs text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 rounded-xl border border-emerald-200 dark:border-emerald-800">
                        <UserCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                        <div>
                          <p className="font-semibold">
                            Responder <strong>{selectedIncident.responder_name}</strong> ({selectedIncident.responder_role}) has accepted your emergency request.
                          </p>
                          <p className="text-xs font-medium text-emerald-900 dark:text-emerald-200 mt-1">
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
                            <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-mono mt-0.5">
                              Accepted at {new Date(selectedIncident.acknowledged_at).toLocaleTimeString()}
                            </p>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2.5 rounded-xl border border-amber-200 dark:border-amber-800">
                        <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 animate-pulse" />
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
                <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-200 space-y-1">
                  <span className="font-bold text-xs flex items-center gap-1.5 text-emerald-800 dark:text-emerald-400">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    Formal Incident Closure Report
                  </span>
                  <p className="text-xs mt-1">{selectedIncident.closure_notes || 'Resolved safely.'}</p>
                  <p className="text-[10px] text-emerald-700 dark:text-emerald-400 font-mono mt-1">
                    Resolved at: {selectedIncident.resolved_at ? new Date(selectedIncident.resolved_at).toLocaleString() : 'N/A'}
                  </p>
                </div>
              )}

              {/* Incident lifecycle, closure documentation & history (Milestone 3 Steps 5-6) */}
              <IncidentLifecyclePanel
                incident={selectedIncident}
                canManage={isResponder}
                onChanged={() => {
                  if (onIncidentUpdated) onIncidentUpdated();
                }}
              />

              {/* Emergency Chat Module (Milestone 3 - Step 3: Anand) */}
              <div className="pt-2">
                <EmergencyChatModule
                  incident={selectedIncident}
                  currentUser={currentUser}
                  onRefreshData={() => {
                    if (onIncidentUpdated) onIncidentUpdated();
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Resolve Incident Closure Modal - Restricted to Authorized Responders */}
      {isResponder && showResolveModal && selectedIncident && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 dark:border-slate-800 space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Close Incident #{selectedIncident.id}</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Please enter official closure documentation explaining the assistance rendered and final resident status.
            </p>

            <textarea
              rows={3}
              value={closureNotes}
              onChange={(e) => setClosureNotes(e.target.value)}
              placeholder="e.g. Resident assisted to bed safely, vitals normal, family member on site."
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500 placeholder:text-slate-400 dark:placeholder:text-slate-500"
            />

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowResolveModal(false)}
                className="flex-1 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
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
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 dark:border-slate-800 space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Release Incident #{selectedIncident.id} Assignment</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Releasing this assignment will return the incident to open status so other verified volunteers or security can respond immediately.
            </p>

            <input
              type="text"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Reason for releasing (e.g. Traffic delay, higher priority emergency)..."
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500 placeholder:text-slate-400 dark:placeholder:text-slate-500"
            />

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowRejectModal(false)}
                className="flex-1 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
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
