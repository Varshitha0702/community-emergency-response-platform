/**
 * Web Audio API synthesizer for high-priority loud emergency siren alerts.
 * Functions without requiring external audio files or third-party codecs.
 * Includes graceful handling for browser autoplay policies, unsupported environments,
 * controlled auto-stop durations, and verified onboarding status tracking.
 */

export type SirenTestOutcome =
  | 'PLAYING'
  | 'STOPPED'
  | 'AUTOPLAY_RESTRICTED'
  | 'UNSUPPORTED'
  | 'PLAYBACK_FAILED';

export interface SirenTestResult {
  success: boolean;
  outcome: SirenTestOutcome;
  message: string;
}

const STORAGE_KEY_VERIFIED = 'siren_verified';
const STORAGE_KEY_TIMESTAMP = 'siren_verified_at';
const LEGACY_STORAGE_KEY = 'alarm_tested';

class EmergencyAlarmService {
  private ctx: AudioContext | null = null;
  private osc: OscillatorNode | null = null;
  private lfo: OscillatorNode | null = null;
  private lfoGain: GainNode | null = null;
  private masterGain: GainNode | null = null;
  private isPlaying: boolean = false;
  private autoStopTimeout: ReturnType<typeof setTimeout> | null = null;
  private autoStopCallbacks: Set<() => void> = new Set();

