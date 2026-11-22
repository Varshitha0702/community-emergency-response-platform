export type UserRole =
  | 'RESIDENT'
  | 'GUARDIAN'
  | 'VOLUNTEER'
  | 'SECURITY_STAFF'
  | 'SOCIETY_ADMIN'
  | 'PLATFORM_ADMIN';

export interface ResidentProfile {
  society: number;
  society_name?: string;
  society_details?: { id: number; name: string; code?: string; emergency_desk_phone?: string };
  current_flat?: number;
  flat_details?: Flat;
  flat_display?: string;
  flat_number?: string;
  tower_id?: number;
  tower_name?: string;
  blood_group: string;
  critical_medical_notes: string;
  is_senior_citizen: boolean;
  verified_by_society_admin: boolean;
  primary_guardian?: EmergencyContact | null;
  secondary_guardian?: EmergencyContact | null;
}

export interface GuardianProfile {
  alternative_phone: string;
  preferred_channel: string;
  can_view_medical_info: boolean;
}

export interface StaffProfile {
  society: number;
  society_name?: string;
  staff_role: string;
  employee_id: string;
  shift_type: string;
  is_on_duty: boolean;
  radio_channel: string;
}

export interface VolunteerProfile {
  society: number;
  society_name?: string;
  availability_status?: 'AVAILABLE' | 'BUSY' | 'UNAVAILABLE';
  availability_updated_at?: string;
  is_available: boolean;
  first_aid_certified: boolean;
  cpr_trained: boolean;
  skills_description: string;
  total_incidents_assisted: number;
}

export interface VolunteerAvailability {
  user_id: number;
  username: string;
  full_name: string;
  society: number;
  society_name?: string;
  availability_status: 'AVAILABLE' | 'BUSY' | 'UNAVAILABLE';
  availability_updated_at: string;
  is_available: boolean;
  first_aid_certified: boolean;
  cpr_trained: boolean;
  skills_description?: string;
  total_incidents_assisted: number;
}

export interface User {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  phone_number: string;
  primary_role: UserRole;
  is_phone_verified: boolean;
  is_superuser?: boolean;
  is_staff?: boolean;
  society_name?: string;
  flat_number?: string | null;
  flat_display?: string | null;
  primary_guardian?: EmergencyContact | null;
  secondary_guardian?: EmergencyContact | null;
  resident_profile?: ResidentProfile;
  guardian_profile?: GuardianProfile;
  staff_profile?: StaffProfile;
  volunteer_profile?: VolunteerProfile;
  firebase_uid?: string;
  photo_url?: string;
  auth_provider?: 'google' | 'password';
}

export type PriorityTier = 'PRIMARY' | 'SECONDARY' | 'EMERGENCY';

export interface EmergencyContact {
  id: number;
  name: string;
  relationship: string;
  phone_number: string;
  email?: string;
  priority_tier: PriorityTier;
  tier_display?: string;
  is_verified: boolean;
  verified_at?: string | null;
  created_at: string;
}

export type EmergencyCategory =
  | 'GENERAL_EMERGENCY'
  | 'MEDICAL'
  | 'FALL_ACCIDENT'
  | 'PERSONAL_SAFETY'
  | 'FIRE_HAZARD'
  | 'SECURITY_CONCERN'
  | 'GENERAL_ASSISTANCE';

export interface SOSPayload {
  category?: EmergencyCategory;
  message?: string;
  latitude?: number | null;
  longitude?: number | null;
  accuracy_meters?: number | null;
  idempotency_key?: string;
}

export type IncidentStatus =
  | 'OPEN'
  | 'ACKNOWLEDGED'
  | 'ACCEPTED'
  | 'ACTIVE_RESPONSE'
  | 'ESCALATED'
  | 'RESOLVED'
  | 'CANCELLED';

export type EscalationStage =
  | 'PRIMARY_GUARDIAN'
  | 'SECONDARY_GUARDIAN'
  | 'COMMUNITY_BROADCAST';

export interface IncidentDiscussion {
  id: number;
  incident: number;
  author?: number;
  author_name: string;
  author_role: string;
  author_role_display?: string;
  is_system?: boolean;
  message: string;
  created_at: string;
}

export interface ContactCommunicationRecord {
  id: string;
  type: string;
  target_name: string;
  target_phone: string;
  channel: string;
  title: string;
  message: string;
  status: 'PENDING' | 'SENT' | 'DELIVERED' | 'ACKNOWLEDGED' | 'FAILED' | string;
  incident_id?: number | null;
  timestamp: string;
}

