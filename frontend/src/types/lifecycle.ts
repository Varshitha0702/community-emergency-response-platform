// Types for Milestone 3 Steps 5-6 (incident lifecycle & closure). Kept separate from types/api.ts.

// --- Incident Lifecycle & Closure (Milestone 3, Steps 5-6) ---

export type LifecyclePhaseKey = 'OPEN' | 'ACTIVE_RESPONSE' | 'ESCALATED' | 'RESOLVED' | 'CLOSED';

export interface LifecyclePhase {
  key: LifecyclePhaseKey;
  label: string;
  reached: boolean;
  current: boolean;
  reached_at?: string | null;
  optional: boolean;
}

export interface IncidentLifecycle {
  incident_id: number;
  status: string;
  status_display: string;
  current_phase: LifecyclePhaseKey | 'CANCELLED';
  escalation_stage: string;
  is_terminal: boolean;
  allowed_transitions: string[];
  phases: LifecyclePhase[];
  can_close: boolean;
}

export interface IncidentHistoryEntry {
  id: number;
  incident: number;
  from_status: string;
  from_status_display: string;
  to_status: string;
  to_status_display: string;
  from_stage: string;
  to_stage: string;
  changed_by?: number | null;
  changed_by_name: string;
  notes: string;
  created_at: string;
}

export type ResolutionType =
  | 'RESOLVED_ON_SITE'
  | 'MEDICAL_TRANSFER'
  | 'REFERRED_TO_AUTHORITIES'
  | 'FALSE_ALARM'
  | 'RESIDENT_SAFE'
  | 'OTHER';

export type ResidentCondition = 'SAFE' | 'TREATED_ON_SITE' | 'HOSPITALIZED' | 'UNKNOWN';

export interface IncidentClosure {
  id: number;
  incident: number;
  resolution_type: ResolutionType;
  resolution_type_display: string;
  resident_condition: ResidentCondition;
  resident_condition_display: string;
  resolution_summary: string;
  actions_taken: string;
  closure_notes: string;
  follow_up_required: boolean;
  follow_up_notes: string;
  resolved_by?: number | null;
  resolved_by_name?: string | null;
  resolved_at?: string | null;
  closed_by?: number | null;
  closed_by_name?: string | null;
  closed_at?: string | null;
  final_status: string;
  is_final: boolean;
  created_at: string;
  updated_at: string;
}

export type IncidentClosureInput = Partial<
  Pick<
    IncidentClosure,
    | 'resolution_type'
    | 'resident_condition'
    | 'resolution_summary'
    | 'actions_taken'
    | 'closure_notes'
    | 'follow_up_required'
    | 'follow_up_notes'
  >
>;

export interface IncidentHistoryResponse {
  incident_id: number;
  status: string;
  count: number;
  history: IncidentHistoryEntry[];
  closure: IncidentClosure | null;
}


export interface IncidentDetails {
  id: number; incident: number; title: string; location_text: string;
  updated_by?: number | null; updated_by_name?: string | null; created_at: string; updated_at: string;
}
export interface IncidentEvidence {
  id: number; incident: number; download_url: string; original_name: string; content_type: string;
  uploaded_by?: number | null; uploaded_by_name?: string | null; uploaded_at: string;
}
