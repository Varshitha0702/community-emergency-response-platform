import React, { useState, useEffect, useCallback } from 'react';
import {
  Bell, CheckCheck, Clock, ShieldAlert, ArrowRight, Radio, CheckCircle2,
  AlertCircle, Loader2, Package, X, RefreshCw,
} from 'lucide-react';
import { NotificationItem, NotificationDeliveryJob } from '../types/api';
import { apiService } from '../services/api';

// Channel visual config
const CHANNEL_CONFIG: Record<string, { label: string; color: string; icon: string }> = {
  IN_APP:   { label: 'In-App',   color: 'bg-blue-100 text-blue-700',    icon: '📱' },
  WEB_PUSH: { label: 'Web Push', color: 'bg-purple-100 text-purple-700', icon: '🔔' },
  FCM:      { label: 'FCM',      color: 'bg-orange-100 text-orange-700', icon: '🔥' },
  APNS:     { label: 'APNs',     color: 'bg-slate-100 text-slate-700',   icon: '🍎' },
  SMS:      { label: 'SMS',      color: 'bg-emerald-100 text-emerald-700', icon: '💬' },
  EMAIL:    { label: 'Email',    color: 'bg-indigo-100 text-indigo-700', icon: '📧' },
};

const STATUS_CONFIG: Record<string, { label: string; color: string; dot: string }> = {
  PENDING:      { label: 'Pending',     color: 'text-amber-700',   dot: 'bg-amber-500'   },
  SENT:         { label: 'Sent',        color: 'text-blue-700',    dot: 'bg-blue-500'    },
  DELIVERED:    { label: 'Delivered',   color: 'text-emerald-700', dot: 'bg-emerald-500' },
  ACKNOWLEDGED: { label: 'Acknowledged', color: 'text-slate-700', dot: 'bg-slate-400'   },
  FAILED:       { label: 'Failed',      color: 'text-red-700',     dot: 'bg-red-500'     },
};

interface NotificationsViewProps {
  notifications: NotificationItem[];
  onNotificationsUpdated: () => void;
  onSelectIncidentById: (id: number) => void;
}