export interface Incident {
  id: number;
  society?: number | null;
  sos_alert_id?: string;
  resident_name: string;
  resident_phone: string;
  flat_display: string;
  society_name: string;
  category: EmergencyCategory;
  category_display: string;
  message: string;
  latitude?: number | null;
  longitude?: number | null;
  accuracy_meters?: number | null;
  status: IncidentStatus;
  status_display: string;
  escalation_stage: EscalationStage;
  stage_display: string;
  assigned_responder?: number | null;
  assigned_responder_id?: number | null;
  responder_name?: string | null;
  responder_role?: string | null;
  acknowledged_at?: string | null;
  resolved_at?: string | null;
  closure_notes?: string;
  discussions: IncidentDiscussion[];
  escalation_level?: number;
  escalation_status?: string;
  response_deadline?: string | null;
  guardian_responded_at?: string | null;
  responding_guardian?: number | null;
  custom_t1_timeout?: number | null;
  custom_t2_timeout?: number | null;
  current_assistance_status?: AssistanceStatus | string;
  assignments?: IncidentAssignment[];
  assistance_activities?: AssistanceActivity[];
  created_at: string;
}

export type AssistanceStatus =
  | 'ACCEPTED'
  | 'ON_THE_WAY'
  | 'ARRIVED'
  | 'ASSISTANCE_IN_PROGRESS'
  | 'COMPLETED';

export interface IncidentAssignment {
  id: number;
  incident: number;
  responder: number;
  responder_name?: string;
  responder_phone?: string;
  responder_role: string;
  responder_role_display?: string;
  status: 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'CANCELLED' | 'COMPLETED';
  status_display?: string;
  assigned_at: string;
  accepted_at?: string | null;
  rejected_at?: string | null;
  rejection_reason?: string;
  notes?: string;
}

export interface AssistanceActivity {
  id: number;
  incident: number;
  assignment?: number | null;
  responder: number;
  responder_name?: string;
  responder_role?: string;
  status: AssistanceStatus;
  status_display?: string;
  notes?: string;
  latitude?: number | null;
  longitude?: number | null;
  created_at: string;
}

export interface EscalationEvent {
  id: number;
  incident: number;
  level: number;
  stage: string;
  event_type: string;
  event_type_display: string;
  target_name?: string;
  target_phone?: string;
  target_user?: number | null;
  target_user_name?: string | null;
  response_deadline?: string | null;
  notes?: string;
  created_at: string;
}

export interface GuardianEscalationDetails {
  incident_id: number;
  escalation_level: number;
  escalation_stage: EscalationStage;
  stage_display: string;
  escalation_status: string;
  incident_status: IncidentStatus;
  response_deadline: string | null;
  seconds_remaining: number;
  is_deadline_expired: boolean;
  guardian_responded_at: string | null;
  responding_guardian: {
    id: number;
    name: string;
    phone: string;
    role: string;
  } | null;
  configured_timeouts: {
    t1_timeout_seconds: number;
    t2_timeout_seconds: number;
    is_custom: boolean;
  };
  primary_guardian: {
    name: string;
    phone: string;
    relationship: string;
    is_verified: boolean;
  } | null;
  secondary_guardian: {
    name: string;
    phone: string;
    relationship: string;
    is_verified: boolean;
  } | null;
  emergency_contacts: Array<{
    name: string;
    phone: string;
    relationship: string;
    is_verified: boolean;
  }>;
  can_respond: boolean;
}

export type CommunityHelpCategory =
  | 'WELLNESS_CHECK'
  | 'MINOR_FALL'
  | 'SECURITY_DESK'
  | 'FIRST_AID'
  | 'MOBILITY_SUPPORT'
  | 'GENERAL_SUPPORT';

export interface CommunityAssistanceRequest {
  id: number;
  resident_name: string;
  resident_phone: string;
  flat_display: string;
  society_name: string;
  category: CommunityHelpCategory;
  category_display: string;
  description: string;
  status: 'OPEN' | 'ACCEPTED' | 'COMPLETED' | 'CANCELLED';
  status_display: string;
  assigned_volunteer_id?: number | null;
  volunteer_name?: string | null;
  accepted_at?: string | null;
  completed_at?: string | null;
  resolution_notes?: string;
  created_at: string;
}

export interface GuardianInvitation {
  id: number;
  resident_name: string;
  guardian_name: string;
  guardian_phone: string;
  guardian_email?: string;
  priority_tier: 'PRIMARY' | 'SECONDARY';
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'REVOKED';
  status_display: string;
  invitation_token?: string;
  created_at: string;
  responded_at?: string | null;
}

export interface Society {
  id: number;
  name: string;
  registration_code: string;
  address_line1?: string;
  address_line2?: string;
  city: string;
  state: string;
  postal_code: string;
  emergency_desk_phone: string;
  latitude?: number | null;
  longitude?: number | null;
  total_blocks?: number;
  total_towers?: number;
  total_flats?: number;
  created_at?: string;
}

export interface SocietyCreatePayload {
  name: string;
  registration_code: string;
  address_line1: string;
  address_line2?: string;
  city: string;
  state: string;
  postal_code: string;
  emergency_desk_phone: string;
  latitude?: number | null;
  longitude?: number | null;
}


