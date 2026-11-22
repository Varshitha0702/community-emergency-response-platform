import { describe, it, expect } from './test_harness';

// Mock storage in Node
class MockStorage implements Storage {
  private store = new Map<string, string>();
  get length(): number { return this.store.size; }
  clear(): void { this.store.clear(); }
  getItem(key: string): string | null { return this.store.get(key) ?? null; }
  key(index: number): string | null { return Array.from(this.store.keys())[index] ?? null; }
  removeItem(key: string): void { this.store.delete(key); }
  setItem(key: string, value: string): void { this.store.set(key, String(value)); }
}

const mockLocalStorage = new MockStorage();
const mockSessionStorage = new MockStorage();

(globalThis as any).window = {};
(globalThis as any).localStorage = mockLocalStorage;
(globalThis as any).sessionStorage = mockSessionStorage;

// Import emergencyAlarm service and safety decision trigger
const { emergencyAlarm, shouldTriggerEmergencySiren } = await import('../src/services/audio');

// Helper mock AudioContext
class MockGainNode {
  gain = {
    value: 1,
    setValueAtTime: (_val: number, _time: number) => {},
    exponentialRampToValueAtTime: (_val: number, _time: number) => {},
  };
  connect(_dest: any) {}
  disconnect() {}
}

class MockOscillatorNode {
  type: OscillatorType = 'sine';
  frequency = { value: 440, setValueAtTime: (_val: number, _time: number) => {} };
  connectedTo: any = null;
  started = false;
  stopped = false;
  connect(dest: any) { this.connectedTo = dest; }
  disconnect() {}
  start() { this.started = true; }
  stop() { this.stopped = true; }
}

class MockAudioContext {
  state: AudioContextState = 'running';
  currentTime = 0;
  destination = {};
  createGain() { return new MockGainNode(); }
  createOscillator() { return new MockOscillatorNode(); }
  async resume() { this.state = 'running'; }
}

