import { apiService } from './api';
import type {
  IncidentClosure,
  IncidentClosureInput,
  IncidentHistoryResponse,
  IncidentLifecycle,
  IncidentDetails, IncidentEvidence,
} from '../types/lifecycle';

/**
 * API client for Milestone 3 Steps 5-6 (incident lifecycle & closure).
 * Reuses the existing apiService for the base URL and JWT, without modifying it.
 */
function headers(json = true): HeadersInit {
  const h: Record<string, string> = json ? { 'Content-Type': 'application/json' } : {};
  const token = apiService.getToken();
  if (token) h['Authorization'] = `Bearer ${token}`;
  return h;
}

function url(incidentId: number, path: string): string {
  return `${apiService.getBaseUrl()}/api/v1/incidents/${incidentId}/${path}/`;
}

function apiError(data: unknown, fallback: string): string {
  if (data && typeof data === 'object') {
    const e = data as Record<string, unknown>;
    if (typeof e.error === 'string') return e.error;
    if (typeof e.detail === 'string') return e.detail;
    const k = Object.keys(e)[0];
    const v = k ? e[k] : undefined;
    if (Array.isArray(v) && typeof v[0] === 'string') return `${k}: ${v[0]}`;
  }
  return fallback;
}

export const lifecycleApi = {
  async getDetails(id: number): Promise<IncidentDetails | null> {
    try { const r = await fetch(url(id, 'details'), { headers: headers() }); return r.ok ? await r.json() : null; } catch { return null; }
  },
  async saveDetails(id: number, input: Pick<IncidentDetails, 'title' | 'location_text'>): Promise<{success: boolean; details?: IncidentDetails; error?: string}> {
    try { const r = await fetch(url(id, 'details'), { method: 'PATCH', headers: headers(), body: JSON.stringify(input) }); const d = await r.json().catch(() => ({})); return r.ok ? {success:true, details:d} : {success:false, error:apiError(d, 'Could not save incident details.')}; } catch { return {success:false, error:'Network error saving incident details.'}; }
  },
  async downloadEvidence(id: number, evidenceId: number, filename: string): Promise<boolean> {
    try { const r = await fetch(url(id, `evidence/${evidenceId}/download`), {headers: headers(false)}); if (!r.ok) return false; const blob = await r.blob(); const objectUrl = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = objectUrl; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(objectUrl); return true; } catch { return false; }
  },
  async getEvidence(id: number): Promise<IncidentEvidence[]> {
    try { const r = await fetch(url(id, 'evidence'), {headers: headers()}); return r.ok ? await r.json() : []; } catch { return []; }
  },
  async uploadEvidence(id: number, file: File): Promise<{success:boolean; evidence?:IncidentEvidence; error?:string}> {
    try { const body = new FormData(); body.append('file', file); const r = await fetch(url(id, 'evidence'), {method:'POST', headers:headers(false), body}); const d = await r.json().catch(() => ({})); return r.ok ? {success:true, evidence:d} : {success:false, error:apiError(d, 'Upload failed.')}; } catch { return {success:false, error:'Network error uploading evidence.'}; }
  },
  async getLifecycle(incidentId: number): Promise<IncidentLifecycle | null> {
    try {
      const res = await fetch(url(incidentId, 'lifecycle'), { headers: headers() });
      if (res.ok) return await res.json();
    } catch (err) {
      console.warn('[lifecycleApi] getLifecycle error:', err);
    }
    return null;
  },

  async getHistory(incidentId: number): Promise<IncidentHistoryResponse | null> {
    try {
      const res = await fetch(url(incidentId, 'history'), { headers: headers() });
      if (res.ok) return await res.json();
    } catch (err) {
      console.warn('[lifecycleApi] getHistory error:', err);
    }
    return null;
  },

  async saveClosure(
    incidentId: number,
    input: IncidentClosureInput
  ): Promise<{ success: boolean; closure?: IncidentClosure; error?: string }> {
    try {
      const res = await fetch(url(incidentId, 'closure'), {
        method: 'PATCH',
        headers: headers(),
        body: JSON.stringify(input),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) return { success: true, closure: data };
      return { success: false, error: apiError(data, 'Failed to save closure notes.') };
    } catch {
      return { success: false, error: 'Network error saving closure notes.' };
    }
  },

  async closeIncident(
    incidentId: number,
    input?: IncidentClosureInput
  ): Promise<{ success: boolean; closure?: IncidentClosure; error?: string }> {
    try {
      const res = await fetch(url(incidentId, 'close'), {
        method: 'POST',
        headers: headers(),
        body: JSON.stringify(input || {}),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) return { success: true, closure: data.closure };
      return { success: false, error: apiError(data, 'Failed to close incident.') };
    } catch {
      return { success: false, error: 'Network error closing incident.' };
    }
  },
};
