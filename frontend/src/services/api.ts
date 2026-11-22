import {
  User,
  EmergencyContact,
  Incident,
  NotificationItem,
  NotificationDeliveryJob,
  SOSPayload,
  HealthCheckResponse,
  CommunityAssistanceRequest,
  CommunityHelpCategory,
  GuardianInvitation,
  Society,
  SocietyCreatePayload,
  Block,
  BlockCreatePayload,
  Tower,
  TowerCreatePayload,
  Flat,
  FlatCreatePayload,
  SocietyResident,
  SecurityPersonnel,
  SecurityStaffRegisterPayload,
  GuardianEscalationDetails,
  EscalationEvent,
  VolunteerAvailability,
  IncidentAssignment,
  AssistanceActivity,
  AssistanceStatus,
  IncidentDiscussion,
  ContactCommunicationRecord,
  ResponseUpdateItem,
} from '../types/api';

// In browser, relative URL '' routes through Vite's dev proxy straight to Django on 8000
const DEFAULT_API_BASE =
  (typeof window !== 'undefined' && (window as unknown as { __CUSTOM_API_BASE__?: string }).__CUSTOM_API_BASE__) ||
  (import.meta.env.VITE_API_BASE_URL as string) ||
  '';

// Development Fixtures - Explicitly labeled TEST DATA only
export const TEST_DATA_ACCOUNTS = [
  {
    key: 'resident' as const,
    username: 'resident.test',
    email: 'resident.test@palmmeadows.test',
    phone: '+919811223344',
    password: 'TestPassword123!',
    roleLabel: 'Resident (Unit 402)',
    name: 'Resident [TEST DATA]',
    primary_role: 'RESIDENT' as const,
    badge: 'One-Tap SOS & Checklist',
    description: 'Unit 402, Cardiac medical note, Senior Citizen',
  },
  {
    key: 'guardian' as const,
    username: 'guardian.test',
    email: 'guardian.test@palmmeadows.test',
    phone: '+919123456789',
    password: 'TestPassword123!',
    roleLabel: 'Primary Guardian (Tier 1)',
    name: 'Guardian [TEST DATA]',
    primary_role: 'GUARDIAN' as const,
    badge: 'Ward Emergency Escalation',
    description: 'Linked to Unit 402 resident, receives loud alarm',
  },
  {
    key: 'security' as const,
    username: 'security.test',
    email: 'security.test@palmmeadows.test',
    phone: '+919822033445',
    password: 'TestPassword123!',
    roleLabel: 'Security Desk (Gate 1)',
    name: 'Security Desk [TEST DATA]',
    primary_role: 'SECURITY_STAFF' as const,
    badge: 'Gate Dispatch & Audit',
    description: 'Gate 1, Emergency radio channel 4, Roster duty',
  },
  {
    key: 'volunteer' as const,
    username: 'volunteer.test',
    email: 'volunteer.test@palmmeadows.test',
    phone: '+919845011223',
    password: 'TestPassword123!',
    roleLabel: 'Volunteer Doctor (Unit 101)',
    name: 'Volunteer Doctor [TEST DATA]',
    primary_role: 'VOLUNTEER' as const,
    badge: 'Community Help & BLS Certified',
    description: 'CPR certified doctor, accepts community wellness checks',
  },
  {
    key: 'admin' as const,
    username: 'admin.test',
    email: 'admin.test@palmmeadows.test',
    phone: '+919876543210',
    password: 'TestPassword123!',
    roleLabel: 'Society Administrator',
    name: 'Estate Admin [TEST DATA]',
    primary_role: 'SOCIETY_ADMIN' as const,
    badge: 'Management & Approval',
    description: 'Society manager, roster approvals, escalation config',
  },
];

class EmergencyApiService {
  private baseUrl: string = DEFAULT_API_BASE;
  private token: string | null = null;
  private refreshTokenVal: string | null = null;
  private currentUser: User | null = null;
  private latestEventId: number = 0;
  private refreshPromise: Promise<string | null> | null = null;
  private sseEventSource: EventSource | null = null;
  private sseOnEvent: ((event: { id: number; event_type: string; payload: Record<string, unknown> }) => void) | null = null;
  private eventSubscribers: Set<(event: { id: number; event_type: string; payload: Record<string, unknown> }) => void> = new Set();

  // Rate Limiting & Throttling Backoff State
  private throttleBackoffUntil: number = 0;
  private throttleMessage: string | null = null;
  private throttleListeners: Set<(isThrottled: boolean, waitSec: number) => void> = new Set();

  constructor() {
    if (typeof window !== 'undefined') {
      const storedToken = localStorage.getItem('access_token');
      const storedRefresh = localStorage.getItem('refresh_token');
      if (storedToken) this.token = storedToken;
      if (storedRefresh) this.refreshTokenVal = storedRefresh;
    }
  }

  public isThrottled(): boolean {
    return Date.now() < this.throttleBackoffUntil;
  }

  public getThrottleRemainingSeconds(): number {
    return Math.max(0, Math.ceil((this.throttleBackoffUntil - Date.now()) / 1000));
  }

  public getThrottleMessage(): string | null {
    return this.isThrottled() ? this.throttleMessage : null;
  }

  public resetThrottleBackoff(): void {
    this.throttleBackoffUntil = 0;
    this.throttleMessage = null;
    this.notifyThrottleListeners(false, 0);
  }

  public onThrottleStateChange(listener: (isThrottled: boolean, waitSec: number) => void): () => void {
    this.throttleListeners.add(listener);
    return () => this.throttleListeners.delete(listener);
  }

  private notifyThrottleListeners(isThrottled: boolean, waitSec: number): void {
    this.throttleListeners.forEach((fn) => {
      try {
        fn(isThrottled, waitSec);
      } catch {}
    });
  }

  public handleThrottleResponse(res: Response, fallbackMessage?: string): string {
    if (res.status === 429) {
      const retryAfterHeader = res.headers.get('Retry-After');
      let waitSec = retryAfterHeader ? parseInt(retryAfterHeader, 10) : 60;
      if (isNaN(waitSec) || waitSec <= 0) waitSec = 60;
      this.throttleBackoffUntil = Date.now() + Math.min(waitSec, 86400) * 1000;
      const msg = fallbackMessage || `Request was throttled. Expected available in ${waitSec} seconds.`;
      this.throttleMessage = msg;
      this.notifyThrottleListeners(true, waitSec);
      console.warn(`[API Rate Throttled (429)] ${msg} - Retrying allowed after ${new Date(this.throttleBackoffUntil).toLocaleTimeString()}`);
      return msg;
    }
    return fallbackMessage || 'Request failed';
  }

