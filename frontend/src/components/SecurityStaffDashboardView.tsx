import React, { useMemo } from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
  Clock,
  Radio,
  Eye,
  Bell,
  RefreshCw,
  Truck,
  Car,
  CheckCircle2,
  Phone,
  Flame,
  ArrowRight,
  Shield,
  MapPin,
  UserCheck,
} from 'lucide-react';
import { User, Incident, NotificationItem } from '../types/api';

interface SecurityStaffDashboardViewProps {
  currentUser: User;
  incidents: Incident[];
  notifications: NotificationItem[];
  onNavigateTab: (tab: string) => void;
  onSelectIncident?: (incident: Incident) => void;
  onRefreshData?: () => void;
}

export const SecurityStaffDashboardView: React.FC<SecurityStaffDashboardViewProps> = ({
  currentUser,
  incidents,
  notifications,
  onNavigateTab,
  onSelectIncident,
  onRefreshData,
}) => {
  const staffProfile = currentUser.staff_profile;
  const staffSocietyId = staffProfile?.society;
  const societyName = staffProfile?.society_name || currentUser.society_name || 'Society';

  // Filter incidents scoped to Security Staff society
  const scopedIncidents = useMemo(() => {
    if (!staffSocietyId) return incidents;
    return incidents.filter((i) => !i.society || i.society === staffSocietyId);
  }, [incidents, staffSocietyId]);

  // Derived Security Metrics (Strict real data)
  const activeSOSCount = scopedIncidents.filter(
    (i) => i.status === 'ACTIVE_RESPONSE' || i.status === 'OPEN' || i.status === 'ESCALATED'
  ).length;

  const awaitingAckCount = scopedIncidents.filter(
    (i) => i.status === 'OPEN' || i.status === 'ESCALATED'
  ).length;

  // Latest 4 to 5 incidents for the activity stream
  const recentIncidents = useMemo(() => {
    return [...scopedIncidents]
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, 5);
  }, [scopedIncidents]);

  // Latest 3 to 4 notifications preview
  const recentNotifications = useMemo(() => {
    return [...notifications]
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, 4);
  }, [notifications]);

  const handleInspectInSOC = (incident: Incident) => {
    if (onSelectIncident) {
      onSelectIncident(incident);
    }
    onNavigateTab('security-soc');
  };

  return (
    <div className="space-y-6">
      {/* ============================================================== */}
      {/* 1. SECURITY DESK & SHIFT STATUS HEADER                        */}
      {/* ============================================================== */}
      <div className="bg-slate-900 text-white rounded-2xl p-6 shadow-xl border border-slate-800 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800 pb-5">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 px-2.5 py-0.5 rounded-full flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                On Duty &bull; Active Shift
              </span>
              <span className="text-[10px] font-semibold bg-blue-500/20 text-blue-300 border border-blue-500/30 px-2.5 py-0.5 rounded-full">
                {staffProfile?.staff_role?.replace(/_/g, ' ') || 'SECURITY OFFICER'}
              </span>
              <span className="text-[10px] font-mono text-slate-400 bg-slate-800 px-2 py-0.5 rounded">
                Badge: {staffProfile?.employee_id || 'SEC-DESK-01'}
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
              <ShieldCheck className="w-6 h-6 text-rose-500" />
              {societyName} Security Desk Monitoring
            </h1>
            <p className="text-xs text-slate-400">
              Station: <strong className="text-white">Gate 1 Main Control Desk</strong> &bull; Guard on Duty:{' '}
              <strong className="text-white">
                {currentUser.first_name || currentUser.username} {currentUser.last_name || ''}
              </strong>
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {/* Shift Badge */}
            <span className="px-3 py-1.5 bg-slate-800 border border-slate-700 text-slate-200 rounded-xl text-xs font-semibold flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-purple-400" />
              <span>{staffProfile?.shift_type || 'DAY'} Shift</span>
            </span>

            {/* Radio Channel Badge */}
            <span className="px-3 py-1.5 bg-emerald-500/20 border border-emerald-500/30 text-emerald-400 rounded-xl text-xs font-bold flex items-center gap-1.5">
              <Radio className="w-3.5 h-3.5 animate-pulse" />
              <span>Radio: {staffProfile?.radio_channel || 'Channel 4'}</span>
            </span>

            {/* Refresh Feeds Button */}
            {onRefreshData && (
              <button
                type="button"
                onClick={onRefreshData}
                className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition border border-slate-700"
                title="Refresh live security feeds"
              >
                <RefreshCw className="w-3.5 h-3.5 text-rose-400" />
                <span>Sync Feeds</span>
              </button>
            )}
          </div>
        </div>

        {/* Quick Operations CTA Strip */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-slate-950/70 p-3.5 rounded-xl border border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-rose-600/20 text-rose-400 rounded-lg shrink-0">
              <ShieldAlert className="w-4 h-4" />
            </div>
            <div className="text-xs">
              <span className="font-bold text-slate-200">Security Operations Center (SOC) Workspace</span>
              <p className="text-slate-400 text-[11px]">
                Full emergency response workflow: Acknowledge alerts, gate clearance, ambulance coordination, &amp; live chat.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('security-soc')}
            className="w-full sm:w-auto px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl shadow-sm transition flex items-center justify-center gap-1.5 shrink-0"
          >
            <span>Open Security Operations</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* ============================================================== */}
      {/* 2. COMPACT SECURITY STATUS KPIS (NO ADMIN STATS)               */}
      {/* ============================================================== */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1: Active SOS Emergencies */}
        <div
          className={`bg-white dark:bg-slate-900 border rounded-2xl p-4 shadow-sm space-y-2 relative overflow-hidden transition ${
            activeSOSCount > 0
              ? 'border-rose-300 dark:border-rose-900 ring-1 ring-rose-500/20'
              : 'border-slate-200 dark:border-slate-800'
          }`}
        >
          {activeSOSCount > 0 && <div className="absolute top-0 left-0 right-0 h-1 bg-rose-500 animate-pulse" />}
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-rose-700 dark:text-rose-400">Active SOS Emergencies</span>
            <div
              className={`p-2 rounded-xl ${
                activeSOSCount > 0
                  ? 'bg-rose-100 dark:bg-rose-950/70 text-rose-600 dark:text-rose-400'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
              }`}
            >
              <Flame className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <div
              className={`text-2xl font-black tracking-tight ${
                activeSOSCount > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'
              }`}
            >
              {activeSOSCount}
            </div>
            {activeSOSCount > 0 ? (
              <span className="text-[10px] font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping"></span>
                Action Required
              </span>
            ) : (
              <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" />
                Sectors Clear
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {activeSOSCount > 0 ? 'Live resident emergencies in progress' : 'No active incident broadcasts'}
          </p>
        </div>

        {/* KPI 2: Awaiting Acknowledgment */}
        <div
          className={`bg-white dark:bg-slate-900 border rounded-2xl p-4 shadow-sm space-y-2 transition ${
            awaitingAckCount > 0
              ? 'border-amber-300 dark:border-amber-900/60 ring-1 ring-amber-500/20'
              : 'border-slate-200 dark:border-slate-800'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">Awaiting Acknowledgment</span>
            <div className="p-2 bg-amber-100 dark:bg-amber-950/70 text-amber-600 dark:text-amber-400 rounded-xl">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <div className="text-2xl font-black text-amber-600 dark:text-amber-400 tracking-tight">
              {awaitingAckCount}
            </div>
            {awaitingAckCount > 0 && (
              <span className="text-[10px] font-bold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950 px-1.5 py-0.5 rounded border border-amber-200 dark:border-amber-800">
                Unassigned
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {awaitingAckCount > 0 ? 'Pending on-duty guard response' : 'All incoming calls acknowledged'}
          </p>
        </div>

        {/* KPI 3: Gate Readiness & Access Status */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Gate &amp; Barrier Status</span>
            <div className="p-2 bg-blue-100 dark:bg-blue-950/70 text-blue-600 dark:text-blue-400 rounded-xl">
              <Truck className="w-4 h-4" />
            </div>
          </div>
          <div className="text-base font-bold text-emerald-600 dark:text-emerald-400 tracking-tight flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4" />
            <span>Operational &bull; Ready</span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Gate 1 Main Barrier &bull; Gate 2 Rapid Lane
          </p>
        </div>

        {/* KPI 4: Ambulance / Emergency Vehicle Clearance */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Ambulance Clearance</span>
            <div className="p-2 bg-purple-100 dark:bg-purple-950/70 text-purple-600 dark:text-purple-400 rounded-xl">
              <Car className="w-4 h-4" />
            </div>
          </div>
          <div className="text-base font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-1.5">
            {activeSOSCount > 0 ? (
              <span className="text-rose-600 dark:text-rose-400 flex items-center gap-1 font-bold">
                <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse"></span>
                Emergency Corridor Open
              </span>
            ) : (
              <span className="text-slate-700 dark:text-slate-300">Corridor Standby</span>
            )}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {activeSOSCount > 0 ? 'Priority driveway held for emergency vehicles' : 'Driveway clear for rapid dispatch'}
          </p>
        </div>
      </div>

      {/* ============================================================== */}
      {/* 3. RECENT ACTIVITY STREAM & NOTIFICATIONS PREVIEW             */}
      {/* ============================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Recent Security Activity Stream */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <div className="p-1.5 bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 rounded-lg">
                <ShieldAlert className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 dark:text-white text-sm">
                  Recent Security Activity Stream
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Latest 4 to 5 emergency alerts and response incidents in {societyName}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('security-soc')}
              className="text-xs text-rose-600 dark:text-rose-400 hover:underline font-semibold flex items-center gap-1"
            >
              <span>View All in SOC</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {recentIncidents.length === 0 ? (
            <div className="py-10 text-center text-slate-400 dark:text-slate-500 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl space-y-1">
              <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
              <p className="font-semibold text-slate-700 dark:text-slate-300 text-xs">
                All security sectors quiet. No incident records found.
              </p>
              <p className="text-[11px] text-slate-400">
                Emergency calls will appear here in real time when reported.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {recentIncidents.map((inc) => {
                const isLive = inc.status === 'ACTIVE_RESPONSE' || inc.status === 'OPEN' || inc.status === 'ESCALATED';

                return (
                  <div
                    key={inc.id}
                    className={`p-3.5 rounded-xl border transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
                      isLive
                        ? 'border-rose-200 dark:border-rose-900/60 bg-rose-50/30 dark:bg-rose-950/20'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-800/20'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-bold text-slate-900 dark:text-white bg-white dark:bg-slate-900 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700">
                          #{inc.id}
                        </span>
                        <span className="font-bold text-slate-900 dark:text-white">
                          {inc.category_display || inc.category}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                            inc.status === 'RESOLVED'
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                              : inc.status === 'ACTIVE_RESPONSE'
                              ? 'bg-rose-600 text-white border-rose-600'
                              : 'bg-amber-500 text-white border-amber-500'
                          }`}
                        >
                          {inc.status_display || inc.status}
                        </span>
                        {inc.current_assistance_status && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                            Aid: {inc.current_assistance_status.replace(/_/g, ' ')}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 text-slate-600 dark:text-slate-400 text-[11px]">
                        <span className="flex items-center gap-1 font-semibold text-slate-800 dark:text-slate-200">
                          <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                          {inc.flat_display || 'Unit'} &bull; {inc.resident_name || 'Resident'}
                        </span>
                        <span>&bull;</span>
                        <span className="font-mono text-slate-400">
                          {new Date(inc.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 self-start sm:self-center shrink-0">
                      <button
                        type="button"
                        onClick={() => handleInspectInSOC(inc)}
                        className="px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-rose-400 hover:text-rose-600 text-slate-700 dark:text-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition shadow-2xs"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Inspect in SOC</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Col: Recent Notifications & Gate Info */}
        <div className="space-y-6">
          {/* Recent Security Notifications Preview */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <h3 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wider">
                  Security Alerts &amp; Feeds
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('notifications')}
                className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline font-semibold"
              >
                View All
              </button>
            </div>

            {recentNotifications.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">No recent security notifications.</p>
            ) : (
              <div className="space-y-2">
                {recentNotifications.map((n) => (
                  <div
                    key={n.id}
                    className={`p-2.5 rounded-xl border text-xs space-y-1 ${
                      n.is_read
                        ? 'bg-slate-50/50 dark:bg-slate-800/30 border-slate-200 dark:border-slate-800 text-slate-500'
                        : 'bg-rose-50/50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900 text-slate-900 dark:text-white'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        {!n.is_read && <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>}
                        <span className="font-bold text-slate-900 dark:text-white line-clamp-1">{n.title}</span>
                      </div>
                      <span className="text-[10px] text-slate-400 font-mono shrink-0">
                        {new Date(n.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2">{n.body}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Quick Gate & Security Desk Info Card */}
          <div className="bg-slate-950 text-white rounded-2xl p-5 border border-slate-800 shadow-sm space-y-3 text-xs">
            <div className="flex items-center gap-2 text-rose-400 font-bold uppercase tracking-wider text-[11px]">
              <Shield className="w-4 h-4" />
              <span>Gate &amp; Patrol Protocol</span>
            </div>
            <div className="space-y-2 text-slate-300 text-[11px]">
              <div className="p-2 bg-slate-900 rounded-lg border border-slate-800 flex justify-between">
                <span className="text-slate-400">Gate 1 Control Room:</span>
                <span className="font-mono text-white">+91 98765 43210</span>
              </div>
              <div className="p-2 bg-slate-900 rounded-lg border border-slate-800 flex justify-between">
                <span className="text-slate-400">Gate 2 Rapid Lane:</span>
                <span className="font-semibold text-emerald-400">Manual &amp; Override Ready</span>
              </div>
              <div className="p-2 bg-slate-900 rounded-lg border border-slate-800 flex justify-between">
                <span className="text-slate-400">Patrol Radio:</span>
                <span className="font-mono text-white">Channel 4 (24/7 Monitor)</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