  /**
   * Check whether Web Audio API is supported in the current environment.
   */
  public isSupported(): boolean {
    return (
      typeof window !== 'undefined' &&
      (typeof window.AudioContext !== 'undefined' ||
        typeof (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext !== 'undefined')
    );
  }

  private init() {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
  }

  public unlockAudio() {
    this.init();
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  /**
   * Resets the internal audio context reference (e.g. when context closes or for testing).
   */
  public resetContext(): void {
    this.stopEmergencySiren(true);
    this.ctx = null;
  }

  /**
   * Checks whether loud emergency siren playback has been verified on this device.
   */
  public isSirenVerified(): boolean {
    if (typeof window === 'undefined') return false;
    try {
      return (
        localStorage.getItem(STORAGE_KEY_VERIFIED) === 'true' ||
        sessionStorage.getItem(STORAGE_KEY_VERIFIED) === 'true' ||
        sessionStorage.getItem(LEGACY_STORAGE_KEY) === 'true'
      );
    } catch {
      return false;
    }
  }

  /**
   * Marks the siren playback as verified in persistent browser storage.
   */
  public markVerified(): void {
    if (typeof window === 'undefined') return;
    try {
      const now = String(Date.now());
      localStorage.setItem(STORAGE_KEY_VERIFIED, 'true');
      localStorage.setItem(STORAGE_KEY_TIMESTAMP, now);
      sessionStorage.setItem(STORAGE_KEY_VERIFIED, 'true');
      sessionStorage.setItem(STORAGE_KEY_TIMESTAMP, now);
      sessionStorage.setItem(LEGACY_STORAGE_KEY, 'true');
    } catch {
      // ignore storage write errors
    }
  }

  /**
   * Clears verified siren status from storage.
   */
  public clearVerification(): void {
    if (typeof window === 'undefined') return;
    try {
      localStorage.removeItem(STORAGE_KEY_VERIFIED);
      localStorage.removeItem(STORAGE_KEY_TIMESTAMP);
      sessionStorage.removeItem(STORAGE_KEY_VERIFIED);
      sessionStorage.removeItem(STORAGE_KEY_TIMESTAMP);
      sessionStorage.removeItem(LEGACY_STORAGE_KEY);
    } catch {}
  }

  /**
   * Retrieves verified timestamp if siren was tested.
   */
  public getVerificationDetails(): { verified: boolean; verifiedAt: number | null } {
    const verified = this.isSirenVerified();
    if (!verified || typeof window === 'undefined') {
      return { verified: false, verifiedAt: null };
    }
    try {
      const ts =
        localStorage.getItem(STORAGE_KEY_TIMESTAMP) ||
        sessionStorage.getItem(STORAGE_KEY_TIMESTAMP);
      return { verified: true, verifiedAt: ts ? Number(ts) : null };
    } catch {
      return { verified, verifiedAt: null };
    }
  }

  /**
   * Plays the loud emergency siren alert synthesizer.
   * If durationSeconds > 0 is provided, automatically stops after the controlled duration.
   * Handles autoplay restrictions and missing audio support gracefully.
   */
  public async playEmergencySiren(durationSeconds: number = 0): Promise<SirenTestResult> {
    if (!this.isSupported()) {
      return {
        success: false,
        outcome: 'UNSUPPORTED',
        message: 'Web Audio API is not supported by your current browser or platform.',
      };
    }

    try {
      this.init();
      if (!this.ctx) {
        return {
          success: false,
          outcome: 'UNSUPPORTED',
          message: 'Unable to initialize Web AudioContext synthesizer.',
        };
      }

      // Resume suspended context (required by modern browser autoplay policies)
      if (this.ctx.state === 'suspended') {
        try {
          await this.ctx.resume();
        } catch {
          return {
            success: false,
            outcome: 'AUTOPLAY_RESTRICTED',
            message: 'Audio playback was blocked by browser autoplay policy. Please click directly to allow sound.',
          };
        }
      }

      if (this.ctx.state === 'suspended') {
        return {
          success: false,
          outcome: 'AUTOPLAY_RESTRICTED',
          message: 'Audio output remains suspended. Please tap the button directly to grant playback permission.',
        };
      }

      // If already playing, stop previous nodes cleanly
      if (this.isPlaying) {
        this.stopEmergencySiren(true);
      }

      // Clear any pending auto-stop timer
      if (this.autoStopTimeout) {
        clearTimeout(this.autoStopTimeout);
        this.autoStopTimeout = null;
      }

      const now = this.ctx.currentTime;
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(0.01, now);
      this.masterGain.gain.exponentialRampToValueAtTime(0.35, now + 0.15);
      this.masterGain.connect(this.ctx.destination);

      // Primary tone oscillator (sawtooth wave at 900Hz)
      this.osc = this.ctx.createOscillator();
      this.osc.type = 'sawtooth';
      this.osc.frequency.setValueAtTime(900, now);

      // LFO frequency warbler (alternates between 750Hz and 1150Hz at 2.8Hz rate)
      this.lfo = this.ctx.createOscillator();
      this.lfo.frequency.setValueAtTime(2.8, now);

      this.lfoGain = this.ctx.createGain();
      this.lfoGain.gain.setValueAtTime(280, now);

      this.lfo.connect(this.lfoGain);
      this.lfoGain.connect(this.osc.frequency);

      this.osc.connect(this.masterGain);

      this.lfo.start();
      this.osc.start();
      this.isPlaying = true;

      // Mark verified in persistent storage upon genuine audio synthesis activation
      this.markVerified();

      // Schedule auto-stop if duration specified
      if (durationSeconds > 0) {
        this.autoStopTimeout = setTimeout(() => {
          this.stopEmergencySiren();
          this.notifyAutoStop();
        }, durationSeconds * 1000);
      }

      return {
        success: true,
        outcome: 'PLAYING',
        message: 'Emergency siren alert test played successfully on this device.',
      };
    } catch (err: any) {
      this.isPlaying = false;
      return {
        success: false,
        outcome: 'PLAYBACK_FAILED',
        message: err?.message || 'Emergency siren audio playback encountered an unexpected error.',
      };
    }
  }

  /**
   * Stops the emergency siren immediately or with smooth ramp-down.
   */
  public stopEmergencySiren(immediate = false) {
    this.isPlaying = false;
    if (this.autoStopTimeout) {
      clearTimeout(this.autoStopTimeout);
      this.autoStopTimeout = null;
    }

    try {
      if (this.masterGain && this.ctx && !immediate) {
        const now = this.ctx.currentTime;
        this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
        this.masterGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
        setTimeout(() => {
          this.cleanupNodes();
        }, 180);
      } else {
        this.cleanupNodes();
      }
    } catch {
      this.cleanupNodes();
    }
  }

  private cleanupNodes() {
    try {
      this.osc?.stop();
      this.osc?.disconnect();
      this.lfo?.stop();
      this.lfo?.disconnect();
      this.masterGain?.disconnect();
    } catch {}
    this.osc = null;
    this.lfo = null;
    this.lfoGain = null;
    this.masterGain = null;
    this.isPlaying = false;
  }

  public isAlarmPlaying(): boolean {
    return this.isPlaying;
  }

  /**
   * Subscribe to auto-stop completion events.
   */
  public onAutoStop(callback: () => void): () => void {
    this.autoStopCallbacks.add(callback);
    return () => {
      this.autoStopCallbacks.delete(callback);
    };
  }

  private notifyAutoStop() {
    this.autoStopCallbacks.forEach((cb) => {
      try {
        cb();
      } catch {}
    });
  }
}

export const emergencyAlarm = new EmergencyAlarmService();

export interface SirenDecisionIncident {
  id: number;
  status: string;
  created_at: string;
  society?: number | null;
}

export interface SirenDecisionUser {
  id: number;
  primary_role?: string;
  society?: number | null;
}

export interface SirenTriggerDecisionParams {
  incident: SirenDecisionIncident;
  currentUser: SirenDecisionUser | null;
  isInitialLoad: boolean;
  knownIncidentIds: Set<number>;
  alertedIncidentIds: Set<number>;
  silencedIncidentIds: Set<number>;
  currentTimeMs?: number;
  maxStaleAgeMs?: number; // defaults to 5 minutes (300,000ms)
}

/**
 * Determines whether a given incident qualifies to trigger an audible emergency siren.
 * Enforces strict safety rules:
 * 1. Never automatically plays on login or initial dashboard loading.
 * 2. Never plays for ordinary notification updates or component re-renders.
 * 3. Never repeatedly plays for the same incident.
 * 4. Ignores resolved, cancelled, dismissed, or stale incidents (> 5 min old).
 * 5. Ensures polling and periodic refreshes do not trigger duplicate playback.
 * 6. Scopes alerts to user society when applicable.
 */
export function shouldTriggerEmergencySiren(params: SirenTriggerDecisionParams): boolean {
  const {
    incident,
    currentUser,
    isInitialLoad,
    knownIncidentIds,
    alertedIncidentIds,
    silencedIncidentIds,
    currentTimeMs = Date.now(),
    maxStaleAgeMs = 5 * 60 * 1000,
  } = params;

  // Rule 1: Never trigger siren on initial app load / login
  if (isInitialLoad) {
    return false;
  }

  // Rule 2: Must be active emergency (OPEN or ACTIVE_RESPONSE), ignore RESOLVED / CANCELLED
  if (incident.status !== 'OPEN' && incident.status !== 'ACTIVE_RESPONSE') {
    return false;
  }

  // Rule 3: Must not be a pre-existing incident known before this live session
  if (knownIncidentIds.has(incident.id)) {
    return false;
  }

  // Rule 4: Must not have already triggered an audible siren in this session
  if (alertedIncidentIds.has(incident.id)) {
    return false;
  }

  // Rule 5: Must not have been silenced or dismissed by the user
  if (silencedIncidentIds.has(incident.id)) {
    return false;
  }

  // Rule 6: Ignore stale incidents older than maxStaleAgeMs
  const createdAtMs = new Date(incident.created_at).getTime();
  if (isNaN(createdAtMs) || currentTimeMs - createdAtMs > maxStaleAgeMs) {
    return false;
  }

  // Rule 7: Scoped to user's society if both incident and user have society specified
  if (currentUser?.society && incident.society && incident.society !== currentUser.society) {
    return false;
  }

  return true;
}

