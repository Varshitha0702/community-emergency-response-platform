import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Circle, FileCheck, History, Lock, Save } from 'lucide-react';
import type { Incident } from '../types/api';
import type {
  IncidentClosure,
  IncidentClosureInput,
  IncidentHistoryEntry,
  IncidentLifecycle,
  ResidentCondition,
  ResolutionType,
  IncidentDetails, IncidentEvidence,
} from '../types/lifecycle';
import { lifecycleApi } from '../services/lifecycleApi';

const RESOLUTION_TYPES: { value: ResolutionType; label: string }[] = [
  { value: 'RESOLVED_ON_SITE', label: 'Resolved on site' },
  { value: 'MEDICAL_TRANSFER', label: 'Transferred to medical care' },
  { value: 'REFERRED_TO_AUTHORITIES', label: 'Referred to police / fire / authorities' },
  { value: 'FALSE_ALARM', label: 'False alarm' },
  { value: 'RESIDENT_SAFE', label: 'Resident confirmed safe' },
  { value: 'OTHER', label: 'Other' },
];

const RESIDENT_CONDITIONS: { value: ResidentCondition; label: string }[] = [
  { value: 'SAFE', label: 'Safe / no injury' },
  { value: 'TREATED_ON_SITE', label: 'Treated on site' },
  { value: 'HOSPITALIZED', label: 'Hospitalized' },
  { value: 'UNKNOWN', label: 'Unknown' },
];

const fmt = (iso?: string | null) => (iso ? new Date(iso).toLocaleString() : '—');

interface Props {
  incident: Incident;
  /** True for responders/staff/admins (not plain residents). */
  canManage: boolean;
  onChanged: () => void;
}

/**
 * Step 5: lifecycle tracker (Open -> Active Response -> Escalated -> Resolved -> Closed).
 * Step 6: closure documentation form, closure notes, incident history, final CLOSED status.
 */