export const NotificationsView: React.FC<NotificationsViewProps> = ({
  notifications,
  onNotificationsUpdated,
  onSelectIncidentById,
}) => {
  const [activeTab, setActiveTab] = useState<'notifications' | 'delivery_jobs'>('notifications');
  const [deliveryJobs, setDeliveryJobs] = useState<NotificationDeliveryJob[]>([]);
  const [loadingJobs, setLoadingJobs] = useState(false);
  const [jobError, setJobError] = useState<string | null>(null);
  const [acknowledgeLoading, setAcknowledgeLoading] = useState<number | null>(null);
  const [retryLoading, setRetryLoading] = useState<number | null>(null);

  const handleRetryJob = async (jobId: number) => {
    setRetryLoading(jobId);
    try {
      const res = await apiService.retryDeliveryJob(jobId);
      if (!res.success && res.error) {
        setJobError(res.error);
      } else {
        await loadDeliveryJobs();
      }
    } catch {
      setJobError('Failed to retry dispatch.');
    } finally {
      setRetryLoading(null);
    }
  };

  const loadDeliveryJobs = useCallback(async () => {
    setLoadingJobs(true);
    setJobError(null);
    try {
      const jobs = await apiService.getNotificationJobs();
      setDeliveryJobs(jobs);
    } catch {
      setJobError('Could not load delivery jobs. Please try again.');
    }
    setLoadingJobs(false);
  }, []);

  useEffect(() => {
    if (activeTab === 'delivery_jobs') {
      loadDeliveryJobs();
    }
  }, [activeTab, loadDeliveryJobs]);

  const handleMarkAllRead = async () => {
    for (const n of notifications) {
      if (!n.is_read) {
        await apiService.markNotificationRead(n.id);
      }
    }
    onNotificationsUpdated();
  };

  const handleItemClick = async (item: NotificationItem) => {
    if (!item.is_read) {
      await apiService.markNotificationRead(item.id);
      onNotificationsUpdated();
    }
    if (item.incident_id) {
      onSelectIncidentById(item.incident_id);
    }
  };

  const handleAcknowledgeJob = async (jobId: number) => {
    setAcknowledgeLoading(jobId);
    await apiService.acknowledgeDeliveryJob(jobId);
    setAcknowledgeLoading(null);
    await loadDeliveryJobs();
  };

  return (
    <div className="space-y-6 w-full text-slate-900 dark:text-slate-100">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">Notifications &amp; Alert History</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Emergency broadcasts, responder acknowledgments, and multi-channel delivery tracking
          </p>
        </div>
        {activeTab === 'notifications' && (
          <button
            onClick={handleMarkAllRead}
            className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <CheckCheck className="w-4 h-4" />
            <span>Mark All Read</span>
          </button>
        )}
        {activeTab === 'delivery_jobs' && (
          <button
            onClick={loadDeliveryJobs}
            disabled={loadingJobs}
            className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold rounded-xl flex items-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer"
          >
            {loadingJobs ? <Loader2 className="w-4 h-4 animate-spin" /> : <Radio className="w-4 h-4" />}
            <span>Refresh Jobs</span>
          </button>
        )}
      </div>

      {/* Tab Switcher */}
      <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl w-fit border border-transparent dark:border-slate-800">
        <button
          onClick={() => setActiveTab('notifications')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer ${
            activeTab === 'notifications'
              ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Bell className="w-3.5 h-3.5" />
          Notifications ({notifications.length})
          {notifications.filter(n => !n.is_read).length > 0 && (
            <span className="w-4 h-4 bg-blue-600 text-white text-[9px] font-bold rounded-full flex items-center justify-center">
              {notifications.filter(n => !n.is_read).length}
            </span>
          )}
        </button>
        <button
          onClick={() => setActiveTab('delivery_jobs')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer ${
            activeTab === 'delivery_jobs'
              ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Package className="w-3.5 h-3.5" />
          Delivery Jobs
        </button>
      </div>

      {/* ─── Tab: Notifications ─── */}
      {activeTab === 'notifications' && (
        <div className="space-y-3">
          {notifications.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 p-12 rounded-2xl border border-slate-200 dark:border-slate-800 text-center text-xs text-slate-400 dark:text-slate-500">
              <Bell className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
              <p>No notifications at this time.</p>
            </div>
          ) : (
            notifications.map((item) => (
              <div
                key={item.id}
                onClick={() => handleItemClick(item)}
                className={`p-4 rounded-2xl border transition-all cursor-pointer flex items-start justify-between gap-4 ${
                  item.is_read
                    ? 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    : 'bg-blue-50/60 dark:bg-blue-950/30 border-blue-200 dark:border-blue-900/60 hover:bg-blue-50 dark:hover:bg-blue-950/50'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      item.channel === 'PUSH_AND_SMS'
                        ? 'bg-red-100 text-red-600'
                        : 'bg-blue-100 text-blue-600'
                    }`}
                  >
                    <ShieldAlert className="w-4 h-4" />
                  </div>

                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-slate-900 dark:text-white text-xs">{item.title}</h3>
                      {!item.is_read && (
                        <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0" />
                      )}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{item.body}</p>
                    <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1 flex items-center gap-1.5">
                      <Clock className="w-3 h-3" />
                      <span>{new Date(item.created_at).toLocaleString()}</span>
                      <span>&bull;</span>
                      <span className="font-mono">{item.channel}</span>
                    </p>
                  </div>
                </div>

                {item.incident_id && (
                  <button
                    type="button"
                    className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1 shrink-0"
                  >
                    <span>View</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* ─── Tab: Delivery Jobs ─── */}
      {activeTab === 'delivery_jobs' && (
        <div className="space-y-3">
          {loadingJobs ? (
            <div className="bg-white dark:bg-slate-900 p-12 rounded-2xl border border-slate-200 dark:border-slate-800 text-center">
              <Loader2 className="w-8 h-8 text-blue-500 animate-spin mx-auto mb-2" />
              <p className="text-xs text-slate-500 dark:text-slate-400">Loading delivery jobs…</p>
            </div>
          ) : jobError ? (
            <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-xl p-4 flex items-center gap-3 text-xs text-red-700 dark:text-red-300">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <p className="flex-1">{jobError}</p>
              <button onClick={() => setJobError(null)} className="text-red-500 hover:text-red-700">
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : deliveryJobs.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 p-12 rounded-2xl border border-slate-200 dark:border-slate-800 text-center">
              <Package className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
              <p className="text-xs text-slate-400 dark:text-slate-500">No delivery jobs found. Jobs are created when emergency alerts are dispatched.</p>
            </div>
          ) : (
            deliveryJobs.map((job) => {
              const ch = CHANNEL_CONFIG[job.channel] || { label: job.channel, color: 'bg-slate-100 text-slate-700', icon: '📩' };
              const st = STATUS_CONFIG[job.status] || { label: job.status, color: 'text-slate-600', dot: 'bg-slate-400' };
              return (
                <div key={job.id} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-3 transition-colors">
                  {/* Row 1: Channel + Status + Incident ref */}
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full ${ch.color}`}>
                      <span>{ch.icon}</span> {ch.label}
                    </span>
                    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${st.color}`}>
                      <span className={`w-2 h-2 rounded-full ${st.dot}`} />
                      {st.label}
                    </span>
                    {job.incident && (
                      <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded">
                        Incident #{job.incident}
                      </span>
                    )}
                    {job.retry_count > 0 && (
                      <span className="text-[11px] font-bold text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-2 py-0.5 rounded">
                        {job.retry_count} retries
                      </span>
                    )}
                  </div>

                  {/* Row 2: Provider + timestamps */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    {job.provider_name && (
                      <div>
                        <span className="block font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider text-[10px] mb-0.5">Provider</span>
                        <span className="font-mono text-slate-700 dark:text-slate-300">{job.provider_name}</span>
                      </div>
                    )}
                    {job.sent_at && (
                      <div>
                        <span className="block font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider text-[10px] mb-0.5">Sent At</span>
                        <span>{new Date(job.sent_at).toLocaleTimeString()}</span>
                      </div>
                    )}
                    {job.delivered_at && (
                      <div>
                        <span className="block font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider text-[10px] mb-0.5">Delivered</span>
                        <span className="text-emerald-700 dark:text-emerald-400 font-semibold">{new Date(job.delivered_at).toLocaleTimeString()}</span>
                      </div>
                    )}
                    {job.acknowledged_at && (
                      <div>
                        <span className="block font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider text-[10px] mb-0.5">Acknowledged</span>
                        <span className="text-slate-700 dark:text-slate-300 font-semibold">{new Date(job.acknowledged_at).toLocaleTimeString()}</span>
                      </div>
                    )}
                  </div>

                  {/* Row 3: Provider message ID */}
                  {job.provider_message_id && (
                    <div className="text-[11px] font-mono text-slate-400 dark:text-slate-500 truncate">
                      Ref: {job.provider_message_id}
                    </div>
                  )}

                  {/* Row 4: Failure reason */}
                  {job.status === 'FAILED' && job.error_message && (
                    <div className="flex items-start gap-2 p-2.5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-lg text-xs text-red-700 dark:text-red-300">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{job.error_message}</span>
                    </div>
                  )}

                  {/* Retry action for FAILED jobs */}
                  {job.status === 'FAILED' && (
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleRetryJob(job.id)}
                        disabled={retryLoading === job.id || job.retry_count >= 3}
                        className="px-3 py-1.5 bg-red-600 hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
                      >
                        {retryLoading === job.id ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <RefreshCw className="w-3 h-3" />
                        )}
                        {job.retry_count >= 3 ? 'Max Retries Exceeded' : 'Retry Dispatch'}
                      </button>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        ({job.retry_count}/3 attempts)
                      </span>
                    </div>
                  )}

                  {/* Acknowledge action for DELIVERED jobs */}
                  {job.status === 'DELIVERED' && (
                    <button
                      type="button"
                      onClick={() => handleAcknowledgeJob(job.id)}
                      disabled={acknowledgeLoading === job.id}
                      className="px-3 py-1.5 bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 disabled:opacity-60 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
                    >
                      {acknowledgeLoading === job.id ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                      )}
                      Acknowledge Receipt
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};