describe('Emergency Siren Audio Service', () => {
  it('Test 1: Unsupported browser audio environment handled gracefully', async () => {
    emergencyAlarm.resetContext();
    emergencyAlarm.clearVerification();
    delete (window as any).AudioContext;
    delete (window as any).webkitAudioContext;

    expect(emergencyAlarm.isSupported()).toBe(false);

    const result = await emergencyAlarm.playEmergencySiren(2.0);
    expect(result.success).toBe(false);
    expect(result.outcome).toBe('UNSUPPORTED');
    expect(result.message).toMatch(/not supported/i);
    expect(emergencyAlarm.isSirenVerified()).toBe(false);
  });

  it('Test 2: Autoplay restrictions handled gracefully and checklist completion prevented', async () => {
    emergencyAlarm.resetContext();
    emergencyAlarm.clearVerification();

    class SuspendedAudioContext extends MockAudioContext {
      state: AudioContextState = 'suspended';
      async resume() { throw new Error('Autoplay blocked: user interaction required'); }
    }

    (window as any).AudioContext = SuspendedAudioContext;
    expect(emergencyAlarm.isSupported()).toBe(true);

    const result = await emergencyAlarm.playEmergencySiren(2.0);
    expect(result.success).toBe(false);
    expect(result.outcome).toBe('AUTOPLAY_RESTRICTED');
    expect(result.message).toMatch(/autoplay/i);
    expect(emergencyAlarm.isSirenVerified()).toBe(false);
  });

  it('Test 3: Siren synthesis activates, marks verified, and automatically stops after duration', async () => {
    emergencyAlarm.resetContext();
    emergencyAlarm.clearVerification();
    mockLocalStorage.clear(); mockSessionStorage.clear();

    let autoStopFired = false;
    (window as any).AudioContext = MockAudioContext;

    const unsubscribe = emergencyAlarm.onAutoStop(() => { autoStopFired = true; });

    const result = await emergencyAlarm.playEmergencySiren(0.2); // 200ms short test
    expect(result.success).toBe(true);
    expect(result.outcome).toBe('PLAYING');
    expect(emergencyAlarm.isAlarmPlaying()).toBe(true);
    expect(emergencyAlarm.isSirenVerified()).toBe(true);
    expect(mockLocalStorage.getItem('siren_verified')).toBe('true');

    // Wait for auto-stop (200ms + rampdown cleanup)
    await new Promise((resolve) => setTimeout(resolve, 400));

    expect(emergencyAlarm.isAlarmPlaying()).toBe(false);
    expect(autoStopFired).toBe(true);
    unsubscribe();
  });

  it('Test 4: Manual stop interruption successfully cancels audio', async () => {
    emergencyAlarm.resetContext();
    emergencyAlarm.clearVerification();
    (window as any).AudioContext = MockAudioContext;

    const result = await emergencyAlarm.playEmergencySiren(5.0);
    expect(result.success).toBe(true);
    expect(emergencyAlarm.isAlarmPlaying()).toBe(true);

    emergencyAlarm.stopEmergencySiren(true);
    expect(emergencyAlarm.isAlarmPlaying()).toBe(false);
  });

  it('Test 5: Verification state persistence and checklist integrity validated', () => {
    emergencyAlarm.clearVerification();
    expect(emergencyAlarm.isSirenVerified()).toBe(false);

    const initialDetails = emergencyAlarm.getVerificationDetails();
    expect(initialDetails.verified).toBe(false);
    expect(initialDetails.verifiedAt).toBeNull();

    emergencyAlarm.markVerified();
    expect(emergencyAlarm.isSirenVerified()).toBe(true);
    const details = emergencyAlarm.getVerificationDetails();
    expect(details.verified).toBe(true);
    expect(details.verifiedAt).not.toBeNull();

    emergencyAlarm.clearVerification();
    expect(emergencyAlarm.isSirenVerified()).toBe(false);
  });

  it('Test 6: Never automatically play siren on login or initial dashboard loading', () => {
    const existingIncident = {
      id: 1,
      status: 'OPEN',
      created_at: new Date().toISOString(),
      society: 10,
    };
    const user = { id: 101, primary_role: 'RESIDENT', society: 10 };

    // Initial load: must NEVER trigger siren
    const decision = shouldTriggerEmergencySiren({
      incident: existingIncident,
      currentUser: user,
      isInitialLoad: true,
      knownIncidentIds: new Set(),
      alertedIncidentIds: new Set(),
      silencedIncidentIds: new Set(),
    });

    expect(decision).toBe(false);
  });

  it('Test 7: Ignore resolved, cancelled, dismissed, or stale incidents', () => {
    const user = { id: 101, primary_role: 'RESIDENT', society: 10 };
    const now = Date.now();

    // 1. Resolved incident
    const resolvedIncident = {
      id: 2,
      status: 'RESOLVED',
      created_at: new Date(now - 1000).toISOString(),
      society: 10,
    };
    expect(
      shouldTriggerEmergencySiren({
        incident: resolvedIncident,
        currentUser: user,
        isInitialLoad: false,
        knownIncidentIds: new Set(),
        alertedIncidentIds: new Set(),
        silencedIncidentIds: new Set(),
      })
    ).toBe(false);

    // 2. Stale incident (> 5 minutes old)
    const staleIncident = {
      id: 3,
      status: 'OPEN',
      created_at: new Date(now - 10 * 60 * 1000).toISOString(), // 10 minutes ago
      society: 10,
    };
    expect(
      shouldTriggerEmergencySiren({
        incident: staleIncident,
        currentUser: user,
        isInitialLoad: false,
        knownIncidentIds: new Set(),
        alertedIncidentIds: new Set(),
        silencedIncidentIds: new Set(),
        currentTimeMs: now,
      })
    ).toBe(false);

    // 3. User-silenced or muted incident
    const silencedIncident = {
      id: 4,
      status: 'OPEN',
      created_at: new Date(now - 1000).toISOString(),
      society: 10,
    };
    expect(
      shouldTriggerEmergencySiren({
        incident: silencedIncident,
        currentUser: user,
        isInitialLoad: false,
        knownIncidentIds: new Set(),
        alertedIncidentIds: new Set(),
        silencedIncidentIds: new Set([4]), // Silenced by user
        currentTimeMs: now,
      })
    ).toBe(false);
  });

  it('Test 8: Do not repeatedly play for the same incident or during polling', () => {
    const user = { id: 101, primary_role: 'RESIDENT', society: 10 };
    const now = Date.now();
    const newIncident = {
      id: 5,
      status: 'OPEN',
      created_at: new Date(now - 2000).toISOString(),
      society: 10,
    };

    // First arrival: should trigger
    const firstCheck = shouldTriggerEmergencySiren({
      incident: newIncident,
      currentUser: user,
      isInitialLoad: false,
      knownIncidentIds: new Set(),
      alertedIncidentIds: new Set(),
      silencedIncidentIds: new Set(),
      currentTimeMs: now,
    });
    expect(firstCheck).toBe(true);

    // Subsequent poll / refresh: incident is now in alertedIncidentIds or knownIncidentIds
    const secondCheck = shouldTriggerEmergencySiren({
      incident: newIncident,
      currentUser: user,
      isInitialLoad: false,
      knownIncidentIds: new Set([5]),
      alertedIncidentIds: new Set([5]),
      silencedIncidentIds: new Set(),
      currentTimeMs: now + 10000,
    });
    expect(secondCheck).toBe(false);
  });

  it('Test 9: Scopes emergency audio alerts to relevant society', () => {
    const userInSociety10 = { id: 101, primary_role: 'RESIDENT', society: 10 };
    const now = Date.now();
    const incidentInSociety20 = {
      id: 6,
      status: 'OPEN',
      created_at: new Date(now - 1000).toISOString(),
      society: 20, // Different society
    };

    const decision = shouldTriggerEmergencySiren({
      incident: incidentInSociety20,
      currentUser: userInSociety10,
      isInitialLoad: false,
      knownIncidentIds: new Set(),
      alertedIncidentIds: new Set(),
      silencedIncidentIds: new Set(),
      currentTimeMs: now,
    });
    expect(decision).toBe(false);
  });

  it('Test 10: Genuinely new incoming SOS alert within society triggers siren', () => {
    const userInSociety10 = { id: 101, primary_role: 'RESIDENT', society: 10 };
    const now = Date.now();
    const genuineNewSOS = {
      id: 7,
      status: 'OPEN',
      created_at: new Date(now - 5000).toISOString(), // 5 seconds ago
      society: 10,
    };

    const decision = shouldTriggerEmergencySiren({
      incident: genuineNewSOS,
      currentUser: userInSociety10,
      isInitialLoad: false,
      knownIncidentIds: new Set([1, 2, 3]), // 7 is not known
      alertedIncidentIds: new Set(),
      silencedIncidentIds: new Set(),
      currentTimeMs: now,
    });
    expect(decision).toBe(true);
  });
});