export interface Block {
  id: number;
  society: number;
  name: string;
  description?: string;
  towers_count?: number;
  created_at?: string;
}

export interface BlockCreatePayload {
  society: number;
  name: string;
  description?: string;
}

export interface Tower {
  id: number;
  name: string;
  society: number;
  block?: number | null;
  block_name?: string | null;
  floors_count?: number;
  has_elevator?: boolean;
  flats_count?: number;
  created_at?: string;
}

export interface TowerCreatePayload {
  society: number;
  block?: number | null;
  name: string;
  floors_count?: number;
  has_elevator?: boolean;
}
export interface Flat {
  id: number;
  flat_number: string;
  tower: number;
  tower_name?: string;
  society?: number;
  society_name?: string;
  block_id?: number | null;
  block_name?: string | null;
  floor?: number;
  intercom_number?: string;
  occupancy_status?: 'OCCUPIED' | 'VACANT' | 'UNDER_MAINTENANCE' | string;
  residents_count?: number;
  created_at?: string;
  updated_at?: string;
}

export interface FlatCreatePayload {
  society?: number;
  tower: number;
  flat_number: string;
  floor?: number;
  intercom_number?: string;
  occupancy_status?: 'OCCUPIED' | 'VACANT' | 'UNDER_MAINTENANCE' | string;
}

export interface SocietyResident {
  id: number;
  username: string;
  email: string;
  phone_number: string;
  first_name: string;
  last_name: string;
  role: string;
  flat_id: number | null;
  flat_number: string | null;
  tower_name: string | null;
  unit_display: string;
  verified: boolean;
  blood_group?: string;
  critical_medical_notes?: string;
  is_senior_citizen?: boolean;
  created_at?: string;
}

export type StaffRole =
  | 'SECURITY_GUARD'
  | 'SECURITY_SUPERVISOR'
  | 'FACILITY_MANAGER'
  | 'SOCIETY_ADMIN';

export type ShiftType = 'DAY' | 'NIGHT' | 'GENERAL' | 'ROTATIONAL';

export interface SecurityPersonnel {
  id: number;
  username: string;
  email: string;
  phone_number: string;
  first_name: string;
  last_name: string;
  role: string;
  staff_role: StaffRole;
  staff_role_display: string;
  employee_id: string;
  shift_type: ShiftType;
  shift_type_display: string;
  is_on_duty: boolean;
  radio_channel?: string | null;
  society?: number;
  created_at?: string;
}

export interface SecurityStaffRegisterPayload {
  username: string;
  email: string;
  password: string;
  first_name?: string;
  last_name?: string;
  phone_number: string;
  society_id?: number;
  staff_role?: 'SECURITY_GUARD' | 'SECURITY_SUPERVISOR' | 'FACILITY_MANAGER';
  employee_id: string;
  shift_type?: ShiftType;
  radio_channel?: string;
  is_on_duty?: boolean;
}

export interface NotificationItem {
  id: number;
  title: string;
  body: string;
  channel: string;
  is_read: boolean;
  created_at: string;
  incident_id?: number | null;
}

export type DeliveryChannel = 'IN_APP' | 'WEB_PUSH' | 'FCM' | 'APNS' | 'SMS' | 'EMAIL';
export type DeliveryStatus = 'PENDING' | 'SENT' | 'DELIVERED' | 'ACKNOWLEDGED' | 'FAILED';

export interface NotificationDeliveryJob {
  id: number;
  notification: number;
  recipient: number;
  incident?: number | null;
  channel: DeliveryChannel;
  channel_display: string;
  status: DeliveryStatus;
  status_display: string;
  provider_name: string;
  provider_message_id: string;
  retry_count: number;
  sent_at?: string | null;
  delivered_at?: string | null;
  acknowledged_at?: string | null;
  failed_at?: string | null;
  error_message?: string;
  created_at: string;
}

export interface SystemEvent {
  id: number;
  event_type: string;
  event_type_display: string;
  society?: number | null;
  incident?: number | null;
  community_request?: number | null;
  payload: Record<string, unknown>;
  created_at: string;
}

export interface DatabaseHealth {
  status: 'connected' | 'disconnected' | 'error';
  vendor: string;
  database_name: string;
  latency_ms?: number | null;
  server_version?: string | null;
  error?: string | null;
}

export interface ResponseUpdateItem {
  id: number | string;
  incident_id?: number | null;
  author_name: string;
  author_role: string;
  author_role_display?: string;
  message: string;
  created_at: string;
}

export interface HealthCheckResponse {
  status: 'healthy' | 'degraded' | 'unhealthy';
  platform: string;
  version: string;
  timestamp: string;
  environment: string;
  database: DatabaseHealth;
  services: {
    rest_framework: string;
    celery_broker: string;
    notification_dispatcher: string;
    escalation_scheduler: string;
    [key: string]: string;
  };
}
