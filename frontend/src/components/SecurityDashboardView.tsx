import React, { useState, useMemo, useEffect } from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
  Flame,
  Clock,
  CheckCircle2,
  Radio,
  Search,
  Eye,
  X,
  Phone,
  MapPin,
  Bell,
  RefreshCw,
  Loader2,
  ChevronRight,
  Activity,
  AlertCircle,
  Truck,
  Car,
  FileText,
  Shield,
  Send,
  UserCheck,
  MessageSquare,
  CheckCheck,
} from 'lucide-react';
import { User, Incident, NotificationItem, AssistanceStatus } from '../types/api';
import { apiService } from '../services/api';
import { EmergencyChatModule } from './EmergencyChatModule';

interface SecurityDashboardViewProps {
  currentUser: User;
  incidents: Incident[];
  notifications: NotificationItem[];
  onRefreshData: () => void;
  onSelectIncident?: (incident: Incident) => void;
  initialTab?: 'alerts' | 'patrol' | 'escalation' | 'chat' | 'notifications';
}

export type SOCTab = 'alerts' | 'patrol' | 'escalation' | 'chat' | 'notifications';

export const SecurityDashboardView: React.FC<SecurityDashboardViewProps> = ({
  currentUser,
  incidents,
  notifications,
  onRefreshData,
  onSelectIncident,
  initialTab = 'alerts',
}) => {
  const [activeTab, setActiveTab] = useState<SOCTab>(initialTab);
  const [alertFilter, setAlertFilter] = useState<'ALL' | 'NEW' | 'ACTIVE' | 'RESOLVED'>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  // Operational Action State
  const [selectedIncidentForDetail, setSelectedIncidentForDetail] = useState<Incident | null>(null);
  const [resolvingIncident, setResolvingIncident] = useState<Incident | null>(null);
  const [closureNotes, setClosureNotes] = useState<string>('Incident verified and safely resolved by on-duty security staff.');
  const [updatingStatusIncident, setUpdatingStatusIncident] = useState<Incident | null>(null);
  const [selectedNextStatus, setSelectedNextStatus] = useState<AssistanceStatus>('ON_THE_WAY');
  const [statusNotes, setStatusNotes] = useState<string>('');
  const [actionLoading, setActionLoading] = useState<boolean>(false);
  const [actionFeedback, setActionFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Dedicated Chat Tab State
  const [selectedChatIncident, setSelectedChatIncident] = useState<Incident | null>(null);

  // Gate simulation state
  const [gate1BarrierOpen, setGate1BarrierOpen] = useState<boolean>(false);
  const [gate2CorridorOpen, setGate2CorridorOpen] = useState<boolean>(false);

  // Notifications filter state
  const [notificationFilter, setNotificationFilter] = useState<'ALL' | 'UNREAD'>('ALL');

  // Security Staff Profile Details
  const staffProfile = currentUser.staff_profile;
  const staffSocietyId = staffProfile?.society;
  const societyName = staffProfile?.society_name || currentUser.society_name || 'Society';

  // Scoped Incidents to Security Officer's Society
  const societyIncidents = useMemo(() => {
    if (!staffSocietyId) return incidents;
    return incidents.filter((i) => !i.society || i.society === staffSocietyId);
  }, [incidents, staffSocietyId]);

  // Scoped Notifications for Security Staff
  const securityNotifications = useMemo(() => {
    return notifications;
  }, [notifications]);

  // Sync selected chat incident when society incidents update
  useEffect(() => {
    if (selectedChatIncident) {
      const updated = societyIncidents.find((i) => i.id === selectedChatIncident.id);
      if (updated) setSelectedChatIncident(updated);
    } else {
      const active = societyIncidents.find((i) => i.status === 'OPEN' || i.status === 'ACTIVE_RESPONSE' || i.status === 'ESCALATED');
      if (active) setSelectedChatIncident(active);
      else if (societyIncidents.length > 0) setSelectedChatIncident(societyIncidents[0]);
    }
  }, [societyIncidents]);

  // Real API-Derived Metrics
  const newOrReportedCount = societyIncidents.filter((i) => i.status === 'OPEN' || i.status === 'ESCALATED').length;
  const activeIncidentsCount = societyIncidents.filter((i) => i.status === 'ACTIVE_RESPONSE').length;
  const liveCount = newOrReportedCount + activeIncidentsCount;
  const unreadNotificationsCount = securityNotifications.filter((n) => !n.is_read).length;

  // Filtered Alert Center Incidents
  const filteredAlerts = useMemo(() => {
    return societyIncidents.filter((inc) => {
      if (alertFilter === 'NEW') {
        if (inc.status !== 'OPEN' && inc.status !== 'ESCALATED') return false;
      } else if (alertFilter === 'ACTIVE') {
        if (inc.status !== 'ACTIVE_RESPONSE') return false;
      } else if (alertFilter === 'RESOLVED') {
        if (inc.status !== 'RESOLVED') return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchId = String(inc.id).includes(q);
        const matchCat = (inc.category_display || inc.category || '').toLowerCase().includes(q);
        const matchRes = (inc.resident_name || '').toLowerCase().includes(q);
        const matchFlat = (inc.flat_display || '').toLowerCase().includes(q);
        const matchMsg = (inc.message || '').toLowerCase().includes(q);
        const matchResp = (inc.responder_name || '').toLowerCase().includes(q);
        if (!matchId && !matchCat && !matchRes && !matchFlat && !matchMsg && !matchResp) {
          return false;
        }
      }
      return true;
    });
  }, [societyIncidents, alertFilter, searchQuery]);

  // Filtered Notifications
  const filteredNotifications = useMemo(() => {
    if (notificationFilter === 'UNREAD') {
      return securityNotifications.filter((n) => !n.is_read);
    }
    return securityNotifications;
  }, [securityNotifications, notificationFilter]);

  // Quick Refresh Handler
  const handleRefresh = async () => {
    setIsRefreshing(true);
    setActionFeedback(null);
    try {
      await onRefreshData();
    } finally {
      setIsRefreshing(false);
    }
  };

  // Operational Action: Acknowledge & Accept Incident
  const handleAcknowledgeAlert = async (incident: Incident) => {
    setActionLoading(true);
    setActionFeedback(null);
    try {
      const res = await apiService.acknowledgeIncident(incident.id);
      if (res.success) {
        setActionFeedback({
          type: 'success',
          message: `Incident #${incident.id} successfully acknowledged. You are now the active on-scene responder.`,
        });
        await onRefreshData();
      } else {
        setActionFeedback({
          type: 'error',
          message: res.error || 'Failed to acknowledge incident alert.',
        });
      }
    } catch {
      setActionFeedback({
        type: 'error',
        message: 'Network error communicating with SOC server.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  // Operational Action: Update Assistance Stage
  const handleUpdateAssistance = async () => {
    if (!updatingStatusIncident) return;
    setActionLoading(true);
    setActionFeedback(null);
    try {
      const res = await apiService.updateAssistanceProgress(
        updatingStatusIncident.id,
        selectedNextStatus,
        statusNotes.trim() || undefined
      );
      if (res.success) {
        setActionFeedback({
          type: 'success',
          message: `Incident #${updatingStatusIncident.id} assistance progress updated to: ${selectedNextStatus.replace(/_/g, ' ')}.`,
        });
        setUpdatingStatusIncident(null);
        setStatusNotes('');
        await onRefreshData();
      } else {
        setActionFeedback({
          type: 'error',
          message: res.error || 'Failed to update assistance progress.',
        });
      }
    } catch {
      setActionFeedback({
        type: 'error',
        message: 'Network error updating assistance status.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  // Operational Action: Resolve & Close Incident
  const handleResolveIncident = async () => {
    if (!resolvingIncident) return;
    setActionLoading(true);
    setActionFeedback(null);
    try {
      const res = await apiService.resolveIncident(resolvingIncident.id, closureNotes.trim());
      if (res.success) {
        setActionFeedback({
          type: 'success',
          message: `Incident #${resolvingIncident.id} successfully resolved and safely closed.`,
        });
        setResolvingIncident(null);
        setClosureNotes('Incident verified and safely resolved by on-duty security staff.');
        await onRefreshData();
      } else {
        setActionFeedback({
          type: 'error',
          message: res.error || 'Failed to resolve incident.',
        });
      }
    } catch {
      setActionFeedback({
        type: 'error',
        message: 'Network error resolving incident.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  // Mark single notification read
  const handleMarkNotificationRead = async (id: number) => {
    await apiService.markNotificationRead(id);
    onRefreshData();
  };

  // Mark all notifications read
  const handleMarkAllNotificationsRead = async () => {
    const unread = securityNotifications.filter((n) => !n.is_read);
    if (unread.length === 0) return;
    setActionLoading(true);
    try {
      await Promise.all(unread.map((n) => apiService.markNotificationRead(n.id)));
      setActionFeedback({
        type: 'success',
        message: 'All notifications marked as read.',
      });
      await onRefreshData();
    } catch {
      setActionFeedback({
        type: 'error',
        message: 'Failed to mark all notifications as read.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  // Open Chat for specific incident
  const handleOpenIncidentChat = (incident: Incident) => {
    setSelectedChatIncident(incident);
    setSelectedIncidentForDetail(null);
    setActiveTab('chat');
  };

  return (
    <div className="space-y-6">
      {/* ============================================================== */}
      {/* 1. SOC HEADER & WORKSPACE NAVIGATION                           */}
      {/* ============================================================== */}
      <div className="bg-slate-900 text-white rounded-2xl p-6 shadow-xl border border-slate-800 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800 pb-5">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-bold uppercase tracking-wider bg-rose-500/20 text-rose-400 border border-rose-500/30 px-2.5 py-0.5 rounded-full flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse"></span>
                Security Operations Center (SOC) Workspace
              </span>
              <span className="text-[10px] font-semibold bg-blue-500/20 text-blue-300 border border-blue-500/30 px-2.5 py-0.5 rounded-full">
                {staffProfile?.staff_role?.replace(/_/g, ' ') || 'SECURITY GUARD'}
              </span>
              <span className="text-[10px] font-mono text-slate-400 bg-slate-800 px-2 py-0.5 rounded">
                Badge: {staffProfile?.employee_id || 'SEC-DUTY'}
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
              <ShieldCheck className="w-6 h-6 text-rose-500" />
              {societyName} Emergency Response Workspace
            </h1>
            <p className="text-xs text-slate-400">
              Officer On Duty: <strong className="text-white">{currentUser.first_name} {currentUser.last_name}</strong> &bull; Sector: Gate 1 Main Control Desk &bull; Radio: {staffProfile?.radio_channel || 'Channel 4'}
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Live Radio Channel Badge */}
            <span className="px-3 py-1.5 bg-emerald-500/20 border border-emerald-500/30 text-emerald-400 rounded-xl text-xs font-bold flex items-center gap-1.5">
              <Radio className="w-3.5 h-3.5 animate-pulse" />
              <span>Radio: {staffProfile?.radio_channel || 'Channel 4'}</span>
            </span>

            {/* Shift Badge */}
            <span className="px-3 py-1.5 bg-slate-800 border border-slate-700 text-slate-300 rounded-xl text-xs font-semibold flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-purple-400" />
              <span>{staffProfile?.shift_type || 'DAY'} Shift</span>
            </span>

            {/* Refresh Button */}
            <button
              type="button"
              onClick={handleRefresh}
              disabled={isRefreshing}
              className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition border border-slate-700 disabled:opacity-50"
              title="Refresh security incident telemetry"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-rose-500' : ''}`} />
              <span>{isRefreshing ? 'Syncing...' : 'Sync Feeds'}</span>
            </button>
          </div>
        </div>

        {/* SOC Workspace 5 Dedicated Section Tabs */}
        <div className="overflow-x-auto scrollbar-none">
          <div className="flex items-center gap-2 min-w-max">
            {/* 1. Emergency Alerts */}
            <button
              type="button"
              onClick={() => setActiveTab('alerts')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
                activeTab === 'alerts'
                  ? 'bg-rose-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/80'
              }`}
            >
              <AlertTriangle className="w-4 h-4" />
              <span>1. Emergency Alerts</span>
              {liveCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-500 text-white animate-pulse">
                  {liveCount} Live
                </span>
              )}
            </button>

            {/* 2. Gate & Ambulance Access */}
            <button
              type="button"
              onClick={() => setActiveTab('patrol')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
                activeTab === 'patrol'
                  ? 'bg-rose-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/80'
              }`}
            >
              <Truck className="w-4 h-4" />
              <span>2. Gate &amp; Ambulance Access</span>
            </button>

            {/* 3. Guardian Escalation */}
            <button
              type="button"
              onClick={() => setActiveTab('escalation')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
                activeTab === 'escalation'
                  ? 'bg-rose-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/80'
              }`}
            >
              <Shield className="w-4 h-4" />
              <span>3. Guardian Escalation</span>
            </button>

            {/* 4. Incident Communication */}
            <button
              type="button"
              onClick={() => setActiveTab('chat')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
                activeTab === 'chat'
                  ? 'bg-rose-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/80'
              }`}
            >
              <MessageSquare className="w-4 h-4" />
              <span>4. Incident Communication</span>
              {selectedChatIncident && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-blue-500/30 text-blue-300">
                  #{selectedChatIncident.id}
                </span>
              )}
            </button>

            {/* 5. SOC Notifications */}
            <button
              type="button"
              onClick={() => setActiveTab('notifications')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
                activeTab === 'notifications'
                  ? 'bg-rose-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/80'
              }`}
            >
              <Bell className="w-4 h-4" />
              <span>5. SOC Notifications</span>
              {unreadNotificationsCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-500 text-white">
                  {unreadNotificationsCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Operational Feedback Alert */}
      {actionFeedback && (
        <div
          className={`p-4 rounded-xl border flex items-center justify-between gap-3 text-xs font-semibold ${
            actionFeedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
              : 'bg-red-50 dark:bg-red-950/60 border-red-200 dark:border-red-800 text-red-800 dark:text-red-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {actionFeedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            )}
            <span>{actionFeedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionFeedback(null)}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ============================================================== */}
      {/* 2. SECTION 1: EMERGENCY ALERTS (INCIDENT QUEUE & RESPONSE)    */}
      {/* ============================================================== */}
      {activeTab === 'alerts' && (
        <div className="space-y-4">
          {/* Controls Strip: Filters & Search */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
              {(['ALL', 'NEW', 'ACTIVE', 'RESOLVED'] as const).map((filter) => (
                <button
                  key={filter}
                  type="button"
                  onClick={() => setAlertFilter(filter)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition shrink-0 ${
                    alertFilter === filter
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-sm'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                  }`}
                >
                  {filter === 'ALL'
                    ? `All Incidents (${societyIncidents.length})`
                    : filter === 'NEW'
                    ? `New / Reported (${societyIncidents.filter((i) => i.status === 'OPEN' || i.status === 'ESCALATED').length})`
                    : filter === 'ACTIVE'
                    ? `Active Response (${societyIncidents.filter((i) => i.status === 'ACTIVE_RESPONSE').length})`
                    : `Resolved (${societyIncidents.filter((i) => i.status === 'RESOLVED').length})`}
                </button>
              ))}
            </div>

            <div className="relative w-full md:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search flat, name, ID..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Incident Queue List */}
          <div className="space-y-3">
            {filteredAlerts.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl py-12 text-center text-slate-400 dark:text-slate-500 shadow-sm space-y-1">
                <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
                <p className="font-semibold text-slate-700 dark:text-slate-300 text-xs">
                  No emergency incidents match current filter.
                </p>
                <p className="text-[11px] text-slate-400">
                  Continuous security monitoring active.
                </p>
              </div>
            ) : (
              filteredAlerts.map((inc) => {
                const isAssignedToMe = inc.assigned_responder === currentUser.id;
                const isUnassigned = !inc.assigned_responder && !inc.assigned_responder_id;
                const isLive = inc.status === 'OPEN' || inc.status === 'ESCALATED' || inc.status === 'ACTIVE_RESPONSE';

                return (
                  <div
                    key={inc.id}
                    className={`bg-white dark:bg-slate-900 border rounded-2xl p-5 shadow-sm space-y-3 transition ${
                      inc.status === 'ACTIVE_RESPONSE'
                        ? 'border-rose-300 dark:border-rose-900 ring-1 ring-rose-500/20'
                        : inc.status === 'OPEN' || inc.status === 'ESCALATED'
                        ? 'border-amber-300 dark:border-amber-900/60 ring-1 ring-amber-500/20'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    {/* Top Row: Meta info */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800/80 pb-2.5 text-xs">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-bold text-slate-900 dark:text-white bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700">
                          #{inc.id}
                        </span>
                        <span className="font-bold text-slate-900 dark:text-white text-sm">
                          {inc.category_display || inc.category}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase border ${
                            inc.status === 'RESOLVED'
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                              : inc.status === 'ACTIVE_RESPONSE'
                              ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                              : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                          }`}
                        >
                          {inc.status_display || inc.status}
                        </span>
                        {inc.current_assistance_status && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                            Aid: {inc.current_assistance_status.replace(/_/g, ' ')}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 text-slate-400 font-mono text-[11px]">
                        <Clock className="w-3.5 h-3.5" />
                        <span>{new Date(inc.created_at).toLocaleString()}</span>
                      </div>
                    </div>

                    {/* Middle Row: Resident & Message Details */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-700/80 space-y-1">
                        <span className="text-[10px] uppercase font-bold text-slate-400">Resident Location &amp; Contact</span>
                        <p className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                          <span>{inc.flat_display || 'Unit'} &bull; {inc.resident_name || 'Resident'}</span>
                        </p>
                        <p className="text-[11px] text-slate-500 font-mono flex items-center gap-1">
                          <Phone className="w-3 h-3 text-slate-400" />
                          <span>Emergency Contact: {inc.resident_phone || 'N/A'}</span>
                        </p>
                      </div>

                      <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-700/80 space-y-1">
                        <span className="text-[10px] uppercase font-bold text-slate-400">Emergency Alert Message</span>
                        <p className="text-slate-800 dark:text-slate-200 font-medium line-clamp-2">
                          {inc.message || 'Emergency SOS triggered. Immediate assistance requested.'}
                        </p>
                        <div className="text-[11px] text-slate-500">
                          {inc.responder_name ? (
                            <span className="text-blue-600 dark:text-blue-400 font-semibold flex items-center gap-1">
                              <UserCheck className="w-3.5 h-3.5" />
                              Assigned: {inc.responder_name} ({inc.responder_role || 'RESPONDER'})
                            </span>
                          ) : (
                            <span className="text-amber-600 dark:text-amber-400 font-semibold">
                              Awaiting Volunteer / Security Guard dispatch
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Bottom Operational Action Strip */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedIncidentForDetail(inc)}
                          className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg font-semibold flex items-center gap-1.5 transition"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Incident Details</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleOpenIncidentChat(inc)}
                          className="px-3 py-1.5 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 rounded-lg font-semibold flex items-center gap-1.5 transition"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>Incident Chat</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        {/* Acknowledge Alert Button */}
                        {isUnassigned && inc.status !== 'RESOLVED' && (
                          <button
                            type="button"
                            onClick={() => handleAcknowledgeAlert(inc)}
                            disabled={actionLoading}
                            className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-bold flex items-center gap-1.5 shadow-sm transition disabled:opacity-50"
                          >
                            <ShieldAlert className="w-3.5 h-3.5" />
                            <span>Acknowledge &amp; Respond</span>
                          </button>
                        )}

                        {/* Update Assistance Stage Button */}
                        {inc.status === 'ACTIVE_RESPONSE' && (
                          <button
                            type="button"
                            onClick={() => {
                              setUpdatingStatusIncident(inc);
                              setSelectedNextStatus(
                                inc.current_assistance_status === 'ACCEPTED'
                                  ? 'ON_THE_WAY'
                                  : inc.current_assistance_status === 'ON_THE_WAY'
                                  ? 'ARRIVED'
                                  : 'ASSISTANCE_IN_PROGRESS'
                              );
                            }}
                            className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold flex items-center gap-1.5 shadow-sm transition"
                          >
                            <Activity className="w-3.5 h-3.5" />
                            <span>Update Progress</span>
                          </button>
                        )}

                        {/* Resolve Incident Button */}
                        {(isAssignedToMe || inc.status === 'ACTIVE_RESPONSE') && inc.status !== 'RESOLVED' && (
                          <button
                            type="button"
                            onClick={() => setResolvingIncident(inc)}
                            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold flex items-center gap-1.5 shadow-sm transition"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Resolve Incident</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 3. SECTION 2: GATE & AMBULANCE ACCESS COORDINATION             */}
      {/* ============================================================== */}
      {activeTab === 'patrol' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-5">
            <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="p-2 bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 rounded-xl">
                <Truck className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 dark:text-white text-base">
                  Gate &amp; Emergency Vehicle Access Coordination Panel
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Arterial lane escort for ambulances, fire tenders, and rapid security foot patrol.
                </p>
              </div>
            </div>

            {/* Gate Barriers Live Control & Status Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              {/* Gate 1 Main Barrier */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/40 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5 text-sm">
                    <Truck className="w-4 h-4 text-rose-500" />
                    Gate 1 Main Boom Barrier
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                      gate1BarrierOpen
                        ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                        : 'bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                    }`}
                  >
                    {gate1BarrierOpen ? 'HELD OPEN (OVERRIDE)' : 'OPERATIONAL / READY'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  Primary vehicle entrance for resident access and authorized emergency response vehicles.
                </p>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setGate1BarrierOpen(!gate1BarrierOpen);
                      setActionFeedback({
                        type: 'success',
                        message: `Gate 1 Main Barrier status toggled to: ${!gate1BarrierOpen ? 'HELD OPEN (EMERGENCY OVERRIDE)' : 'NORMAL OPERATIONAL'}.`,
                      });
                    }}
                    className={`px-3 py-1.5 rounded-lg font-bold text-xs shadow-2xs transition ${
                      gate1BarrierOpen
                        ? 'bg-amber-600 hover:bg-amber-700 text-white'
                        : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                    }`}
                  >
                    {gate1BarrierOpen ? 'Reset Barrier to Normal' : 'Hold Barrier Open for Emergency'}
                  </button>
                </div>
              </div>

              {/* Gate 2 Rapid Ambulance Corridor */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/40 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5 text-sm">
                    <Car className="w-4 h-4 text-purple-500" />
                    Gate 2 Ambulance Rapid Corridor
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                      gate2CorridorOpen
                        ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {gate2CorridorOpen ? 'CLEAR CORRIDOR ACTIVE' : 'STANDBY READY'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  Dedicated high-clearance arterial lane direct to tower basement and ground level stretcher docks.
                </p>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setGate2CorridorOpen(!gate2CorridorOpen);
                      setActionFeedback({
                        type: 'success',
                        message: `Gate 2 Rapid Corridor status toggled to: ${!gate2CorridorOpen ? 'ACTIVE EMERGENCY CORRIDOR' : 'STANDBY'}.`,
                      });
                    }}
                    className={`px-3 py-1.5 rounded-lg font-bold text-xs shadow-2xs transition ${
                      gate2CorridorOpen
                        ? 'bg-amber-600 hover:bg-amber-700 text-white'
                        : 'bg-rose-600 hover:bg-rose-700 text-white'
                    }`}
                  >
                    {gate2CorridorOpen ? 'Deactivate Corridor Escort' : 'Clear Corridor for Ambulance'}
                  </button>
                </div>
              </div>
            </div>

            {/* Active Emergencies Requiring Immediate Gate Guidance */}
            <div className="space-y-3 pt-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Active Calls Requiring Gate Clearance ({societyIncidents.filter((i) => i.status !== 'RESOLVED' && i.status !== 'CANCELLED').length})
              </h4>

              {societyIncidents.filter((i) => i.status !== 'RESOLVED' && i.status !== 'CANCELLED').length === 0 ? (
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 text-slate-500 text-xs">
                  No emergency vehicles currently dispatched to society units.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  {societyIncidents
                    .filter((i) => i.status !== 'RESOLVED' && i.status !== 'CANCELLED')
                    .map((inc) => (
                      <div
                        key={inc.id}
                        className="p-3.5 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/40 dark:bg-rose-950/20 space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-900 dark:text-white">
                            Incident #{inc.id} &bull; {inc.category_display || inc.category}
                          </span>
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-600 text-white">
                            {inc.status_display || inc.status}
                          </span>
                        </div>
                        <p className="text-slate-700 dark:text-slate-300 font-semibold">
                          Unit: {inc.flat_display || 'Unit'} &bull; Resident: {inc.resident_name}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Clear vehicle barrier: Lift Gate 1 boom barrier &bull; Escort to Tower driveway
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setGate1BarrierOpen(true);
                            setGate2CorridorOpen(true);
                            setActionFeedback({
                              type: 'success',
                              message: `Rapid Gate Clearance & Escort triggered for Incident #${inc.id} (${inc.flat_display || 'Unit'}). Barriers opened.`,
                            });
                          }}
                          className="w-full py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-lg text-xs transition"
                        >
                          Trigger Rapid Gate Clearance &amp; Escort
                        </button>
                      </div>
                    ))}
                </div>
              )}
            </div>

            {/* Standard Operating Procedure */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/30 space-y-2 text-xs">
                <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Car className="w-4 h-4 text-purple-600" />
                  Ambulance &amp; Emergency Vehicle Protocol
                </span>
                <ul className="list-disc list-inside space-y-1 text-slate-600 dark:text-slate-400 text-[11px]">
                  <li>Verify caller flat number on this dashboard.</li>
                  <li>Ensure Gate 1 main barrier is held open.</li>
                  <li>Radio patrol guard at relevant tower lobby.</li>
                  <li>Hold elevators at ground floor if stretcher is required.</li>
                </ul>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/30 space-y-2 text-xs">
                <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Radio className="w-4 h-4 text-emerald-600" />
                  Security Radio Coordination
                </span>
                <p className="text-slate-600 dark:text-slate-400 text-[11px] leading-relaxed">
                  Active security radio frequency: <strong>{staffProfile?.radio_channel || 'Channel 4'}</strong>. All on-premises guards must maintain audio monitor on this frequency during active emergency states.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 4. SECTION 3: GUARDIAN ESCALATION MATRIX & TELEMETRY           */}
      {/* ============================================================== */}
      {activeTab === 'escalation' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-5 text-xs">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <div className="p-2 bg-purple-100 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 rounded-xl">
                <Shield className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 dark:text-white text-base">
                  Guardian Escalation Monitoring Matrix
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Multi-tier caregiver escalation telemetry and automated emergency response timing.
                </p>
              </div>
            </div>
          </div>

          {/* Escalation Rules Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3.5 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-purple-50/50 dark:bg-purple-950/30 space-y-1">
              <span className="font-bold text-purple-900 dark:text-purple-200">Tier 1: Primary Guardian</span>
              <p className="text-slate-600 dark:text-slate-400 text-[11px]">
                Caregiver notified immediately. 120-second acknowledgment window.
              </p>
            </div>
            <div className="p-3.5 rounded-xl border border-blue-200 dark:border-blue-800/60 bg-blue-50/50 dark:bg-blue-950/30 space-y-1">
              <span className="font-bold text-blue-900 dark:text-blue-200">Tier 2: Secondary Guardian</span>
              <p className="text-slate-600 dark:text-slate-400 text-[11px]">
                Caregiver backup notified if primary does not respond in 120s (+180s window).
              </p>
            </div>
            <div className="p-3.5 rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50/50 dark:bg-rose-950/30 space-y-1">
              <span className="font-bold text-rose-900 dark:text-rose-200">Tier 3: Security &amp; Volunteers</span>
              <p className="text-slate-600 dark:text-slate-400 text-[11px]">
                Full society security dispatch alarm triggered automatically at +300s.
              </p>
            </div>
          </div>

          {/* Incidents Escalation Telemetry */}
          <div className="space-y-3 pt-2">
            <h4 className="font-bold uppercase tracking-wider text-slate-500 text-xs">
              Active Incident Escalation States ({societyIncidents.filter((i) => i.status !== 'RESOLVED').length})
            </h4>

            {societyIncidents.filter((i) => i.status !== 'RESOLVED').length === 0 ? (
              <div className="py-8 text-center text-slate-400 dark:text-slate-500 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                No active emergencies requiring escalation monitoring.
              </div>
            ) : (
              <div className="space-y-3">
                {societyIncidents
                  .filter((i) => i.status !== 'RESOLVED')
                  .map((inc) => (
                    <div
                      key={inc.id}
                      className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-slate-900 dark:text-white">
                            Incident #{inc.id}
                          </span>
                          <span className="font-bold text-slate-800 dark:text-slate-200">
                            {inc.category_display || inc.category}
                          </span>
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300">
                            Stage: {inc.stage_display || inc.escalation_stage || 'TIER_1'}
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-400 font-mono">
                          {new Date(inc.created_at).toLocaleTimeString()}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] pt-1">
                        <div className="p-2.5 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700">
                          <span className="text-slate-500">Guardian Response Telemetry:</span>
                          <p className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5">
                            {inc.guardian_responded_at ? (
                              <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Guardian responded at {new Date(inc.guardian_responded_at).toLocaleTimeString()}
                              </span>
                            ) : (
                              <span className="text-amber-600 dark:text-amber-400 flex items-center gap-1">
                                <Clock className="w-3.5 h-3.5" />
                                Awaiting Guardian Response &bull; Escalation timer active
                              </span>
                            )}
                          </p>
                        </div>

                        <div className="p-2.5 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700">
                          <span className="text-slate-500">Assigned Security / Responder:</span>
                          <p className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5">
                            {inc.responder_name ? (
                              <span className="text-blue-600 dark:text-blue-400">
                                {inc.responder_name} ({inc.responder_role})
                              </span>
                            ) : (
                              <span className="text-slate-400">
                                None yet &bull; Tier 3 triggers dispatch to security radio
                              </span>
                            )}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 5. SECTION 4: INCIDENT COMMUNICATION (LIVE CHAT & RADIO)       */}
      {/* ============================================================== */}
      {activeTab === 'chat' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="space-y-0.5">
              <span className="font-bold text-slate-900 dark:text-white text-sm flex items-center gap-1.5">
                <MessageSquare className="w-4 h-4 text-blue-500" />
                Active Emergency Incident Coordination Chat
              </span>
              <p className="text-slate-500 dark:text-slate-400 text-[11px]">
                {selectedChatIncident
                  ? `Coordinating for Incident #${selectedChatIncident.id}: ${selectedChatIncident.category_display || selectedChatIncident.category} at ${selectedChatIncident.flat_display || 'Unit'} (${selectedChatIncident.resident_name || 'Resident'})`
                  : 'Select an incident below to initiate live coordination.'}
              </p>
            </div>

            {/* Switch Incident Dropdown */}
            {societyIncidents.length > 0 && (
              <div className="flex items-center gap-2">
                <label className="text-slate-500 font-semibold shrink-0">Incident:</label>
                <select
                  value={selectedChatIncident?.id || ''}
                  onChange={(e) => {
                    const id = Number(e.target.value);
                    const found = societyIncidents.find((i) => i.id === id);
                    if (found) setSelectedChatIncident(found);
                  }}
                  className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl px-3 py-1.5 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {societyIncidents.map((i) => (
                    <option key={i.id} value={i.id}>
                      #{i.id} - {i.category_display || i.category} ({i.flat_display || 'Unit'})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Embedded Emergency Chat Module */}
          <EmergencyChatModule
            incident={selectedChatIncident}
            currentUser={currentUser}
            allIncidents={societyIncidents}
            onRefreshData={onRefreshData}
          />
        </div>
      )}

      {/* ============================================================== */}
      {/* 6. SECTION 5: SOC NOTIFICATIONS FEED                           */}
      {/* ============================================================== */}
      {activeTab === 'notifications' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-5 text-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div>
              <div className="flex items-center gap-2">
                <Bell className="w-5 h-5 text-purple-600 dark:text-purple-400" />
                <h3 className="font-bold text-slate-900 dark:text-white text-base">
                  Security Operations Notifications Feed
                </h3>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Real-time dispatch alerts, caregiver escalations, and assignment broadcasts.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-xl">
                <button
                  type="button"
                  onClick={() => setNotificationFilter('ALL')}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition ${
                    notificationFilter === 'ALL'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                      : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  All ({securityNotifications.length})
                </button>
                <button
                  type="button"
                  onClick={() => setNotificationFilter('UNREAD')}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition ${
                    notificationFilter === 'UNREAD'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                      : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Unread ({unreadNotificationsCount})
                </button>
              </div>

              {unreadNotificationsCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllNotificationsRead}
                  disabled={actionLoading}
                  className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition disabled:opacity-50"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>Mark All Read</span>
                </button>
              )}
            </div>
          </div>

          {filteredNotifications.length === 0 ? (
            <div className="py-12 text-center text-slate-400 dark:text-slate-500 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
              <Bell className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
              <p className="font-semibold text-slate-600 dark:text-slate-300">
                {notificationFilter === 'UNREAD' ? 'No unread notifications.' : 'No security notifications recorded.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredNotifications.map((notif) => (
                <div
                  key={notif.id}
                  className={`p-4 rounded-xl border transition flex items-start justify-between gap-3 ${
                    notif.is_read
                      ? 'bg-slate-50/50 dark:bg-slate-800/30 border-slate-200 dark:border-slate-800 text-slate-500'
                      : 'bg-rose-50/60 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900 text-slate-900 dark:text-white'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900 dark:text-white text-sm">
                        {notif.title}
                      </span>
                      {!notif.is_read && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-600 text-white">
                          New
                        </span>
                      )}
                      <span className="text-[10px] text-slate-400 font-mono">
                        {new Date(notif.created_at).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300 text-xs leading-relaxed">
                      {notif.body}
                    </p>
                  </div>

                  {!notif.is_read && (
                    <button
                      type="button"
                      onClick={() => handleMarkNotificationRead(notif.id)}
                      className="px-2.5 py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-purple-400 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 shrink-0"
                    >
                      Mark Read
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL: INCIDENT DETAIL VIEWER                                  */}
      {/* ============================================================== */}
      {selectedIncidentForDetail && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 rounded-xl">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-white text-base">
                    Incident #{selectedIncidentForDetail.id} &bull; {selectedIncidentForDetail.category_display || selectedIncidentForDetail.category}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Security Operations Telemetry
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedIncidentForDetail(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Status & Priority Strip */}
            <div className="flex items-center gap-2 flex-wrap text-xs">
              <span
                className={`px-2.5 py-0.5 rounded-full font-bold uppercase border ${
                  selectedIncidentForDetail.status === 'RESOLVED'
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                    : selectedIncidentForDetail.status === 'ACTIVE_RESPONSE'
                    ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                    : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                }`}
              >
                Status: {selectedIncidentForDetail.status_display || selectedIncidentForDetail.status}
              </span>

              {selectedIncidentForDetail.stage_display && (
                <span className="px-2.5 py-0.5 rounded-full font-semibold bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                  Escalation: {selectedIncidentForDetail.stage_display}
                </span>
              )}

              {selectedIncidentForDetail.current_assistance_status && (
                <span className="px-2.5 py-0.5 rounded-full font-semibold bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                  Assistance: {selectedIncidentForDetail.current_assistance_status.replace(/_/g, ' ')}
                </span>
              )}
            </div>

            {/* Message Body */}
            <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700 text-xs space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Emergency Alert Message</span>
              <p className="text-slate-800 dark:text-slate-200 font-medium">
                {selectedIncidentForDetail.message || 'No emergency notes provided.'}
              </p>
            </div>

            {/* Resident & Location Grid */}
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-700 space-y-1">
                <span className="text-[10px] text-slate-400 uppercase font-bold">Resident</span>
                <p className="font-bold text-slate-900 dark:text-white">{selectedIncidentForDetail.resident_name || 'N/A'}</p>
                <p className="text-slate-500 font-mono text-[11px]">{selectedIncidentForDetail.resident_phone || 'N/A'}</p>
              </div>

              <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-700 space-y-1">
                <span className="text-[10px] text-slate-400 uppercase font-bold">Unit / Flat</span>
                <p className="font-bold text-slate-900 dark:text-white">{selectedIncidentForDetail.flat_display || 'N/A'}</p>
                <p className="text-slate-500 text-[11px]">{selectedIncidentForDetail.society_name || 'Society'}</p>
              </div>
            </div>

            {/* Responder Telemetry */}
            <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-700 text-xs space-y-1">
              <span className="text-[10px] text-slate-400 uppercase font-bold">Assigned Responder</span>
              {selectedIncidentForDetail.responder_name ? (
                <div className="flex items-center justify-between">
                  <span className="font-bold text-blue-600 dark:text-blue-400 flex items-center gap-1.5">
                    <UserCheck className="w-4 h-4" />
                    {selectedIncidentForDetail.responder_name} ({selectedIncidentForDetail.responder_role || 'RESPONDER'})
                  </span>
                  {selectedIncidentForDetail.acknowledged_at && (
                    <span className="text-slate-400 text-[11px]">
                      Ack: {new Date(selectedIncidentForDetail.acknowledged_at).toLocaleTimeString()}
                    </span>
                  )}
                </div>
              ) : (
                <p className="text-amber-600 dark:text-amber-400 font-semibold">
                  Awaiting responder / volunteer dispatch
                </p>
              )}
            </div>

            {/* Coordinates & Timestamps */}
            <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-700 text-xs space-y-1">
              <div className="flex justify-between text-slate-500">
                <span>Reported At:</span>
                <span className="font-mono text-slate-800 dark:text-slate-200">{new Date(selectedIncidentForDetail.created_at).toLocaleString()}</span>
              </div>
              {selectedIncidentForDetail.resolved_at && (
                <div className="flex justify-between text-slate-500">
                  <span>Resolved At:</span>
                  <span className="font-mono text-emerald-600 dark:text-emerald-400">{new Date(selectedIncidentForDetail.resolved_at).toLocaleString()}</span>
                </div>
              )}
              {selectedIncidentForDetail.latitude && selectedIncidentForDetail.longitude && (
                <div className="flex justify-between text-slate-500">
                  <span>GPS Coordinates:</span>
                  <span className="font-mono text-slate-800 dark:text-slate-200">
                    {selectedIncidentForDetail.latitude.toFixed(5)}, {selectedIncidentForDetail.longitude.toFixed(5)} (&plusmn;{selectedIncidentForDetail.accuracy_meters || 10}m)
                  </span>
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => handleOpenIncidentChat(selectedIncidentForDetail)}
                className="px-3 py-2 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 rounded-xl text-xs font-bold flex items-center gap-1.5 transition"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Open Incident Chat</span>
              </button>

              <button
                type="button"
                onClick={() => setSelectedIncidentForDetail(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL: UPDATE ASSISTANCE STATUS                                */}
      {/* ============================================================== */}
      {updatingStatusIncident && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Activity className="w-5 h-5 text-blue-600" />
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-white text-base">
                    Update Assistance Progress
                  </h3>
                  <p className="text-xs text-slate-500">Incident #{updatingStatusIncident.id}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setUpdatingStatusIncident(null)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <label className="font-bold text-slate-700 dark:text-slate-200">Next Progress Status:</label>
              <div className="space-y-1.5">
                {[
                  { value: 'ON_THE_WAY' as AssistanceStatus, label: 'On The Way to Scene' },
                  { value: 'ARRIVED' as AssistanceStatus, label: 'At Scene / Arrived' },
                  { value: 'ASSISTANCE_IN_PROGRESS' as AssistanceStatus, label: 'Assisting Resident' },
                ].map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setSelectedNextStatus(option.value)}
                    className={`w-full p-3 rounded-xl border text-left font-semibold transition ${
                      selectedNextStatus === option.value
                        ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-slate-200 block mb-1">
                  Progress Notes (Optional):
                </label>
                <textarea
                  value={statusNotes}
                  onChange={(e) => setStatusNotes(e.target.value)}
                  placeholder="e.g. Arrived at Tower lobby. Ascending to unit."
                  rows={2}
                  className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setUpdatingStatusIncident(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleUpdateAssistance}
                disabled={actionLoading}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm"
              >
                {actionLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Confirm Progress Update</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL: RESOLVE INCIDENT                                        */}
      {/* ============================================================== */}
      {resolvingIncident && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-white text-base">
                    Resolve Emergency Incident #{resolvingIncident.id}
                  </h3>
                  <p className="text-xs text-slate-500">Security Verification &amp; Closure</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setResolvingIncident(null)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <label className="font-bold text-slate-700 dark:text-slate-200">
                Resolution &amp; Clearance Notes:
              </label>
              <textarea
                value={closureNotes}
                onChange={(e) => setClosureNotes(e.target.value)}
                placeholder="Enter incident clearance and safety resolution details..."
                rows={3}
                className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setResolvingIncident(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleResolveIncident}
                disabled={!closureNotes.trim() || actionLoading}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm"
              >
                {actionLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Resolve &amp; Close Incident</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