const IncidentMetadataPanel: React.FC<{incidentId: number; canManage: boolean}> = ({incidentId, canManage}) => {
  const [details, setDetails] = useState<IncidentDetails | null>(null);
  const [evidence, setEvidence] = useState<IncidentEvidence[]>([]);
  const [title, setTitle] = useState('');
  const [locationText, setLocationText] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const load = useCallback(async () => {
    const [d, e] = await Promise.all([lifecycleApi.getDetails(incidentId), lifecycleApi.getEvidence(incidentId)]);
    setDetails(d); setTitle(d?.title || ''); setLocationText(d?.location_text || ''); setEvidence(e);
  }, [incidentId]);
  useEffect(() => { load(); }, [load]);
  const save = async () => {
    setBusy(true); setMessage('');
    const r = await lifecycleApi.saveDetails(incidentId, {title, location_text: locationText});
    setBusy(false); setMessage(r.success ? 'Incident details saved.' : (r.error || 'Save failed.'));
    if (r.success) await load();
  };
  const upload = async (file?: File) => {
    if (!file) return;
    setBusy(true); setMessage(''); const r = await lifecycleApi.uploadEvidence(incidentId, file); setBusy(false);
    setMessage(r.success ? 'Evidence uploaded.' : (r.error || 'Upload failed.'));
    if (r.success) await load();
  };
  const cls = 'w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 disabled:bg-slate-50 dark:disabled:bg-slate-800 disabled:text-slate-500';
  return <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3" data-testid="incident-metadata-panel">
    <div className="font-bold text-xs text-slate-900 dark:text-white">Incident Information & Evidence</div>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 space-y-1">Incident title
        <input className={cls} maxLength={200} value={title} disabled={!canManage || busy} onChange={e => setTitle(e.target.value)} placeholder="Short incident title" />
      </label>
      <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 space-y-1">Readable location
        <input className={cls} maxLength={500} value={locationText} disabled={!canManage || busy} onChange={e => setLocationText(e.target.value)} placeholder="Building, floor, flat, landmark or address" />
      </label>
    </div>
    {canManage && <button type="button" onClick={save} disabled={busy} className="px-3 py-2 rounded-lg bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 dark:hover:bg-slate-600 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer">Save incident information</button>}
    <div className="space-y-2">
      <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">Evidence attachments (JPG, PNG, WEBP, PDF; max 10 MB)</div>
      {canManage && <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" disabled={busy} onChange={e => upload(e.target.files?.[0])} className="block w-full text-xs text-slate-600 dark:text-slate-400" />}
      {evidence.length === 0 ? <p className="text-[11px] text-slate-400 dark:text-slate-500">No evidence uploaded.</p> : <ul className="space-y-1">{evidence.map(item => <li key={item.id} className="text-xs flex flex-wrap gap-2"><button type="button" className="text-blue-700 dark:text-blue-400 underline" onClick={() => lifecycleApi.downloadEvidence(incidentId, item.id, item.original_name)}>{item.original_name}</button><span className="text-slate-400 dark:text-slate-500">{item.uploaded_by_name || '—'} · {new Date(item.uploaded_at).toLocaleString()}</span></li>)}</ul>}
    </div>
    {message && <p role="status" className="text-[11px] text-slate-600 dark:text-slate-400">{message}</p>}
    {details?.updated_by_name && <p className="text-[10px] text-slate-400 dark:text-slate-500">Last updated by {details.updated_by_name}</p>}
  </section>;
};

export const IncidentLifecyclePanel: React.FC<Props> = ({ incident, canManage, onChanged }) => {
  const [lifecycle, setLifecycle] = useState<IncidentLifecycle | null>(null);
  const [history, setHistory] = useState<IncidentHistoryEntry[]>([]);
  const [closure, setClosure] = useState<IncidentClosure | null>(null);
  const [form, setForm] = useState<IncidentClosureInput>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    const [lc, h] = await Promise.all([
      lifecycleApi.getLifecycle(incident.id),
      lifecycleApi.getHistory(incident.id),
    ]);
    setLifecycle(lc);
    setHistory(h?.history ?? []);
    setClosure(h?.closure ?? null);
    if (h?.closure) {
      const c = h.closure;
      setForm({
        resolution_type: c.resolution_type,
        resident_condition: c.resident_condition,
        resolution_summary: c.resolution_summary,
        actions_taken: c.actions_taken,
        closure_notes: c.closure_notes,
        follow_up_required: c.follow_up_required,
        follow_up_notes: c.follow_up_notes,
      });
    } else {
      setForm({});
    }
  }, [incident.id]);

  // Reload whenever the incident changes status/stage (server is source of truth)
  useEffect(() => {
    load();
  }, [load, incident.status, incident.escalation_stage, incident.resolved_at]);

  // CLOSED is the final closure status held on the closure record; Incident.status stays RESOLVED.
  const isClosed = Boolean(closure?.is_final) || lifecycle?.status === 'CLOSED';
  const isResolved = incident.status === 'RESOLVED' && !isClosed;
  const showClosure = isResolved || isClosed;
  const editable = isResolved && canManage;

  const set = <K extends keyof IncidentClosureInput>(k: K, v: IncidentClosureInput[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  const handleSave = async () => {
    setBusy(true);
    setMsg(null);
    const res = await lifecycleApi.saveClosure(incident.id, form);
    setBusy(false);
    if (res.success) {
      setMsg({ ok: true, text: 'Closure notes saved.' });
      await load();
      onChanged();
    } else {
      setMsg({ ok: false, text: res.error || 'Could not save.' });
    }
  };

  const handleClose = async () => {
    if (!(form.resolution_summary || '').trim()) {
      setMsg({ ok: false, text: 'Add a resolution summary before closing.' });
      return;
    }
    if (!window.confirm('Close this incident? Closure documentation becomes final and cannot be edited.')) return;
    setBusy(true);
    setMsg(null);
    const res = await lifecycleApi.closeIncident(incident.id, form);
    setBusy(false);
    if (res.success) {
      setMsg({ ok: true, text: 'Incident closed. Final status recorded.' });
      await load();
      onChanged();
    } else {
      setMsg({ ok: false, text: res.error || 'Could not close incident.' });
    }
  };

  const inputCls =
    'w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:bg-slate-50 dark:disabled:bg-slate-800 disabled:text-slate-500';

  return (
    <div className="space-y-4" data-testid="incident-lifecycle-panel">
      <IncidentMetadataPanel incidentId={incident.id} canManage={canManage} />
      {/* Step 5: lifecycle tracker */}
      <div className="bg-slate-50 dark:bg-slate-800/70 rounded-xl p-4 border border-slate-200 dark:border-slate-800">
        <div className="flex items-center justify-between mb-3">
          <span className="font-bold text-slate-900 dark:text-white text-xs">Incident Lifecycle</span>
          {lifecycle && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full uppercase bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200">
              {lifecycle.status_display}
            </span>
          )}
        </div>
        {lifecycle?.current_phase === 'CANCELLED' ? (
          <p className="text-xs text-slate-600 dark:text-slate-400">This incident was cancelled.</p>
        ) : (
          <ol className="grid grid-cols-5 gap-1">
            {(lifecycle?.phases ?? []).map((p) => (
              <li key={p.key} className="flex flex-col items-center text-center gap-1">
                {p.reached ? (
                  <CheckCircle2 className={`w-5 h-5 ${p.current ? 'text-blue-600 dark:text-blue-400' : 'text-emerald-600 dark:text-emerald-400'}`} />
                ) : (
                  <Circle className="w-5 h-5 text-slate-300 dark:text-slate-600" />
                )}
                <span className={`text-[10px] leading-tight ${p.current ? 'font-bold text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-400'}`}>
                  {p.label}
                  {p.optional && !p.reached ? ' (if needed)' : ''}
                </span>
                <span className="text-[9px] text-slate-400 dark:text-slate-500 font-mono">
                  {p.reached_at ? new Date(p.reached_at).toLocaleTimeString() : ''}
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>

      {/* Step 6: closure documentation */}
      {showClosure && (
        <div className={`rounded-xl border p-4 space-y-3 ${isClosed ? 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800' : 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40'}`}>
          <div className="flex items-center justify-between">
            <span className="font-bold text-xs flex items-center gap-1.5 text-slate-900 dark:text-white">
              {isClosed ? <Lock className="w-4 h-4 text-slate-600 dark:text-slate-400" /> : <FileCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />}
              {isClosed ? 'Closure Report (Final)' : 'Closure Documentation'}
            </span>
            {isClosed && (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-800 text-white uppercase">Closed</span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 space-y-1">
              Resolution type
              <select className={inputCls} disabled={!editable} value={form.resolution_type ?? 'RESOLVED_ON_SITE'}
                onChange={(e) => set('resolution_type', e.target.value as ResolutionType)}>
                {RESOLUTION_TYPES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </label>
            <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 space-y-1">
              Resident condition
              <select className={inputCls} disabled={!editable} value={form.resident_condition ?? 'UNKNOWN'}
                onChange={(e) => set('resident_condition', e.target.value as ResidentCondition)}>
                {RESIDENT_CONDITIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </label>
          </div>

          <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 space-y-1">
            Resolution summary <span className="text-red-600 dark:text-red-400">*</span>
            <textarea rows={2} className={inputCls} disabled={!editable} value={form.resolution_summary ?? ''}
              onChange={(e) => set('resolution_summary', e.target.value)}
              placeholder="What happened and how it was resolved." />
          </label>
          <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 space-y-1">
            Actions taken
            <textarea rows={2} className={inputCls} disabled={!editable} value={form.actions_taken ?? ''}
              onChange={(e) => set('actions_taken', e.target.value)}
              placeholder="First aid given, services called, people contacted…" />
          </label>
          <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 space-y-1">
            Closure notes
            <textarea rows={2} className={inputCls} disabled={!editable} value={form.closure_notes ?? ''}
              onChange={(e) => set('closure_notes', e.target.value)}
              placeholder="Final remarks for the incident record." />
          </label>
          <div className="flex items-start gap-2">
            <input id={`fu-${incident.id}`} type="checkbox" className="mt-0.5" disabled={!editable}
              checked={!!form.follow_up_required} onChange={(e) => set('follow_up_required', e.target.checked)} />
            <label htmlFor={`fu-${incident.id}`} className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">Follow-up required</label>
          </div>
          {form.follow_up_required && (
            <textarea rows={2} className={inputCls} disabled={!editable} value={form.follow_up_notes ?? ''}
              onChange={(e) => set('follow_up_notes', e.target.value)} placeholder="Who follows up, and on what?" />
          )}

          {isClosed && closure && (
            <p className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
              Resolved {fmt(closure.resolved_at)} by {closure.resolved_by_name || '—'} · Closed {fmt(closure.closed_at)} by {closure.closed_by_name || '—'}
            </p>
          )}

          {msg && (
            <p role="status" className={`text-[11px] font-semibold ${msg.ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}`}>{msg.text}</p>
          )}

          {editable && (
            <div className="flex gap-2 pt-1">
              <button type="button" onClick={handleSave} disabled={busy}
                className="flex-1 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 flex items-center justify-center gap-1.5 cursor-pointer">
                <Save className="w-3.5 h-3.5" /> Save Notes
              </button>
              <button type="button" onClick={handleClose} disabled={busy || lifecycle?.can_close === false}
                className="flex-1 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer">
                <Lock className="w-3.5 h-3.5" /> Close Incident
              </button>
            </div>
          )}
          {isResolved && !canManage && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Awaiting closure by the responding team.</p>
          )}
        </div>
      )}

      {/* Step 6: incident history */}
      <div>
        <h4 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wider mb-2 flex items-center gap-1.5">
          <History className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400" /> Incident History
        </h4>
        {history.length === 0 ? (
          <p className="text-slate-400 dark:text-slate-500 italic text-[11px] p-2 bg-slate-50 dark:bg-slate-800 rounded-lg">No history recorded yet.</p>
        ) : (
          <ol className="space-y-1.5 border-l-2 border-slate-200 dark:border-slate-700 pl-3">
            {history.map((h) => (
              <li key={h.id} className="text-xs">
                <div className="flex flex-wrap items-center gap-x-2">
                  <span className="font-bold text-slate-800 dark:text-slate-200">
                    {h.from_status && h.from_status !== h.to_status ? `${h.from_status_display} → ` : ''}{h.to_status_display}
                  </span>
                  <span className="text-[10px] text-slate-400 dark:text-slate-500 font-mono">{fmt(h.created_at)}</span>
                </div>
                <p className="text-slate-600 dark:text-slate-400">{h.notes} <span className="text-slate-400 dark:text-slate-500">— {h.changed_by_name}</span></p>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
};
