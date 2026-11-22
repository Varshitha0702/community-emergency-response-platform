import React, { useState, useEffect } from 'react';
import {
  HeartHandshake,
  ShieldAlert,
  Activity,
  CheckSquare,
  Navigation,
  MapPin,
  Clock,
  PhoneCall,
  CheckCircle2,
  AlertCircle,
  MessageSquare,
  ChevronRight,
  User,
  Shield,
  History,
  Check,
  AlertTriangle,
  ArrowRight,
} from 'lucide-react';
import {
  User as UserType,
  Incident,
  CommunityAssistanceRequest,
  NotificationItem,
  VolunteerAvailability,
  AssistanceStatus,
} from '../types/api';
import { apiService } from '../services/api';

interface VolunteerDashboardViewProps {
  currentUser: UserType;
  incidents: Incident[];
  communityRequests: CommunityAssistanceRequest[];
  notifications: NotificationItem[];
  onNavigateTab: (tab: string) => void;
  onSelectIncident: (incident: Incident) => void;
  onRefreshData?: () => void;
}

export const VolunteerDashboardView: React.FC<VolunteerDashboardViewProps> = ({
  currentUser,
  incidents,
  communityRequests,
  notifications,
  onNavigateTab,
  onSelectIncident,
  onRefreshData,
}) => {
  const [volunteerAvailability, setVolunteerAvailability] = useState<VolunteerAvailability | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [updatingStageId, setUpdatingStageId] = useState<number | null>(null);
  const [acceptingIncidentId, setAcceptingIncidentId] = useState<number | null>(null);
  const [acceptingCommunityId, setAcceptingCommunityId] = useState<number | null>(null);

  useEffect(() => {
    apiService.getVolunteerAvailability().then((data) => {
      if (data) setVolunteerAvailability(data);
    });
  }, [currentUser]);

  const handleUpdateAvailability = async (status: 'AVAILABLE' | 'BUSY' | 'UNAVAILABLE') => {
    setActionError(null);
    setActionMessage(null);
    const res = await apiService.updateVolunteerAvailability(status);
    if (res.success && res.data) {
      setVolunteerAvailability(res.data);
      setActionMessage(`Volunteer response status updated to ${status === 'UNAVAILABLE' ? 'OFF DUTY' : status}.`);
      if (onRefreshData) onRefreshData();
    } else {
      setActionError(res.error || 'Failed to update volunteer availability.');
    }
  };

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

  const handleAcceptIncident = async (incidentId: number) => {
    setAcceptingIncidentId(incidentId);
    setActionError(null);
    setActionMessage(null);
    const res = await apiService.acknowledgeIncident(incidentId);
    setAcceptingIncidentId(null);
    if (res.success) {
      setActionMessage(`Accepted Incident #${incidentId}. You are now the assigned responder.`);
      if (onRefreshData) onRefreshData();
    } else {
      setActionError(res.error || 'Failed to accept incident assignment.');
    }
  };

  const handleAcceptCommunityHelp = async (requestId: number) => {
    setAcceptingCommunityId(requestId);
    setActionError(null);
    setActionMessage(null);
    const res = await apiService.acceptCommunityRequest(requestId);
    setAcceptingCommunityId(null);
    if (res.success) {
      setActionMessage('Community assistance request accepted! Marked as en route.');
      if (onRefreshData) onRefreshData();
    } else {
      setActionError(res.error || 'Failed to accept community assistance request.');
    }
  };

  // 1. Volunteer's active assignments
  const myVolunteerAssignments = incidents.filter(
    (i) =>
      (i.status === 'ACTIVE_RESPONSE' || i.status === 'OPEN') &&
      !i.resolved_at &&
      (i.assigned_responder === currentUser.id ||
        i.assigned_responder_id === currentUser.id ||
        (i.responder_name &&
          (i.responder_name.toLowerCase() === currentUser.username.toLowerCase() ||
            i.responder_name.toLowerCase() === `${currentUser.first_name} ${currentUser.last_name}`.trim().toLowerCase())))
  );

  // 2. Open community SOS incidents awaiting volunteers
  const openIncidents = incidents.filter(
    (i) => (i.status === 'OPEN' || i.status === 'ESCALATED') && !i.assigned_responder_id && !i.responder_name
  );

  // 3. Community Assistance Requests
  const openCommunityRequests = communityRequests.filter(
    (r) => r.status === 'OPEN' || (r.status === 'ACCEPTED' && r.assigned_volunteer_id === currentUser.id)
  );

  // 4. Completed assistance history
  const completedIncidents = incidents.filter(
    (i) =>
      (i.status === 'RESOLVED' || i.current_assistance_status === 'COMPLETED') &&
      (i.assigned_responder === currentUser.id ||
        i.assigned_responder_id === currentUser.id ||
        (i.responder_name &&
          (i.responder_name.toLowerCase() === currentUser.username.toLowerCase() ||
            i.responder_name.toLowerCase() === `${currentUser.first_name} ${currentUser.last_name}`.trim().toLowerCase())))
  );

  const completedCommunityRequests = communityRequests.filter(
    (r) =>
      r.status === 'COMPLETED' &&
      (r.assigned_volunteer_id === currentUser.id ||
        (r.volunteer_name &&
          (r.volunteer_name.toLowerCase() === currentUser.username.toLowerCase() ||
            r.volunteer_name.toLowerCase() === `${currentUser.first_name} ${currentUser.last_name}`.trim().toLowerCase())))
  );

  const totalAssistedCount =
    volunteerAvailability?.total_incidents_assisted ??
    (completedIncidents.length + completedCommunityRequests.length);

  return (
    <div className="space-y-6 w-full text-xs">
      {/* Action / Success / Error Banners */}
      {actionMessage && (
        <div className="p-4 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-300 rounded-2xl flex items-center justify-between shadow-sm">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="font-semibold text-xs">{actionMessage}</span>
          </div>
          <button onClick={() => setActionMessage(null)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 font-bold">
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

      {/* 1. Volunteer Availability Header */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-950/60 px-2.5 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800">
              Community Volunteer Network
            </span>
            <span className="text-[10px] font-bold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/50 px-2 py-0.5 rounded-full border border-blue-200 dark:border-blue-800">
              {totalAssistedCount} Total Missions Assisted
            </span>
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 mt-1.5">
            {currentUser.first_name} {currentUser.last_name}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {currentUser.volunteer_profile?.skills_description || 'First-Aid Certified & Community Aid Responder'} &bull; {currentUser.society_name || 'Palm Meadows Estates'}
          </p>
        </div>

        {/* Availability Status Toggles */}
        <div className="bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 p-2.5 rounded-2xl flex flex-col gap-1.5 self-start sm:self-center">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-slate-800 dark:text-slate-200">Response Readiness:</span>
            {volunteerAvailability?.availability_updated_at && (
              <span className="text-[9px] font-mono text-slate-400 dark:text-slate-500">
                Updated {new Date(volunteerAvailability.availability_updated_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleUpdateAvailability('AVAILABLE')}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
                volunteerAvailability?.availability_status === 'AVAILABLE'
                  ? 'bg-emerald-600 text-white shadow-xs ring-2 ring-emerald-300 dark:ring-emerald-600 font-bold'
                  : 'bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
              }`}
            >
              AVAILABLE
            </button>
            <button
              type="button"
              onClick={() => handleUpdateAvailability('BUSY')}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
                volunteerAvailability?.availability_status === 'BUSY'
                  ? 'bg-amber-600 text-white shadow-xs ring-2 ring-amber-300 dark:ring-amber-600 font-bold'
                  : 'bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
              }`}
            >
              BUSY
            </button>
            <button
              type="button"
              onClick={() => handleUpdateAvailability('UNAVAILABLE')}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
                volunteerAvailability?.availability_status === 'UNAVAILABLE'
                  ? 'bg-slate-800 dark:bg-slate-700 text-white shadow-xs ring-2 ring-slate-400 font-bold'
                  : 'bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
              }`}
            >
              OFF DUTY
            </button>
          </div>
        </div>
      </div>

      {/* 2. Assigned Emergency Tasks & 5-Stage Response Progress */}
      {myVolunteerAssignments.length > 0 && (
        <div className="bg-gradient-to-r from-blue-900 to-indigo-950 text-white rounded-2xl p-6 shadow-md space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <Activity className="w-5 h-5 text-emerald-400 animate-pulse" />
              <h3 className="font-bold text-sm uppercase tracking-wider text-emerald-400">
                Your Active Emergency Assignments ({myVolunteerAssignments.length})
              </h3>
            </div>
            <span className="text-[11px] font-mono bg-blue-800/80 px-2.5 py-0.5 rounded-full border border-blue-700">
              Assigned Responder On Mission
            </span>
          </div>

          <div className="space-y-3">
            {myVolunteerAssignments.map((inc) => {
              const stage = (inc.current_assistance_status || 'ACCEPTED') as AssistanceStatus;
              return (
                <div
                  key={inc.id}
                  className="p-4 bg-slate-800/90 rounded-xl border border-blue-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-sm text-white">Incident #{inc.id}</span>
                      <span className="text-xs bg-red-500/20 text-red-300 px-2 py-0.5 rounded-full font-bold border border-red-500/30">
                        {inc.category_display || inc.category}
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                        Stage: {stage.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300">
                      Resident: <strong>{inc.resident_name}</strong> &bull; Unit: <strong>{inc.flat_display}</strong> &bull; Phone: {inc.resident_phone}
                    </p>
                    <p className="text-[11px] text-slate-400 italic">
                      &ldquo;{inc.message || 'Assistance requested'}&rdquo;
                    </p>
                  </div>

                  {/* Sequential 5-Stage Action Buttons */}
                  <div className="flex items-center gap-2 flex-wrap shrink-0">
                    {stage === 'ACCEPTED' && (
                      <button
                        type="button"
                        onClick={() => handleProgressAssistance(inc.id, 'ON_THE_WAY', 'Departing to resident unit')}
                        disabled={updatingStageId === inc.id}
                        className="px-3.5 py-2 bg-amber-500 hover:bg-amber-600 text-slate-900 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
                      >
                        <Navigation className="w-3.5 h-3.5" />
                        <span>Mark On The Way</span>
                      </button>
                    )}

                    {stage === 'ON_THE_WAY' && (
                      <button
                        type="button"
                        onClick={() => handleProgressAssistance(inc.id, 'ARRIVED', 'Arrived at resident scene')}
                        disabled={updatingStageId === inc.id}
                        className="px-3.5 py-2 bg-purple-500 hover:bg-purple-600 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
                      >
                        <MapPin className="w-3.5 h-3.5" />
                        <span>Mark On Scene</span>
                      </button>
                    )}

                    {stage === 'ARRIVED' && (
                      <button
                        type="button"
                        onClick={() => handleProgressAssistance(inc.id, 'ASSISTANCE_IN_PROGRESS', 'Aid in progress')}
                        disabled={updatingStageId === inc.id}
                        className="px-3.5 py-2 bg-indigo-500 hover:bg-indigo-600 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
                      >
                        <Activity className="w-3.5 h-3.5" />
                        <span>Start Aid: In Progress</span>
                      </button>
                    )}

                    {stage === 'ASSISTANCE_IN_PROGRESS' && (
                      <button
                        type="button"
                        onClick={() => handleProgressAssistance(inc.id, 'COMPLETED', 'Assistance successfully completed')}
                        disabled={updatingStageId === inc.id}
                        className="px-3.5 py-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm animate-pulse cursor-pointer"
                      >
                        <CheckSquare className="w-3.5 h-3.5" />
                        <span>Complete Aid &amp; Close</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onSelectIncident(inc)}
                      className="px-3 py-2 bg-slate-700 hover:bg-slate-600 text-white text-xs font-semibold rounded-xl flex items-center gap-1 cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>Details &amp; Chat</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. Open Community SOS Incidents Queue */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-red-600 dark:text-red-400" />
            <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm uppercase tracking-wider">
              Open Community SOS Incidents ({openIncidents.length})
            </h3>
          </div>
          <span className="text-[11px] text-slate-400 dark:text-slate-500">Live emergency dispatch queue</span>
        </div>

        {openIncidents.length === 0 ? (
          <div className="p-6 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 text-xs text-center">
            All community emergency incidents are covered. No active resident SOS alerts awaiting response.
          </div>
        ) : (
          <div className="space-y-3">
            {openIncidents.map((inc) => (
              <div
                key={inc.id}
                className="p-4 rounded-xl bg-red-50/70 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs"
              >
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                      Incident #{inc.id} &bull; {inc.category_display || inc.category}
                    </span>
                    <span className="text-[10px] font-bold bg-red-600 text-white px-2 py-0.5 rounded uppercase">
                      {inc.status_display}
                    </span>
                    <span className="text-[10px] font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 px-2 py-0.5 rounded">
                      {inc.stage_display || inc.escalation_stage}
                    </span>
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-300">
                    Resident: <strong className="text-slate-900 dark:text-slate-100">{inc.resident_name}</strong> &bull; Unit: <strong>{inc.flat_display}</strong> &bull; Phone: {inc.resident_phone}
                  </p>
                  {inc.message && (
                    <p className="text-xs text-slate-600 dark:text-slate-400 italic mt-0.5">&ldquo;{inc.message}&rdquo;</p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleAcceptIncident(inc.id)}
                    disabled={acceptingIncidentId === inc.id}
                    className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-sm transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {acceptingIncidentId === inc.id ? 'Accepting...' : 'Accept & Respond'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectIncident(inc)}
                    className="px-3 py-2 bg-slate-800 hover:bg-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 text-white font-semibold text-xs rounded-xl transition-colors cursor-pointer"
                  >
                    View Details
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 4. Neighbor Community Assistance Requests */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <HeartHandshake className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm uppercase tracking-wider">
              Neighbor Community Assistance Requests ({openCommunityRequests.length})
            </h3>
          </div>
          <button
            onClick={() => onNavigateTab('community-requests')}
            className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer"
          >
            <span>View All Requests</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>

        {openCommunityRequests.length === 0 ? (
          <div className="p-6 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500 text-xs text-center">
            No pending neighbor community requests right now.
          </div>
        ) : (
          <div className="space-y-2.5">
            {openCommunityRequests.map((req) => (
              <div
                key={req.id}
                className="p-4 rounded-xl border border-blue-100 dark:border-blue-900/60 bg-blue-50/40 dark:bg-blue-950/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900 dark:text-slate-100 text-sm">{req.category_display}</span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                        req.status === 'ACCEPTED'
                          ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                          : 'bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300'
                      }`}
                    >
                      {req.status_display}
                    </span>
                  </div>
                  <p className="text-slate-700 dark:text-slate-300 mt-1">{req.description || 'Assistance requested.'}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Resident: <strong className="text-slate-800 dark:text-slate-200">{req.resident_name}</strong> ({req.flat_display}) &bull; Phone: {req.resident_phone}
                  </p>
                </div>

                <div className="shrink-0">
                  {req.status === 'OPEN' ? (
                    <button
                      type="button"
                      onClick={() => handleAcceptCommunityHelp(req.id)}
                      disabled={acceptingCommunityId === req.id}
                      className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-sm transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {acceptingCommunityId === req.id ? 'Accepting...' : 'Accept & En Route'}
                    </button>
                  ) : (
                    <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-3 py-1.5 rounded-xl">
                      Accepted: {req.volunteer_name || 'Assigned to you'}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 5. Completed Assistance History */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-slate-700 dark:text-slate-300" />
            <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm uppercase tracking-wider">
              Completed Assistance History ({completedIncidents.length + completedCommunityRequests.length})
            </h3>
          </div>
          <span className="text-[11px] text-slate-400 dark:text-slate-500">Mission records on immutable ledger</span>
        </div>

        {completedIncidents.length === 0 && completedCommunityRequests.length === 0 ? (
          <div className="p-6 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-dashed border-slate-200 dark:border-slate-700 text-slate-400 dark:text-slate-500 text-xs text-center">
            No completed assistance missions recorded yet. Completed emergency responses and neighbor aid will appear here.
          </div>
        ) : (
          <div className="space-y-2.5">
            {/* Completed Emergency Responses */}
            {completedIncidents.map((inc) => (
              <div
                key={`inc-${inc.id}`}
                className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900 dark:text-slate-100">
                      Emergency #{inc.id} &bull; {inc.category_display || inc.category}
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full uppercase bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                      Completed Aid
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Resident: {inc.resident_name} ({inc.flat_display}) &bull; Closed: {inc.resolved_at ? new Date(inc.resolved_at).toLocaleString() : 'Completed'}
                  </p>
                  {inc.closure_notes && (
                    <p className="text-slate-600 dark:text-slate-400 italic text-[11px] mt-0.5">
                      &ldquo;{inc.closure_notes}&rdquo;
                    </p>
                  )}
                </div>

                <div className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400 font-semibold shrink-0">
                  Resolved Safely
                </div>
              </div>
            ))}

            {/* Completed Community Aid */}
            {completedCommunityRequests.map((req) => (
              <div
                key={`req-${req.id}`}
                className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900 dark:text-slate-100">
                      Community Aid #{req.id} &bull; {req.category_display}
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full uppercase bg-blue-100 dark:bg-blue-950/70 text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                      Resolved
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Resident: {req.resident_name} ({req.flat_display}) &bull; Completed: {req.completed_at ? new Date(req.completed_at).toLocaleString() : 'Done'}
                  </p>
                </div>

                <div className="text-[11px] font-mono text-blue-700 dark:text-blue-400 font-semibold shrink-0">
                  Aid Delivered
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