  public setBaseUrl(url: string) {
    this.baseUrl = url.replace(/\/+$/, '');
  }

  public getBaseUrl(): string {
    return this.baseUrl;
  }

  public getToken(): string | null {
    return this.token;
  }

  public getRefreshToken(): string | null {
    return this.refreshTokenVal;
  }

  public setTokens(accessToken: string | null, refreshToken: string | null) {
    this.token = accessToken;
    this.refreshTokenVal = refreshToken;
    if (typeof window !== 'undefined') {
      if (accessToken) localStorage.setItem('access_token', accessToken);
      else localStorage.removeItem('access_token');

      if (refreshToken) localStorage.setItem('refresh_token', refreshToken);
      else localStorage.removeItem('refresh_token');
    }
  }

  public setToken(token: string | null) {
    this.token = token;
    if (typeof window !== 'undefined') {
      if (token) localStorage.setItem('access_token', token);
      else localStorage.removeItem('access_token');
    }
  }

  public getCurrentUser(): User | null {
    return this.currentUser;
  }

  public setCurrentUser(user: User | null) {
    this.currentUser = user;
    if (typeof window !== 'undefined') {
      if (user) localStorage.setItem('current_user_cache', JSON.stringify(user));
      else localStorage.removeItem('current_user_cache');
    }
  }

