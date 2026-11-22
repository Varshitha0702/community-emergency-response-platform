import React, { useState, useEffect } from 'react';
import {
  HeartHandshake,
  Shield,
  CheckCircle2,
  Phone,
  Radio,
  Building,
  UserCheck,
  Activity,
  Heart,
  Clock,
  MapPin,
  AlertTriangle,
  AlertCircle,
  RefreshCw,
  Navigation,
  CheckSquare,
} from 'lucide-react';
import { User, Incident, VolunteerAvailability, AssistanceStatus } from '../types/api';
import { apiService } from '../services/api';

interface RespondersViewProps {
  currentUser: User;
  onIncidentAccepted?: () => void;
  incidents?: Incident[];
  onRefreshData?: () => void;
}

export const RespondersView: React.FC<RespondersViewProps> = ({ currentUser, onIncidentAccepted, incidents, onRefreshData }) => {
  const [volunteerAvailability, setVolunteerAvailability] = useState<VolunteerAvailability | null>(null);
  const [isOnDuty, setIsOnDuty] = useState(true);
  const [availableIncidents, setAvailableIncidents] = useState<Incident[]>([]);
  const [loadingIncidents, setLoadingIncidents] = useState(false);
  const [acceptingId, setAcceptingId] = useState<number | null>(null);
  const [updatingStageId, setUpdatingStageId] = useState<number | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const isResponder = Boolean(
    currentUser &&
    currentUser.primary_role &&
    currentUser.primary_role !== 'RESIDENT' &&
    ['VOLUNTEER', 'SECURITY_STAFF', 'GUARDIAN', 'SOCIETY_ADMIN', 'PLATFORM_ADMIN'].includes(currentUser.primary_role)
  );

  const isVolunteer = currentUser?.primary_role === 'VOLUNTEER';

  // Synchronize available incidents reactively from authoritative incidents prop (synced via SSE / App.tsx refresh)
  useEffect(() => {
    if (incidents) {
      const open = incidents.filter(
        (i) => (i.status === 'OPEN' || i.status === 'ESCALATED') && !i.resolved_at
      );
      setAvailableIncidents(open);
    } else if (isResponder) {
      loadAvailableIncidents();
    }
  }, [incidents, isResponder]);

  // Load volunteer availability on mount/role change without aggressive polling
  useEffect(() => {
    if (isVolunteer) {
      loadVolunteerAvailability();
    }
  }, [currentUser, isVolunteer]);

  const loadVolunteerAvailability = async () => {
    if (apiService.isThrottled()) return;
    const data = await apiService.getVolunteerAvailability();
    if (data) {
      setVolunteerAvailability(data);
    }
  };

  const loadAvailableIncidents = async () => {
    if (loadingIncidents || apiService.isThrottled()) return;
    setLoadingIncidents(true);
    try {
      const fetched = await apiService.getAvailableIncidents();
      setAvailableIncidents(fetched);
    } finally {
      setLoadingIncidents(false);
    }
  };

  const handleUpdateAvailability = async (status: 'AVAILABLE' | 'BUSY' | 'UNAVAILABLE') => {
    const res = await apiService.updateVolunteerAvailability(status);
    if (res.success && res.data) {
      setVolunteerAvailability(res.data);
      setFeedbackMessage({ type: 'success', text: `Availability status updated to ${status}` });
    } else {
      setFeedbackMessage({ type: 'error', text: res.error || 'Failed to update availability.' });
    }
  };

  const handleAcceptIncident = async (incidentId: number) => {
    setAcceptingId(incidentId);
    setFeedbackMessage(null);
    const res = await apiService.acceptIncident(incidentId);
    setAcceptingId(null);
    if (res.success) {
      setFeedbackMessage({ type: 'success', text: `Successfully accepted Incident #${incidentId}. You are now the assigned responder.` });
      await loadAvailableIncidents();
      if (onIncidentAccepted) {
        onIncidentAccepted();
      }
    } else {
      setFeedbackMessage({ type: 'error', text: res.error || 'This incident was already accepted by another responder.' });
      await loadAvailableIncidents();
    }
  };

  const handleProgressAssistance = async (incidentId: number, nextStatus: AssistanceStatus, notes: string) => {
    setUpdatingStageId(incidentId);
    setFeedbackMessage(null);
    const res = await apiService.updateAssistanceProgress(incidentId, nextStatus, notes);
    setUpdatingStageId(null);
    if (res.success) {
      setFeedbackMessage({ type: 'success', text: `Assistance stage updated to ${nextStatus.replace(/_/g, ' ')}.` });
      if (onRefreshData) onRefreshData();
    } else {
      setFeedbackMessage({ type: 'error', text: res.error || 'Failed to update assistance progress.' });
    }
  };

  // Sample verified community network for Palm Meadows
  const securityPersonnel = [
    {
      id: 1,
      name: 'Vikram Singh',
      role: 'Head Security Guard',
      employeeId: 'SEC-BLR-042',
      gate: 'Gate 1 (Main Entrance)',
      shift: 'Day Shift (06:00 - 18:00)',
      radio: 'Channel 4',
      phone: '+91 98220 33445',
      isOnDuty: true,
    },
    {
      id: 2,
      name: 'Santosh Kumar',
      role: 'Security Patrol Guard',
      employeeId: 'SEC-BLR-045',
      gate: 'Tower 1 & 2 Perimeter',
      shift: 'Day Shift (06:00 - 18:00)',
      radio: 'Channel 4',
      phone: '+91 98220 33448',
      isOnDuty: true,
    },
    {
      id: 3,
      name: 'Mohan Lal',
      role: 'Night Shift Guard',
      employeeId: 'SEC-BLR-050',
      gate: 'Gate 2 (Back Gate)',
      shift: 'Night Shift (18:00 - 06:00)',
      radio: 'Channel 4',
      phone: '+91 98220 33452',
      isOnDuty: false,
    },
  ];

  const certifiedVolunteers = [
    {
      id: 101,
      name: 'Dr. Arvind Swaminathan',
      qualifications: 'Cardiologist & Emergency BLS Certified',
      flat: 'Tower 1 - Flat 101 (Ground Floor)',
      phone: '+91 98450 11223',
      cprCertified: true,
      firstAid: true,
      isAvailable: true,
      incidentsAssisted: 7,
    },
    {
      id: 102,
      name: 'Priya Narang',
      qualifications: 'Certified Red Cross First Aid Instructor',
      flat: 'Tower 2 - Flat 304',
      phone: '+91 98450 44556',
      cprCertified: true,
      firstAid: true,
      isAvailable: true,
      incidentsAssisted: 3,
    },
    {
      id: 103,
      name: 'Col. Ranjit Varma (Retd.)',
      qualifications: 'Disaster Management & Trauma Responder',
      flat: 'Tower 3 - Flat 201',
      phone: '+91 98450 77889',
      cprCertified: true,
      firstAid: true,
      isAvailable: false,
      incidentsAssisted: 11,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">Community Responders &amp; Security Desk</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Verified network of on-site security guards and neighbor first responders for{' '}
            <strong className="text-slate-700 dark:text-slate-300">{currentUser.society_name || 'Palm Meadows Estates'}</strong>.
          </p>
        </div>

        {/* Volunteer Availability Status Selector (Milestone 3) */}
        {isVolunteer && (
          <div className="bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 p-3 rounded-2xl flex flex-col gap-2 self-start">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200">Volunteer Availability:</span>
              {volunteerAvailability?.availability_updated_at && (
                <span className="text-[10px] font-mono text-slate-400 dark:text-slate-500">
                  Updated: {new Date(volunteerAvailability.availability_updated_at).toLocaleTimeString()}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleUpdateAvailability('AVAILABLE')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  volunteerAvailability?.availability_status === 'AVAILABLE'
                    ? 'bg-emerald-600 text-white shadow-sm ring-2 ring-emerald-300 dark:ring-emerald-800'
                    : 'bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                }`}
              >
                AVAILABLE
              </button>
              <button
                type="button"
                onClick={() => handleUpdateAvailability('BUSY')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  volunteerAvailability?.availability_status === 'BUSY'
                    ? 'bg-amber-600 text-white shadow-sm ring-2 ring-amber-300 dark:ring-amber-800'
                    : 'bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                }`}
              >
                BUSY
              </button>
              <button
                type="button"
                onClick={() => handleUpdateAvailability('UNAVAILABLE')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  volunteerAvailability?.availability_status === 'UNAVAILABLE'
                    ? 'bg-slate-800 dark:bg-slate-700 text-white shadow-sm ring-2 ring-slate-400 dark:ring-slate-600'
                    : 'bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                }`}
              >
                UNAVAILABLE
              </button>
            </div>
          </div>
        )}

        {/* Security Staff Duty Toggle */}
        {currentUser.primary_role === 'SECURITY_STAFF' && (
          <div className="bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 p-2.5 rounded-xl flex items-center gap-3 self-start">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Security Guard Duty:</span>
            <button
              onClick={() => setIsOnDuty(!isOnDuty)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                isOnDuty ? 'bg-emerald-600 text-white shadow-sm' : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              {isOnDuty ? 'ON DUTY' : 'OFF DUTY'}
            </button>
          </div>
        )}
      </div>

      {/* Feedback Alert */}
      {feedbackMessage && (
        <div
          className={`p-4 rounded-xl border text-xs font-semibold flex items-center justify-between ${
            feedbackMessage.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
              : 'bg-red-50 dark:bg-red-950/60 border-red-200 dark:border-red-900/60 text-red-800 dark:text-red-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedbackMessage.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
            )}
            <span>{feedbackMessage.text}</span>
          </div>
          <button
            onClick={() => setFeedbackMessage(null)}
            className="text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 text-sm font-bold cursor-pointer"
          >
            &times;
          </button>
        </div>
      )}

      {/* Your Active Emergency Assignments (Milestone 3) */}
      {isResponder && (() => {
        const myActive = (incidents || []).filter(
          (i) =>
            (i.status === 'ACTIVE_RESPONSE' || i.status === 'OPEN') &&
            !i.resolved_at &&
            currentUser &&
            (i.assigned_responder === currentUser.id ||
              i.assigned_responder_id === currentUser.id ||
              (i.responder_name &&
                (i.responder_name.toLowerCase() === currentUser.username.toLowerCase() ||
                  i.responder_name.toLowerCase() ===
                    `${currentUser.first_name} ${currentUser.last_name}`.trim().toLowerCase())))
        );
        if (myActive.length === 0) return null;

        return (
          <div className="bg-gradient-to-r from-blue-900 to-indigo-900 text-white rounded-2xl p-6 shadow-md space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <Activity className="w-5 h-5 text-emerald-400 animate-pulse" />
                <h3 className="font-bold text-sm uppercase tracking-wider text-emerald-400">
                  Your Active Emergency Assignments ({myActive.length})
                </h3>
              </div>
              <span className="text-[11px] font-mono bg-blue-800/80 px-2.5 py-0.5 rounded-full border border-blue-700">
                Exclusive Single-Responder Assignment
              </span>
            </div>

            <div className="space-y-3">
              {myActive.map((inc) => {
                const stage = inc.current_assistance_status || 'ACCEPTED';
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
                          Current Stage: {stage.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300">
                        Resident: <strong>{inc.resident_name}</strong> &bull; Unit: <strong>{inc.flat_display}</strong>
                      </p>
                      <p className="text-[11px] text-slate-400 italic">
                        {inc.message || 'Emergency assistance in progress'}
                      </p>
                    </div>

                    {/* Sequential Progress Action Buttons */}
                    <div className="flex items-center gap-2 flex-wrap shrink-0">
                      {stage === 'ACCEPTED' && (
                        <button
                          type="button"
                          onClick={() => handleProgressAssistance(inc.id, 'ON_THE_WAY', 'Departing to resident unit')}
                          disabled={updatingStageId === inc.id}
                          className="px-3.5 py-2 bg-amber-500 hover:bg-amber-600 text-slate-900 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm"
                        >
                          <Navigation className="w-3.5 h-3.5" />
                          <span>Departing: Mark On The Way</span>
                        </button>
                      )}

                      {stage === 'ON_THE_WAY' && (
                        <button
                          type="button"
                          onClick={() => handleProgressAssistance(inc.id, 'ARRIVED', 'Arrived at resident scene')}
                          disabled={updatingStageId === inc.id}
                          className="px-3.5 py-2 bg-purple-500 hover:bg-purple-600 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm"
                        >
                          <MapPin className="w-3.5 h-3.5" />
                          <span>Arrived: Mark On Scene</span>
                        </button>
                      )}

                      {stage === 'ARRIVED' && (
                        <button
                          type="button"
                          onClick={() => handleProgressAssistance(inc.id, 'ASSISTANCE_IN_PROGRESS', 'Active assistance aid in progress')}
                          disabled={updatingStageId === inc.id}
                          className="px-3.5 py-2 bg-indigo-500 hover:bg-indigo-600 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm"
                        >
                          <Activity className="w-3.5 h-3.5" />
                          <span>Start Aid: Assistance In Progress</span>
                        </button>
                      )}

                      {stage === 'ASSISTANCE_IN_PROGRESS' && (
                        <button
                          type="button"
                          onClick={() => handleProgressAssistance(inc.id, 'COMPLETED', 'Assistance successfully completed')}
                          disabled={updatingStageId === inc.id}
                          className="px-3.5 py-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm animate-pulse"
                        >
                          <CheckSquare className="w-3.5 h-3.5" />
                          <span>Complete Aid &amp; Close Incident</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* Open Community SOS Incidents Section - Awaiting Responder Acceptance */}
      {isResponder && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400" />
              <h3 className="font-bold text-slate-900 dark:text-white text-sm uppercase tracking-wider">
                Open Community Emergency Incidents Awaiting Responders
              </h3>
            </div>
            <button
              onClick={() => {
                if (onRefreshData) onRefreshData();
                else loadAvailableIncidents();
              }}
              disabled={loadingIncidents}
              className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingIncidents ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>

          {availableIncidents.length === 0 ? (
            <div className="p-6 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50 dark:bg-slate-800/50">
              <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
              <p className="text-xs font-bold text-slate-700 dark:text-slate-300">All Community Incidents Covered</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                No active SOS alerts currently awaiting responder acceptance in your society.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {availableIncidents.map((inc) => (
                <div
                  key={inc.id}
                  className="p-4 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/30 dark:bg-red-950/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <span className="font-bold text-slate-900 dark:text-white text-sm">#{inc.id} &bull; {inc.category_display}</span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-600 text-white uppercase">
                        {inc.status_display}
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                        {inc.stage_display || inc.escalation_stage}
                      </span>
                    </div>
                    <p className="text-xs text-slate-800 dark:text-slate-200 font-medium mb-1">{inc.message}</p>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 dark:text-slate-400 font-mono">
                      <span>Resident: <strong className="text-slate-800 dark:text-slate-200">{inc.resident_name}</strong></span>
                      <span>Flat: <strong className="text-slate-800 dark:text-slate-200">{inc.flat_display}</strong></span>
                      <span>Phone: {inc.resident_phone}</span>
                      {inc.latitude && <span>GPS: {inc.latitude}, {inc.longitude}</span>}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleAcceptIncident(inc.id)}
                    disabled={acceptingId === inc.id}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm shrink-0 cursor-pointer"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>{acceptingId === inc.id ? 'Accepting...' : 'Accept & Respond'}</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Grid: On-duty Security Guards & Certified Volunteers */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Security Personnel Section */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Shield className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              <h3 className="font-bold text-slate-900 dark:text-white text-sm uppercase tracking-wider">
                Society Security Personnel (24/7)
              </h3>
            </div>
            <span className="text-xs font-mono font-bold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 px-2.5 py-0.5 rounded-full border border-blue-200 dark:border-blue-900/50">
              Radio Channel 4
            </span>
          </div>

          <div className="space-y-3">
            {securityPersonnel.map((guard) => (
              <div
                key={guard.id}
                className={`p-4 rounded-xl border text-xs space-y-2 ${
                  guard.isOnDuty ? 'border-slate-200 dark:border-slate-700/80 bg-slate-50/60 dark:bg-slate-800/60' : 'border-slate-200 dark:border-slate-800 bg-slate-50/20 dark:bg-slate-900/40 opacity-60'
                }`}
              >
                <div className="flex items-start justify-between">
                  <div>
                    <h4 className="font-bold text-slate-900 dark:text-white text-sm">{guard.name}</h4>
                    <p className="text-slate-500 dark:text-slate-400 font-medium">
                      {guard.role} &bull; {guard.employeeId}
                    </p>
                  </div>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                      guard.isOnDuty
                        ? 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                        : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {guard.isOnDuty ? 'On Duty' : 'Off Duty'}
                  </span>
                </div>

                <div className="flex flex-wrap gap-x-4 gap-y-1 text-slate-600 dark:text-slate-400 font-mono text-[11px]">
                  <span>Post: {guard.gate}</span>
                  <span>Shift: {guard.shift}</span>
                  <span className="text-blue-700 dark:text-blue-400 font-bold">{guard.phone}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Certified Community Volunteers Section */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <HeartHandshake className="w-5 h-5 text-red-600 dark:text-red-400" />
              <h3 className="font-bold text-slate-900 dark:text-white text-sm uppercase tracking-wider">
                Verified Resident Volunteers
              </h3>
            </div>
            <span className="text-xs font-mono font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-900/50">
              Neighbor Care Network
            </span>
          </div>

          <div className="space-y-3">
            {certifiedVolunteers.map((vol) => (
              <div
                key={vol.id}
                className={`p-4 rounded-xl border text-xs space-y-2 ${
                  vol.isAvailable ? 'border-slate-200 dark:border-slate-700/80 bg-slate-50/60 dark:bg-slate-800/60' : 'border-slate-200 dark:border-slate-800 bg-slate-50/20 dark:bg-slate-900/40 opacity-60'
                }`}
              >
                <div className="flex items-start justify-between">
                  <div>
                    <h4 className="font-bold text-slate-900 dark:text-white text-sm flex items-center gap-1.5">
                      <span>{vol.name}</span>
                      <span title="Verified by Society">
                        <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      </span>
                    </h4>
                    <p className="text-slate-600 dark:text-slate-300 font-medium">{vol.qualifications}</p>
                  </div>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                      vol.isAvailable
                        ? 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                        : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {vol.isAvailable ? 'Available' : 'Away'}
                  </span>
                </div>

                <p className="text-slate-500 dark:text-slate-400 text-[11px] font-mono">
                  Unit: <strong className="text-slate-700 dark:text-slate-200">{vol.flat}</strong> &bull; Assisted: {vol.incidentsAssisted} emergencies
                </p>

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px]">
                  <span className="text-blue-700 dark:text-blue-400 font-mono font-bold">{vol.phone}</span>
                  <div className="flex gap-1.5">
                    {vol.firstAid && (
                      <span className="bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900/60 px-1.5 py-0.5 rounded font-bold text-[10px]">
                        First Aid
                      </span>
                    )}
                    {vol.cprCertified && (
                      <span className="bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-900/60 px-1.5 py-0.5 rounded font-bold text-[10px]">
                        CPR
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
