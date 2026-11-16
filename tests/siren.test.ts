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

// Import emergencyAlarm service
const { emergencyAlarm } = await import('../src/services/audio');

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
});