  private getAuthHeaders(): HeadersInit {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }
    return headers;
  }

  // --- Reliable JWT Token Refresh with Concurrency Lock & Non-Looping Safety ---
  public async refreshToken(): Promise<string | null> {
    if (this.refreshPromise) {
      return this.refreshPromise;
    }

    const currentRefresh = this.refreshTokenVal || (typeof window !== 'undefined' ? localStorage.getItem('refresh_token') : null);
    if (!currentRefresh) {
      return null;
    }

    this.refreshPromise = (async () => {
      try {
        const res = await fetch(`${this.baseUrl}/api/v1/auth/token/refresh/`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refresh: currentRefresh }),
        });

        if (res.ok) {
          const data = await res.json();
          const newAccess = data.access;
          const newRefresh = data.refresh || currentRefresh;
          this.setTokens(newAccess, newRefresh);
          return newAccess;
        } else {
          // Refresh token invalid or expired: clear credentials cleanly without looping
          this.setTokens(null, null);
          this.setCurrentUser(null);
          return null;
        }
      } catch (err) {
        console.warn('[Auth] Token refresh network error:', err);
        return null;
      } finally {
        this.refreshPromise = null;
      }
    })();

    return this.refreshPromise;
  }

  // --- Fetch Current User Profile ---
  public async getProfile(): Promise<User | null> {
    if (!this.token && typeof window !== 'undefined') {
      this.token = localStorage.getItem('access_token');
      this.refreshTokenVal = localStorage.getItem('refresh_token');
    }

    if (!this.token) {
      return null;
    }

    try {
      let res = await fetch(`${this.baseUrl}/api/v1/auth/me/`, {
        headers: this.getAuthHeaders(),
      });

      if (res.status === 401) {
        const freshToken = await this.refreshToken();
        if (freshToken) {
          res = await fetch(`${this.baseUrl}/api/v1/auth/me/`, {
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${freshToken}`,
            },
          });
        }
      }

      if (res.ok) {
        const user: User = await res.json();
        this.setCurrentUser(user);
        return user;
      }
    } catch (err) {
      console.warn('[API] getProfile failed:', err);
    }
    return null;
  }

  // --- Real Auth Session Initialization ---
  public async initSession(): Promise<User | null> {
    const user = await this.getProfile();
    if (user) {
      return user;
    }

    // Try reading cached user profile if offline
    if (typeof window !== 'undefined') {
      const cached = localStorage.getItem('current_user_cache');
      if (cached) {
        try {
          const parsed = JSON.parse(cached);
          this.currentUser = parsed;
          return parsed;
        } catch {}
      }
    }

    return null;
  }

  // --- Login ---
  public async login(username: string, password: string): Promise<{ success: boolean; error?: string; user?: User }> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/auth/login/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        return {
          success: false,
          error: errorData.detail || errorData.error || 'Invalid credentials. Please verify username and password.',
        };
      }

      const data = await res.json();
      this.setTokens(data.access, data.refresh || null);

      if (data.user) {
        this.setCurrentUser(data.user);
        return { success: true, user: data.user };
      }

      const meRes = await fetch(`${this.baseUrl}/api/v1/auth/me/`, {
        headers: { Authorization: `Bearer ${data.access}` },
      });

      if (meRes.ok) {
        const user: User = await meRes.json();
        this.setCurrentUser(user);
        return { success: true, user };
      }

      return { success: true };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Network error';
      return { success: false, error: `Connection failed: ${msg}. Check server status.` };
    }
  }

  // --- Update Profile ---
  public async updateProfile(data: Partial<User>): Promise<{ success: boolean; error?: string; user?: User }> {
    try {
      let res = await fetch(`${this.baseUrl}/api/v1/auth/me/`, {
        method: 'PATCH',
        headers: this.getAuthHeaders(),
        body: JSON.stringify(data),
      });

      if (res.status === 401) {
        const freshToken = await this.refreshToken();
        if (freshToken) {
          res = await fetch(`${this.baseUrl}/api/v1/auth/me/`, {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${freshToken}`,
            },
            body: JSON.stringify(data),
          });
        }
      }

      if (res.ok) {
        const updatedUser: User = await res.json();
        this.setCurrentUser(updatedUser);
        return { success: true, user: updatedUser };
      }

      const errData = await res.json().catch(() => ({}));
      let errorMsg = 'Failed to update profile.';
      if (typeof errData === 'object' && errData !== null) {
        errorMsg = Object.entries(errData)
          .map(([f, e]) => `${f}: ${Array.isArray(e) ? e.join(', ') : e}`)
          .join(' | ');
      }
      return { success: false, error: errorMsg };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Network error';
      return { success: false, error: `Profile update failed: ${msg}` };
    }
  }

  // --- Register ---
  public async register(userData: {
    username: string;
    email: string;
    password: string;
    first_name: string;
    last_name: string;
    phone_number: string;
    primary_role: User['primary_role'];
    society_id?: number;
    flat_number?: string;
    invitation_token?: string;
  }): Promise<{ success: boolean; error?: string; message?: string; user?: any }> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/auth/register/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(userData),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        let errorMsg = 'Registration failed.';
        if (typeof errorData === 'object' && errorData !== null) {
          errorMsg = Object.entries(errorData)
            .map(([field, errs]) => `${field}: ${Array.isArray(errs) ? errs.join(', ') : errs}`)
            .join(' | ');
        }
        return { success: false, error: errorMsg };
      }

      const data = await res.json().catch(() => ({}));
      // Keep user completely unauthenticated upon registration:
      // Do NOT call this.login(), do NOT save tokens, do NOT set current user
      return {
        success: true,
        message: 'Account created successfully. Please sign in.',
        user: data,
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Network error';
      return { success: false, error: `Registration failed: ${msg}` };
    }
  }

  // --- Firebase Authentication Bridge ---
  public async loginWithFirebase(payload: {
    id_token: string;
    firebase_uid?: string;
    email?: string;
    display_name?: string;
    photo_url?: string;
    role?: User['primary_role'];
    phone_number?: string;
    society_id?: number;
  }): Promise<{ success: boolean; error?: string; user?: User; is_new_user?: boolean }> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/auth/firebase/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        return {
          success: false,
          error: errorData.error || errorData.detail || 'Firebase authentication exchange failed.',
        };
      }

      const data = await res.json();
      if (data.access) {
        this.setTokens(data.access, data.refresh || null);
      }
      if (data.user) {
        this.setCurrentUser(data.user);
        return {
          success: true,
          user: data.user,
          is_new_user: data.is_new_user,
        };
      }

      return { success: true };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Network error';
      return { success: false, error: `Firebase auth bridge failed: ${msg}` };
    }
  }

  // --- Logout ---
  public async logout() {
    this.setTokens(null, null);
    this.setCurrentUser(null);
    if (typeof window !== 'undefined') {
      localStorage.removeItem('access_token');
      localStorage.removeItem('refresh_token');
      localStorage.removeItem('current_user_cache');

      // Milestone 3 PWA Requirement 8: Clear cached private API data on logout
      if ('caches' in window) {
        try {
          const cacheKeys = await caches.keys();
          await Promise.all(
            cacheKeys
              .filter((k) => k.startsWith('cerp-'))
              .map((k) => caches.delete(k))
          );
        } catch (err) {
          console.warn('[PWA] Failed to clear private caches on logout:', err);
        }
      }
    }
    try {
      const { signOutFirebase } = await import('./firebase');
      await signOutFirebase();
    } catch {}
  }

  // --- Password Reset ---
  public async requestPasswordReset(identifier: string): Promise<{ success: boolean; message: string; dev_reset_token?: string; dev_uid?: string; error?: string }> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/auth/password/reset/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: identifier }),
      });
      const data = await res.json();
      if (res.ok) {
        return {
          success: true,
          message: data.message,
          dev_reset_token: data.dev_reset_token,
          dev_uid: data.dev_uid,
        };
      }
      return { success: false, message: data.error || 'Failed to request password reset', error: data.error };
    } catch (err: unknown) {
      return { success: false, message: 'Network error requesting password reset' };
    }
  }

  public async confirmPasswordReset(uid: string, token: string, newPassword: string): Promise<{ success: boolean; message: string; error?: string }> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/auth/password/reset/confirm/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ uid, token, new_password: newPassword }),
      });
      const data = await res.json();
      if (res.ok) {
        return { success: true, message: data.message };
      }
      return { success: false, message: data.error || 'Failed to reset password', error: data.error };
    } catch {
      return { success: false, message: 'Network error confirming password reset' };
    }
  }

  // --- Societies & Hierarchy ---
  public async getSocieties(): Promise<Society[]> {
    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}/api/v1/societies/`);
      if (!res.ok && res.status === 404) {
        res = await fetch(`${this.baseUrl}/api/societies/`);
      }
    } catch (err: unknown) {
      console.warn('[CERP API] Network error fetching societies:', err);
      throw new Error('Unable to connect to residential societies backend. Please verify server is running on port 8000.');
    }

    if (!res.ok) {
      console.warn(`[CERP API] Failed to fetch societies: HTTP ${res.status}`);
      throw new Error(`Failed to load societies from server (HTTP ${res.status}).`);
    }

    const data = await res.json();
    if (Array.isArray(data)) {
      return data;
    }
    if (data && Array.isArray(data.results)) {
      return data.results;
    }
    return [];
  }

  public async createSociety(payload: SocietyCreatePayload): Promise<{
    success: boolean;
    society?: Society;
    error?: string;
  }> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/societies/`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 201) {
        return { success: true, society: data };
      }
      const errorMsg =
        typeof data === 'object'
          ? Object.entries(data)
              .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v}`)
              .join('; ')
          : 'Failed to create society.';
      return { success: false, error: errorMsg || `HTTP ${res.status}` };
    } catch (err) {
      return { success: false, error: 'Network error creating society.' };
    }
  }

  public async getBlocks(societyId?: number): Promise<Block[]> {
    try {
      const url = societyId
        ? `${this.baseUrl}/api/v1/blocks/?society=${societyId}`
        : `${this.baseUrl}/api/v1/blocks/`;
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        return Array.isArray(data) ? data : data.results || [];
      }
    } catch (err) {
      console.warn('[API] getBlocks error:', err);
    }
    return [];
  }

  public async createBlock(payload: BlockCreatePayload): Promise<{
    success: boolean;
    block?: Block;
    error?: string;
  }> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/blocks/`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify(payload),
      });
      if (res.status === 201) {
        const block: Block = await res.json();
        return { success: true, block };
      }
      const data = await res.json().catch(() => ({}));
      const errorMsg =
        typeof data === 'object'
          ? Object.entries(data)
              .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v}`)
              .join('; ')
          : 'Failed to create block.';
      return { success: false, error: errorMsg || `HTTP ${res.status}` };
    } catch (err) {
      return { success: false, error: 'Network error creating block.' };
    }
  }

  public async getTowers(societyId: number, blockId?: number): Promise<Tower[]> {
    try {
      const url = blockId
        ? `${this.baseUrl}/api/v1/towers/?society=${societyId}&block=${blockId}`
        : `${this.baseUrl}/api/v1/towers/?society=${societyId}`;
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        return Array.isArray(data) ? data : data.results || [];
      }
    } catch {}
    return [];
  }

  public async createTower(payload: TowerCreatePayload): Promise<{
    success: boolean;
    tower?: Tower;
    error?: string;
  }> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/towers/`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify(payload),
      });
      if (res.status === 201) {
        const tower: Tower = await res.json();
        return { success: true, tower };
      }
      const data = await res.json().catch(() => ({}));
      const errorMsg =
        typeof data === 'object'
          ? Object.entries(data)
              .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v}`)
              .join('; ')
          : 'Failed to create tower.';
      return { success: false, error: errorMsg || `HTTP ${res.status}` };
    } catch (err) {
      return { success: false, error: 'Network error creating tower.' };
    }
  }

  public async getFlats(
    societyId?: number,
    towerId?: number,
    blockId?: number,
    occupancy?: string
  ): Promise<Flat[]> {
    try {
      const params = new URLSearchParams();
      if (societyId) params.append('society', String(societyId));
      if (towerId) params.append('tower', String(towerId));
      if (blockId) params.append('block', String(blockId));
      if (occupancy) params.append('occupancy_status', occupancy);
      const qs = params.toString();
      const url = qs ? `${this.baseUrl}/api/v1/flats/?${qs}` : `${this.baseUrl}/api/v1/flats/`;
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        return Array.isArray(data) ? data : data.results || [];
      }
    } catch {}
    return [];
  }

  public async createFlat(payload: FlatCreatePayload): Promise<{
    success: boolean;
    flat?: Flat;
    error?: string;
  }> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/flats/`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify(payload),
      });
      if (res.status === 201) {
        const flat: Flat = await res.json();
        return { success: true, flat };
      }
      const data = await res.json().catch(() => ({}));
      const errorMsg =
        typeof data === 'object'
          ? Object.entries(data)
              .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v}`)
              .join('; ')
          : 'Failed to create flat.';
      return { success: false, error: errorMsg || `HTTP ${res.status}` };
    } catch (err) {
      return { success: false, error: 'Network error creating flat.' };
    }
  }

  public async mapResidentToFlat(flatId: number, residentId: number): Promise<{
    success: boolean;
    flat?: Flat;
    error?: string;
  }> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/flats/${flatId}/map_resident/`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({ resident_id: residentId }),
      });
      if (res.ok) {
        const data = await res.json();
        return { success: true, flat: data.flat };
      }
      const data = await res.json().catch(() => ({}));
      return { success: false, error: data.error || data.detail || `HTTP ${res.status}` };
    } catch (err) {
      return { success: false, error: 'Network error mapping resident.' };
    }
  }

  public async unmapResidentFromFlat(flatId: number, residentId: number): Promise<{
    success: boolean;
    flat?: Flat;
    error?: string;
  }> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/flats/${flatId}/unmap_resident/`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({ resident_id: residentId }),
      });
      if (res.ok) {
        const data = await res.json();
        return { success: true, flat: data.flat };
      }
      const data = await res.json().catch(() => ({}));
      return { success: false, error: data.error || data.detail || `HTTP ${res.status}` };
    } catch (err) {
      return { success: false, error: 'Network error unmapping resident.' };
    }
  }

  public async getSocietyResidents(societyId: number): Promise<SocietyResident[]> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/societies/${societyId}/residents/`, {
        headers: this.getAuthHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        return Array.isArray(data) ? data : data.results || [];
      }
    } catch (err) {
      console.warn('[API] getSocietyResidents error:', err);
    }
    return [];
  }

  // --- Security Staff Management ---
  public async getSecurityStaff(societyId?: number): Promise<SecurityPersonnel[]> {
    try {
      const url = societyId
        ? `${this.baseUrl}/api/v1/societies/${societyId}/security_staff/`
        : `${this.baseUrl}/api/v1/auth/security-staff/`;
      const res = await fetch(url, {
        headers: this.getAuthHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        return Array.isArray(data) ? data : data.results || [];
      }
    } catch (err) {
      console.warn('[API] getSecurityStaff error:', err);
    }
    return [];
  }

  public async registerSecurityStaff(payload: SecurityStaffRegisterPayload): Promise<{
    success: boolean;
    staff?: SecurityPersonnel;
    error?: string;
  }> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/auth/security/register/`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 201) {
        return { success: true, staff: data };
      }
      const errorMsg =
        typeof data === 'object'
          ? Object.entries(data)
              .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v}`)
              .join('; ')
          : 'Failed to register security personnel.';
      return { success: false, error: errorMsg || `HTTP ${res.status}` };
    } catch (err) {
      return { success: false, error: 'Network error registering security personnel.' };
    }
  }

  // --- MANAGEMENT-AUTHORIZED SOCIETY ADMIN PROVISIONING ---
  public async registerSocietyAdmin(payload: {
    username: string;
    email: string;
    password: string;
    phone_number: string;
    society_id: number;
    first_name?: string;
    last_name?: string;
    employee_id?: string;
  }): Promise<{
    success: boolean;
    admin?: User;
    error?: string;
  }> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/auth/society-admin-register/`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 201) {
        return { success: true, admin: data };
      }
      const errorMsg =
        typeof data === 'object'
          ? Object.entries(data)
              .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v}`)
              .join('; ')
          : 'Failed to provision society administrator.';
      return { success: false, error: errorMsg || `HTTP ${res.status}` };
    } catch {
      return { success: false, error: 'Network error connecting to management auth service.' };
    }
  }

  // --- ONE-TAP EMERGENCY SOS TRIGGER ---
  public async triggerOneTapSOS(payload?: SOSPayload): Promise<{
    success: boolean;
    incident?: Incident;
    error?: string;
  }> {
    // Milestone 3 PWA Requirement 12: Ensure SOS creation is never queued or cached offline
    if (typeof window !== 'undefined' && !navigator.onLine) {
      return {
        success: false,
        error:
          'Offline Mode: Emergency SOS cannot be dispatched without an active network connection. Please connect to Wi-Fi/cellular or dial emergency services (112 / 100) immediately.',
      };
    }

    const idempotencyKey =
      payload?.idempotency_key || `sos-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const category = payload?.category || 'GENERAL_EMERGENCY';
    const message = payload?.message || '';

    const body = {
      idempotency_key: idempotencyKey,
      category,
      message,
      latitude: payload?.latitude ?? null,
      longitude: payload?.longitude ?? null,
      accuracy_meters: payload?.accuracy_meters ?? null,
    };

    try {
      const res = await fetch(`${this.baseUrl}/api/v1/sos/trigger/`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify(body),
      });

      if (res.ok) {
        const incident: Incident = await res.json();
        return { success: true, incident };
      }

      const errData = await res.json().catch(() => ({}));
      return {
        success: false,
        error: errData.detail || errData.error || `Server responded with status ${res.status}`,
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Network error';
      return { success: false, error: `SOS Dispatch failed: ${msg}. Retry immediately.` };
    }
  }

  public async triggerSOS(payload?: SOSPayload): Promise<{
    success: boolean;
    incident?: Incident;
    error?: string;
  }> {
    return this.triggerOneTapSOS(payload);
  }

  // --- Incidents ---
  public async getIncidents(): Promise<Incident[]> {
    if (this.isThrottled()) {
      return [];
    }
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/incidents/`, {
        headers: this.getAuthHeaders(),
      });
      if (res.status === 429) {
        this.handleThrottleResponse(res);
        return [];
      }
      if (res.ok) {
        const data = await res.json();
        return Array.isArray(data) ? data : data.results || [];
      }
    } catch (err) {
      console.warn('[API] Could not fetch incidents:', err);
    }
    return [];
  }

  public async getIncident(id: number): Promise<Incident | null> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/incidents/${id}/`, {
        headers: this.getAuthHeaders(),
      });
      if (res.status === 429) {
        this.handleThrottleResponse(res);
        return null;
      }
      if (res.ok) {
        return await res.json();
      }
    } catch {}
    return null;
  }

  public async acknowledgeIncident(incidentId: number): Promise<{ success: boolean; incident?: Incident; error?: string }> {
    if (this.isThrottled()) {
      return { success: false, error: this.getThrottleMessage() || `Action throttled. Retry in ${this.getThrottleRemainingSeconds()}s.` };
    }
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/incidents/${incidentId}/acknowledge/`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        return { success: true, incident: data };
      }
      if (res.status === 429) {
        const msg = this.handleThrottleResponse(res, data.detail || data.error);
        return { success: false, error: msg };
      }
      return { success: false, error: data.error || data.detail || 'Failed to acknowledge incident.' };
    } catch (err: unknown) {
      return { success: false, error: 'Network error acknowledging incident.' };
    }
  }

  public async acceptIncident(incidentId: number): Promise<{ success: boolean; error?: string }> {
    if (this.isThrottled()) {
      return { success: false, error: this.getThrottleMessage() || `Action throttled. Retry in ${this.getThrottleRemainingSeconds()}s.` };
    }
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/incidents/${incidentId}/accept/`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
      });
      if (res.ok) {
        return { success: true };
      }
      const data = await res.json().catch(() => ({}));
      if (res.status === 429) {
        const msg = this.handleThrottleResponse(res, data.detail || data.error);
        return { success: false, error: msg };
      }
      return { success: false, error: data.error || data.detail || 'This incident was already accepted by another responder.' };
    } catch (err: unknown) {
      return { success: false, error: 'Network error accepting incident.' };
    }
  }

  public async assignIncident(
    incidentId: number,
    volunteerId: number
  ): Promise<{ success: boolean; incident?: Incident; message?: string; error?: string }> {
    if (this.isThrottled()) {
      return { success: false, error: this.getThrottleMessage() || `Action throttled. Retry in ${this.getThrottleRemainingSeconds()}s.` };
    }
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/incidents/${incidentId}/assign/`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({ volunteer_id: volunteerId }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 429) {
        const msg = this.handleThrottleResponse(res, data.detail || data.error);
        return { success: false, error: msg };
      }
      if (res.ok) {
        return {
          success: true,
          incident: data.incident || data,
          message: data.message || `Incident #${incidentId} successfully assigned.`,
        };
      }
      return {
        success: false,
        error: data.error || data.detail || `Failed to assign incident (HTTP ${res.status}).`,
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Network error';
      return { success: false, error: `Assignment failed: ${msg}. Retry.` };
    }
  }

  public async resolveIncident(incidentId: number, closureNotes: string): Promise<{ success: boolean; error?: string; incident?: Incident }> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/incidents/${incidentId}/resolve/`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({ notes: closureNotes }),
      });
      if (res.ok) {
        const data = await res.json();
        return { success: true, incident: data };
      }
      const err = await res.json().catch(() => ({}));
      return { success: false, error: err.error || 'Failed to resolve incident.' };
    } catch {
      return { success: false, error: 'Network error resolving incident.' };
    }
  }

  // --- Emergency Chat Module (Milestone 3 - Step 3: Anand) ---
  public async getIncidentDiscussions(incidentId: number): Promise<IncidentDiscussion[]> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/incidents/${incidentId}/discussions/`, {
        headers: this.getAuthHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) return data;
        if (data && Array.isArray(data.discussions)) return data.discussions;
      }
    } catch (err) {
      console.warn('[API] getIncidentDiscussions error:', err);
    }
    return [];
  }

  public async addIncidentDiscussion(incidentId: number, message: string): Promise<boolean> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/incidents/${incidentId}/discussions/`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({ message }),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  public async addIncidentUpdate(incidentId: number, message: string): Promise<boolean> {
    return this.addIncidentDiscussion(incidentId, message);
  }

  // --- Contact Communication History (Milestone 3 - Step 4: Anand) ---
  public async getContactCommunicationHistory(): Promise<ContactCommunicationRecord[]> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/auth/contacts/communication-history/`, {
        headers: this.getAuthHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) return data;
        if (data && Array.isArray(data.history)) return data.history;
      }
    } catch (err) {
      console.warn('[API] getContactCommunicationHistory error:', err);
    }
    return [];
  }

  // --- Response Updates (Milestone 3 - Step 4: Anand) ---
  public async getResponseUpdates(incidentId?: number): Promise<ResponseUpdateItem[]> {
    try {
      const url = incidentId
        ? `${this.baseUrl}/api/v1/auth/contacts/response-updates/?incident=${incidentId}`
        : `${this.baseUrl}/api/v1/auth/contacts/response-updates/`;
      const res = await fetch(url, {
        headers: this.getAuthHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) return data;
        if (data && Array.isArray(data.updates)) return data.updates;
      }
    } catch (err) {
      console.warn('[API] getResponseUpdates error:', err);
    }
    return [];
  }

  public async postResponseUpdate(
    message: string,
    incidentId?: number
  ): Promise<{ success: boolean; update?: ResponseUpdateItem; error?: string }> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/auth/contacts/response-updates/`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({
          message,
          ...(incidentId ? { incident_id: incidentId } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        return { success: true, update: data.update };
      }
      return { success: false, error: data.error || 'Failed to broadcast update.' };
    } catch (err: any) {
      console.error('[API] postResponseUpdate error:', err);
      return { success: false, error: err.message || 'Network error while broadcasting update.' };
    }
  }

  // --- Guardian Escalation Workflow (Milestone 3) ---
  public async getGuardianEscalation(incidentId: number): Promise<GuardianEscalationDetails | null> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/incidents/${incidentId}/escalation/`, {
        headers: this.getAuthHeaders(),
      });
      if (res.ok) {
        return await res.json();
      }
    } catch (err) {
      console.warn('[API] getGuardianEscalation error:', err);
    }
    return null;
  }

  public async getEscalationHistory(incidentId: number): Promise<EscalationEvent[]> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/incidents/${incidentId}/escalation/history/`, {
        headers: this.getAuthHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        return Array.isArray(data.events) ? data.events : [];
      }
    } catch (err) {
      console.warn('[API] getEscalationHistory error:', err);
    }
    return [];
  }

  public async guardianRespond(
    incidentId: number,
    notes?: string
  ): Promise<{ success: boolean; message?: string; error?: string }> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/incidents/${incidentId}/escalation/respond/`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({ notes }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        return { success: true, message: data.message };
      }
      return { success: false, error: data.error || data.detail || 'Failed to record guardian response.' };
    } catch (err) {
      return { success: false, error: 'Network error recording guardian response.' };
    }
  }

  public async configureEscalationWindow(
    incidentId: number,
    timeouts: { t1_timeout?: number; t2_timeout?: number }
  ): Promise<{ success: boolean; data?: any; error?: string }> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/incidents/${incidentId}/configure-window/`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify(timeouts),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        return { success: true, data };
      }
      return { success: false, error: data.error || 'Failed to configure response window.' };
    } catch (err) {
      return { success: false, error: 'Network error configuring response window.' };
    }
  }

  // --- Volunteer Availability & Community Assistance (Milestone 3) ---
  public async getVolunteerAvailability(): Promise<VolunteerAvailability | null> {
    if (this.isThrottled()) {
      return null;
    }
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/auth/volunteer/availability/`, {
        headers: this.getAuthHeaders(),
      });
      if (res.status === 429) {
        this.handleThrottleResponse(res);
        return null;
      }
      if (res.ok) {
        return await res.json();
      }
    } catch (err) {
      console.warn('[API] getVolunteerAvailability error:', err);
    }
    return null;
  }

  public async updateVolunteerAvailability(
    status: 'AVAILABLE' | 'BUSY' | 'UNAVAILABLE'
  ): Promise<{ success: boolean; data?: VolunteerAvailability; error?: string }> {
    if (this.isThrottled()) {
      return { success: false, error: this.getThrottleMessage() || `Action throttled. Retry in ${this.getThrottleRemainingSeconds()}s.` };
    }
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/auth/volunteer/availability/`, {
        method: 'PATCH',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({ availability_status: status }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 429) {
        const msg = this.handleThrottleResponse(res, data.detail || data.error);
        return { success: false, error: msg };
      }
      if (res.ok) {
        return { success: true, data };
      }
      return { success: false, error: data.error || data.detail || 'Failed to update availability.' };
    } catch (err) {
      return { success: false, error: 'Network error updating availability.' };
    }
  }

  public async getVolunteers(statusFilter?: 'AVAILABLE' | 'BUSY' | 'UNAVAILABLE'): Promise<VolunteerAvailability[]> {
    if (this.isThrottled()) {
      return [];
    }
    try {
      const url = statusFilter
        ? `${this.baseUrl}/api/v1/auth/volunteers/?status=${statusFilter}`
        : `${this.baseUrl}/api/v1/auth/volunteers/`;
      const res = await fetch(url, {
        headers: this.getAuthHeaders(),
      });
      if (res.status === 429) {
        this.handleThrottleResponse(res);
        return [];
      }
      if (res.ok) {
        const data = await res.json();
        return Array.isArray(data) ? data : data.results || [];
      }
    } catch (err) {
      console.warn('[API] getVolunteers error:', err);
    }
    return [];
  }

  public async getAvailableIncidents(): Promise<Incident[]> {
    if (this.isThrottled()) {
      return [];
    }
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/incidents/available/`, {
        headers: this.getAuthHeaders(),
      });
      if (res.status === 429) {
        this.handleThrottleResponse(res);
        return [];
      }
      if (res.ok) {
        const data = await res.json();
        return Array.isArray(data) ? data : data.results || [];
      }
    } catch (err) {
      console.warn('[API] getAvailableIncidents error:', err);
    }
    return [];
  }

  public async getIncidentAssignments(incidentId: number): Promise<IncidentAssignment[]> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/incidents/${incidentId}/assignments/`, {
        headers: this.getAuthHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        return Array.isArray(data) ? data : data.results || [];
      }
    } catch (err) {
      console.warn('[API] getIncidentAssignments error:', err);
    }
    return [];
  }

  public async rejectIncident(
    incidentId: number,
    reason?: string
  ): Promise<{ success: boolean; message?: string; error?: string }> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/incidents/${incidentId}/reject/`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({ reason }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        return { success: true, message: data.message };
      }
      return { success: false, error: data.error || data.detail || 'Failed to decline assignment.' };
    } catch (err) {
      return { success: false, error: 'Network error declining assignment.' };
    }
  }

  public async updateAssistanceProgress(
    incidentId: number,
    status: AssistanceStatus,
    notes?: string,
    latitude?: number | null,
    longitude?: number | null
  ): Promise<{ success: boolean; activity?: AssistanceActivity; incident?: Incident; incident_status?: string; error?: string }> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/incidents/${incidentId}/assistance-progress/`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({ status, notes, latitude, longitude }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        return { success: true, activity: data.activity, incident: data.incident, incident_status: data.incident?.status || data.incident_status };
      }
      return { success: false, error: data.error || data.detail || 'Failed to update assistance progress.' };
    } catch (err) {
      return { success: false, error: 'Network error updating assistance progress.' };
    }
  }

  public async getAssistanceActivities(incidentId: number): Promise<AssistanceActivity[]> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/incidents/${incidentId}/assistance-activities/`, {
        headers: this.getAuthHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        return Array.isArray(data) ? data : data.results || [];
      }
    } catch (err) {
      console.warn('[API] getAssistanceActivities error:', err);
    }
    return [];
  }

  // --- Community Assistance Requests ---
  public async getCommunityRequests(): Promise<CommunityAssistanceRequest[]> {
    if (this.isThrottled()) {
      return [];
    }
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/community-requests/`, {
        headers: this.getAuthHeaders(),
      });
      if (res.status === 429) {
        this.handleThrottleResponse(res);
        return [];
      }
      if (res.ok) {
        const data = await res.json();
        return Array.isArray(data) ? data : data.results || [];
      }
    } catch {}
    return [];
  }

  public async createCommunityRequest(
    category: CommunityHelpCategory,
    description: string
  ): Promise<{ success: boolean; request?: CommunityAssistanceRequest; error?: string }> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/community-requests/`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({ category, description }),
      });
      if (res.ok) {
        const data = await res.json();
        return { success: true, request: data };
      }
      const err = await res.json().catch(() => ({}));
      return { success: false, error: err.error || err.detail || 'Failed to post request.' };
    } catch (err: unknown) {
      return { success: false, error: 'Network error submitting assistance request.' };
    }
  }

  public async acceptCommunityRequest(requestId: number): Promise<{ success: boolean; error?: string }> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/community-requests/${requestId}/accept/`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
      });
      if (res.ok) {
        return { success: true };
      }
      const err = await res.json().catch(() => ({}));
      return { success: false, error: err.error || 'Failed to accept community request.' };
    } catch {
      return { success: false, error: 'Network error accepting request.' };
    }
  }

  public async completeCommunityRequest(requestId: number, notes: string): Promise<{ success: boolean; error?: string }> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/community-requests/${requestId}/complete/`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({ notes }),
      });
      return { success: res.ok };
    } catch {
      return { success: false, error: 'Network error completing request.' };
    }
  }

  // --- Guardian Invitations ---
  public async getGuardianInvitations(): Promise<GuardianInvitation[]> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/guardian-invitations/`, {
        headers: this.getAuthHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        return Array.isArray(data) ? data : data.results || [];
      }
    } catch {}
    return [];
  }

  public async sendGuardianInvitation(data: {
    guardian_name: string;
    guardian_phone: string;
    guardian_email?: string;
    priority_tier: 'PRIMARY' | 'SECONDARY';
  }): Promise<{ success: boolean; invitation?: GuardianInvitation; error?: string }> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/guardian-invitations/`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify(data),
      });
      if (res.ok) {
        const inv = await res.json();
        return { success: true, invitation: inv };
      }
      const err = await res.json().catch(() => ({}));
      return { success: false, error: err.error || 'Failed to create guardian invitation.' };
    } catch {
      return { success: false, error: 'Network error sending invitation.' };
    }
  }

  public async acceptGuardianInvitation(invitationId: number): Promise<{ success: boolean; error?: string }> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/guardian-invitations/${invitationId}/accept/`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
      });
      if (res.ok) return { success: true };
      const err = await res.json().catch(() => ({}));
      return { success: false, error: err.error || 'Failed to accept invitation.' };
    } catch {
      return { success: false, error: 'Network error accepting invitation.' };
    }
  }

  public async declineGuardianInvitation(invitationId: number): Promise<{ success: boolean; error?: string }> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/guardian-invitations/${invitationId}/decline/`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
      });
      return { success: res.ok };
    } catch {
      return { success: false, error: 'Network error declining invitation.' };
    }
  }

  public async revokeGuardianInvitation(invitationId: number): Promise<{ success: boolean; error?: string }> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/guardian-invitations/${invitationId}/revoke/`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
      });
      if (res.ok) return { success: true };
      const err = await res.json().catch(() => ({}));
      return { success: false, error: err.error || 'Failed to revoke guardian access.' };
    } catch {
      return { success: false, error: 'Network error revoking guardian.' };
    }
  }

  public async acceptGuardianInvitationByToken(token: string): Promise<{ success: boolean; message?: string; error?: string }> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/guardian-invitations/accept-by-token/`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({ token }),
      });
      const data = await res.json();
      if (res.ok) return { success: true, message: data.message };
      return { success: false, error: data.error || 'Invalid or expired invitation token.' };
    } catch {
      return { success: false, error: 'Network error validating token.' };
    }
  }

  // --- Emergency Contacts ---
  public async getEmergencyContacts(): Promise<EmergencyContact[]> {
    if (this.isThrottled()) {
      return [];
    }
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/auth/contacts/`, {
        headers: this.getAuthHeaders(),
      });
      if (res.status === 429) {
        this.handleThrottleResponse(res);
        return [];
      }
      if (res.ok) {
        const data = await res.json();
        return Array.isArray(data) ? data : data.results || [];
      }
    } catch {}
    return [];
  }

  public async addEmergencyContact(contact: {
    name: string;
    relationship: string;
    phone_number: string;
    email?: string;
    priority_tier: 'PRIMARY' | 'SECONDARY' | 'EMERGENCY';
  }): Promise<{ success: boolean; contact?: EmergencyContact; error?: string }> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/auth/contacts/`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify(contact),
      });
      if (res.ok) {
        const data = await res.json();
        return { success: true, contact: data };
      }
      const err = await res.json().catch(() => ({}));
      let errorMsg = 'Failed to create emergency contact.';
      if (typeof err === 'object' && err !== null) {
        if (typeof err.error === 'string') {
          errorMsg = err.error;
        } else if (typeof err.detail === 'string') {
          errorMsg = err.detail;
        } else {
          errorMsg = Object.entries(err)
            .map(([field, msg]) => `${field}: ${Array.isArray(msg) ? msg.join(', ') : msg}`)
            .join(' | ');
        }
      }
      return { success: false, error: errorMsg };
    } catch {
      return { success: false, error: 'Network error adding contact.' };
    }
  }

  public async updateEmergencyContact(
    id: number,
    contact: Partial<EmergencyContact>
  ): Promise<{ success: boolean; contact?: EmergencyContact; error?: string }> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/auth/contacts/${id}/`, {
        method: 'PATCH',
        headers: this.getAuthHeaders(),
        body: JSON.stringify(contact),
      });
      if (res.ok) {
        const data = await res.json();
        return { success: true, contact: data };
      }
      const err = await res.json().catch(() => ({}));
      let errorMsg = 'Failed to update emergency contact.';
      if (typeof err === 'object' && err !== null) {
        if (typeof err.error === 'string') {
          errorMsg = err.error;
        } else if (typeof err.detail === 'string') {
          errorMsg = err.detail;
        } else {
          errorMsg = Object.entries(err)
            .map(([field, msg]) => `${field}: ${Array.isArray(msg) ? msg.join(', ') : msg}`)
            .join(' | ');
        }
      }
      return { success: false, error: errorMsg };
    } catch {
      return { success: false, error: 'Network error updating contact.' };
    }
  }

  public async deleteEmergencyContact(id: number): Promise<{ success: boolean; error?: string }> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/auth/contacts/${id}/`, {
        method: 'DELETE',
        headers: this.getAuthHeaders(),
      });
      if (res.ok) {
        return { success: true };
      }
      const data = await res.json().catch(() => ({}));
      return { success: false, error: data.error || data.detail || 'Failed to delete emergency contact.' };
    } catch {
      return { success: false, error: 'Network error deleting emergency contact.' };
    }
  }

  public async requestContactCode(id: number): Promise<{ success: boolean; dev_mode_code?: string; message: string }> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/auth/contacts/${id}/request_code/`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        return { success: true, dev_mode_code: data.dev_mode_code, message: data.message };
      }
    } catch {}
    return { success: false, message: 'Could not send verification code.' };
  }

  public async verifyContact(id: number, code: string): Promise<{ success: boolean; message: string }> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/auth/contacts/${id}/verify/`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({ code }),
      });
      const data = await res.json();
      if (res.ok) {
        return { success: true, message: data.message };
      }
      return { success: false, message: data.error || 'Verification failed.' };
    } catch {
      return { success: false, message: 'Network error verifying contact.' };
    }
  }

  // --- Notifications ---
  public async getNotifications(): Promise<NotificationItem[]> {
    if (this.isThrottled()) {
      return [];
    }
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/notifications/`, {
        headers: this.getAuthHeaders(),
      });
      if (res.status === 429) {
        this.handleThrottleResponse(res);
        return [];
      }
      if (res.ok) {
        const data = await res.json();
        return Array.isArray(data) ? data : data.results || [];
      }
    } catch {}
    return [];
  }

  public async markNotificationRead(id: number): Promise<void> {
    try {
      await fetch(`${this.baseUrl}/api/v1/notifications/${id}/mark_read/`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
      });
    } catch {}
  }

  // --- Real-Time Cross-Device Event Polling ---
  public async pollEvents(): Promise<{ events: Array<{ id: number; event_type: string; payload: Record<string, unknown> }>; latestId: number }> {
    if (!this.token) return { events: [], latestId: this.latestEventId };
    if (this.isThrottled()) {
      return { events: [], latestId: this.latestEventId };
    }

    try {
      const url = `${this.baseUrl}/api/v1/events/poll/?since_id=${this.latestEventId}`;
      const res = await fetch(url, {
        headers: this.getAuthHeaders(),
      });
      if (res.status === 429) {
        this.handleThrottleResponse(res);
        return { events: [], latestId: this.latestEventId };
      }
      if (res.ok) {
        const data = await res.json();
        if (data.latest_id && data.latest_id > this.latestEventId) {
          this.latestEventId = data.latest_id;
        }
        const events = data.events || [];
        events.forEach((ev: { id: number; event_type: string; payload: Record<string, unknown> }) => {
          this.eventSubscribers.forEach((cb) => {
            try { cb(ev); } catch {}
          });
        });
        return { events, latestId: this.latestEventId };
      }
    } catch {}
    return { events: [], latestId: this.latestEventId };
  }

  // --- Notification Delivery Jobs ---
  public async getNotificationJobs(incidentId?: number): Promise<NotificationDeliveryJob[]> {
    try {
      const url = incidentId
        ? `${this.baseUrl}/api/v1/notification-jobs/?incident=${incidentId}`
        : `${this.baseUrl}/api/v1/notification-jobs/`;
      const res = await fetch(url, { headers: this.getAuthHeaders() });
      if (res.ok) {
        const data = await res.json();
        return Array.isArray(data) ? data : data.results || [];
      }
    } catch (err) {
      console.warn('[API] getNotificationJobs error:', err);
    }
    return [];
  }

  public async acknowledgeDeliveryJob(jobId: number): Promise<{ success: boolean; error?: string }> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/notification-jobs/${jobId}/acknowledge/`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
      });
      if (res.ok) return { success: true };
      const data = await res.json().catch(() => ({}));
      return { success: false, error: data.error || 'Failed to acknowledge delivery job.' };
    } catch {
      return { success: false, error: 'Network error acknowledging delivery job.' };
    }
  }

  public async retryDeliveryJob(jobId: number): Promise<{ success: boolean; data?: NotificationDeliveryJob; error?: string }> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/notification-jobs/${jobId}/retry/`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        return { success: true, data };
      }
      const data = await res.json().catch(() => ({}));
      return { success: false, error: data.error || 'Failed to retry delivery job.' };
    } catch {
      return { success: false, error: 'Network error retrying delivery job.' };
    }
  }

  public async getIncidentNotifications(incidentId: number): Promise<NotificationItem[]> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/incidents/${incidentId}/notifications/`, {
        headers: this.getAuthHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        return Array.isArray(data) ? data : data.results || [];
      }
    } catch {}
    return [];
  }

  // --- Server-Sent Events (SSE) Stream ---
  /**
   * Opens an SSE connection to /api/v1/events/stream/ using the current JWT.
   * Falls back gracefully â€” if the browser blocks EventSource with custom headers,
   * caller should continue using pollEvents() instead.
   *
   * NOTE: EventSource does not support custom Authorization headers natively.
   * We pass the token as a query parameter (supported by the backend's DRF JWT
   * authentication via a TokenFromQuery middleware or query_param auth class).
   * If the backend does not support this, SSE is skipped and polling is used.
   */
  public startSSEStream(
    onEvent: (event: { id: number; event_type: string; payload: Record<string, unknown> }) => void,
    onError?: () => void
  ): boolean {
    if (!this.token) return false;
    // Close any existing SSE connection first
    this.stopSSEStream();

    try {
      // Pass JWT as query param â€” required because EventSource cannot set headers
      const url = `${this.baseUrl}/api/v1/events/stream/?since_id=${this.latestEventId}&token=${encodeURIComponent(this.token)}`;
      const es = new EventSource(url);
      this.sseEventSource = es;
      this.sseOnEvent = onEvent;

      es.onmessage = (e) => {
        try {
          const msg = JSON.parse(e.data);
          if (msg.type === 'EVENT' && msg.event) {
            const ev = msg.event;
            if (ev.id > this.latestEventId) {
              this.latestEventId = ev.id;
            }
            const eventObj = { id: ev.id, event_type: ev.event_type, payload: ev.payload || {} };
            onEvent(eventObj);
            this.eventSubscribers.forEach((cb) => {
              try { cb(eventObj); } catch {}
            });
          }
        } catch { /* ignore malformed SSE messages */ }
      };

      es.onerror = () => {
        // SSE errors are normal on reconnect cycles; only report persistent failures
        if (es.readyState === EventSource.CLOSED) {
          this.stopSSEStream();
          if (onError) onError();
        }
      };

      return true;
    } catch {
      return false;
    }
  }

  public stopSSEStream(): void {
    if (this.sseEventSource) {
      this.sseEventSource.close();
      this.sseEventSource = null;
      this.sseOnEvent = null;
    }
  }

  public isSSEConnected(): boolean {
    return this.sseEventSource !== null && this.sseEventSource.readyState === EventSource.OPEN;
  }

  public isSSEActive(): boolean {
    return this.isSSEConnected();
  }

  public subscribeToEvents(
    callback: (event: { id: number; event_type: string; payload: Record<string, unknown> }) => void
  ): () => void {
    this.eventSubscribers.add(callback);
    return () => {
      this.eventSubscribers.delete(callback);
    };
  }

  // --- Health Check ---
  public async getHealthCheck(): Promise<HealthCheckResponse | null> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/health/`);
      if (res.ok) {
        return await res.json();
      }
    } catch {}
    return null;
  }
}

export const apiService = new EmergencyApiService();
