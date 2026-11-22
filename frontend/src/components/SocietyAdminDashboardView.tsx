import React, { useState, useEffect, useCallback } from 'react';
import {
  ShieldAlert,
  Users,
  AlertTriangle,
  Clock,
  HeartHandshake,
  Shield,
  Activity,
  ArrowRight,
  Radio,
  Flame,
  CheckCircle2,
  RefreshCw,
  Building,
  Bell,
  MapPin,
  ExternalLink,
  ChevronRight,
  ShieldCheck,
  Phone,
} from 'lucide-react';
import { User, Incident, NotificationItem, SocietyResident, SecurityPersonnel, VolunteerAvailability, Society } from '../types/api';
import { apiService } from '../services/api';

interface SocietyAdminDashboardViewProps {
  currentUser: User;
  incidents: Incident[];
  notifications: NotificationItem[];
  onNavigateTab: (tab: string) => void;
  onSelectIncident: (incident: Incident) => void;
  onRefreshData?: () => void;
}

export const SocietyAdminDashboardView: React.FC<SocietyAdminDashboardViewProps> = ({
  currentUser,
  incidents,
  notifications,
  onNavigateTab,
  onSelectIncident,
  onRefreshData,
}) => {
  const [residents, setResidents] = useState<SocietyResident[]>([]);
  const [securityStaff, setSecurityStaff] = useState<SecurityPersonnel[]>([]);
  const [volunteers, setVolunteers] = useState<VolunteerAvailability[]>([]);
  const [society, setSociety] = useState<Society | null>(null);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const societyId =
    currentUser.staff_profile?.society ||
    currentUser.resident_profile?.society ||
    (society ? society.id : 1);

  const loadData = useCallback(async () => {
    try {
      const [socList, resList, secList, volList] = await Promise.all([
        apiService.getSocieties().catch(() => []),
        apiService.getSocietyResidents(societyId).catch(() => []),
        apiService.getSecurityStaff(societyId).catch(() => []),
        apiService.getVolunteers().catch(() => []),
      ]);

      if (socList.length > 0) {
        const found = socList.find((s) => s.id === societyId) || socList[0];
        setSociety(found);
      }
      setResidents(resList);
      setSecurityStaff(secList);
      setVolunteers(volList);
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  }, [societyId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await loadData();
    if (onRefreshData) {
      onRefreshData();
    }
  };

  // Filter incidents for this society if scoped
  const scopedIncidents = societyId
    ? incidents.filter((i) => !i.society || i.society === societyId)
    : incidents;

  const activeIncidents = scopedIncidents.filter(
    (i) => (i.status === 'ACTIVE_RESPONSE' || i.status === 'OPEN') && !i.resolved_at
  );
  const pendingIncidents = scopedIncidents.filter(
    (i) => (i.status === 'OPEN' || i.status === 'ESCALATED') && !i.assigned_responder && !i.resolved_at
  );
  const resolvedIncidents = scopedIncidents.filter((i) => i.status === 'RESOLVED');

  const availableVolunteers = volunteers.filter((v) => v.is_available);
  const onDutySecurity = securityStaff.filter((s) => s.is_on_duty);

  // Recent 6 incidents for stream
  const recentIncidents = [...scopedIncidents]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 6);

  // Recent 5 notifications for feed
  const recentNotifications = [...notifications]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 5);

  const societyName =
    society?.name ||
    currentUser.resident_profile?.society_details?.name ||
    currentUser.society_name ||
    'Palm Meadows Estates';

  return (
    <div className="space-y-6">
      {/* Overview Top Bar */}
      <div className="bg-gradient-to-r from-purple-900/10 via-indigo-900/10 to-slate-900/10 dark:from-purple-950/40 dark:via-indigo-950/30 dark:to-slate-900/40 border border-purple-200/60 dark:border-purple-900/40 rounded-2xl p-5 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-purple-600/20 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0 border border-purple-500/30">
              <Building className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold text-slate-900 dark:text-white">{societyName}</h1>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-950/70 text-purple-700 dark:text-purple-300 border border-purple-300 dark:border-purple-800 uppercase tracking-wide">
                  Society Admin
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Overview &amp; Incident Monitoring &bull; Signed in as{' '}
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  {currentUser.first_name || currentUser.username}
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 self-start md:self-auto">
            <button
              type="button"
              onClick={handleRefresh}
              disabled={isRefreshing}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/60 transition flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('admin')}
              className="px-3.5 py-1.5 rounded-xl text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 shadow-sm transition flex items-center gap-1.5"
            >
              <span>Admin Console</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* 5 Compact Key Performance Indicator (KPI) Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        {/* Card 1: Total Residents */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm space-y-1.5">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-medium">Total Residents</span>
            <Users className="w-4 h-4 text-purple-500" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
            {loading ? '...' : residents.length}
          </div>
          <p className="text-[11px] text-slate-400 dark:text-slate-500 truncate">
            {residents.filter((r) => r.flat_id).length} flat-mapped
          </p>
        </div>

        {/* Card 2: Active Incidents */}
        <div className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/60 rounded-2xl p-4 shadow-sm space-y-1.5 relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1 bg-rose-500"></div>
          <div className="flex items-center justify-between text-rose-700 dark:text-rose-400">
            <span className="text-xs font-bold">Active Incidents</span>
            <Flame className="w-4 h-4 text-rose-500" />
          </div>
          <div className="flex items-baseline gap-2">
            <div className="text-2xl font-black text-rose-600 dark:text-rose-400 tracking-tight">
              {activeIncidents.length}
            </div>
            {activeIncidents.length > 0 && (
              <span className="text-[10px] font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-ping"></span>
                Live
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-400 dark:text-slate-500 truncate">
            {activeIncidents.length === 0 ? 'No open emergencies' : 'Responders deployed'}
          </p>
        </div>

        {/* Card 3: Pending Incidents */}
        <div className="bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-900/60 rounded-2xl p-4 shadow-sm space-y-1.5">
          <div className="flex items-center justify-between text-amber-700 dark:text-amber-400">
            <span className="text-xs font-semibold">Pending Response</span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-black text-amber-600 dark:text-amber-400 tracking-tight">
            {pendingIncidents.length}
          </div>
          <p className="text-[11px] text-slate-400 dark:text-slate-500 truncate">
            {pendingIncidents.length === 0 ? 'All triaged' : 'Awaiting assignment'}
          </p>
        </div>

        {/* Card 4: Available Volunteers */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm space-y-1.5">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-medium">Volunteers Standby</span>
            <HeartHandshake className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
            {loading ? '...' : availableVolunteers.length}
          </div>
          <p className="text-[11px] text-slate-400 dark:text-slate-500 truncate">
            of {volunteers.length} total registered
          </p>
        </div>

        {/* Card 5: Security Staff on Duty */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm space-y-1.5">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-medium">Security On Duty</span>
            <Shield className="w-4 h-4 text-blue-500" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
            {loading ? '...' : onDutySecurity.length}
          </div>
          <p className="text-[11px] text-slate-400 dark:text-slate-500 truncate">
            of {securityStaff.length} rostered guards
          </p>
        </div>
      </div>

      {/* Society Safety Summary Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
              Society Safety Summary &amp; Readiness
            </h2>
          </div>
          <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 self-start sm:self-auto flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            Safety Coverage Active
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-300">
              <Radio className="w-3.5 h-3.5 text-blue-500" />
              <span>Gate 1 Security Desk</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {society?.emergency_desk_phone || '+91 98765 43210'} &bull; Channel 4
            </p>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-300">
              <Clock className="w-3.5 h-3.5 text-amber-500" />
              <span>Escalation Rules</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              T1 120s &bull; T2 180s automatic escalation
            </p>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-300">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
              <span>Total Resolved Alerts</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {resolvedIncidents.length} emergency incidents closed
            </p>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-300">
              <HeartHandshake className="w-3.5 h-3.5 text-purple-500" />
              <span>First Responder Pool</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {availableVolunteers.length} volunteers &amp; {onDutySecurity.length} guards ready
            </p>
          </div>
        </div>
      </div>

      {/* Main Grid: Recent Emergency Activity & Latest Notifications */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column (2 Cols): Recent Emergency Activity Stream */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-purple-600 dark:text-purple-400" />
              <h3 className="font-bold text-slate-900 dark:text-white text-sm">
                Recent Emergency Activity
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('incidents')}
              className="text-xs text-purple-600 dark:text-purple-400 hover:underline flex items-center gap-1 font-semibold"
            >
              <span>View All Incidents</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {recentIncidents.length === 0 ? (
            <div className="py-8 text-center text-slate-400 dark:text-slate-500 text-xs">
              <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2 opacity-80" />
              <p className="font-medium text-slate-700 dark:text-slate-300">No emergency incidents recorded</p>
              <p className="text-[11px] mt-0.5">The community has zero active or reported emergencies.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {recentIncidents.map((incident) => {
                const isActive = incident.status === 'ACTIVE_RESPONSE';
                const isReported = incident.status === 'OPEN' || incident.status === 'ESCALATED';
                const isResolved = incident.status === 'RESOLVED';

                return (
                  <div
                    key={incident.id}
                    onClick={() => onSelectIncident(incident)}
                    className="py-3 px-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/50 transition cursor-pointer flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          isActive
                            ? 'bg-rose-100 dark:bg-rose-950/70 text-rose-600 dark:text-rose-400'
                            : isReported
                            ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-600 dark:text-amber-400'
                            : 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        <AlertTriangle className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-slate-900 dark:text-white truncate">
                            #{incident.id} &bull; {incident.category_display || incident.category}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              isActive
                                ? 'bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-800'
                                : isReported
                                ? 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-800'
                                : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                            }`}
                          >
                            {incident.status_display || incident.status}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {incident.resident_name || 'Resident'} &bull; {incident.flat_display || 'Unit'} &bull;{' '}
                          {new Date(incident.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 text-slate-400">
                      <span className="hidden sm:inline text-[11px] text-slate-400">Details</span>
                      <ChevronRight className="w-4 h-4" />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="pt-2 flex items-center justify-between text-xs text-slate-500 border-t border-slate-100 dark:border-slate-800">
            <span>To assign volunteers or close incidents, switch to Admin Console.</span>
            <button
              type="button"
              onClick={() => onNavigateTab('admin')}
              className="text-purple-600 dark:text-purple-400 font-semibold hover:underline flex items-center gap-1"
            >
              <span>Manage in Admin Console</span>
              <ExternalLink className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Right Column: Latest Notifications & Alerts Feed */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <h3 className="font-bold text-slate-900 dark:text-white text-sm">
                Latest Notifications
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('notifications')}
              className="text-xs text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 font-semibold"
            >
              <span>View All</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {recentNotifications.length === 0 ? (
            <div className="py-8 text-center text-slate-400 dark:text-slate-500 text-xs">
              <Bell className="w-7 h-7 mx-auto mb-2 opacity-50" />
              <p>No recent notifications</p>
            </div>
          ) : (
            <div className="space-y-3">
              {recentNotifications.map((notif) => (
                <div
                  key={notif.id}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800/80 space-y-1 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                      {notif.title || 'Safety Alert'}
                    </span>
                    {!notif.is_read && (
                      <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0"></span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                    {notif.body}
                  </p>
                  <p className="text-[10px] text-slate-400 font-mono">
                    {new Date(notif.created_at).toLocaleString([], {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </p>
                </div>
              ))}
            </div>
          )}

          {/* Quick Management Shortcuts */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
              Quick Shortcuts
            </span>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                onClick={() => onNavigateTab('admin')}
                className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium text-left truncate flex items-center gap-1.5"
              >
                <AlertTriangle className="w-3.5 h-3.5 text-purple-500 shrink-0" />
                <span className="truncate">Incident Command</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('community-requests')}
                className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium text-left truncate flex items-center gap-1.5"
              >
                <HeartHandshake className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span className="truncate">Community Help</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
