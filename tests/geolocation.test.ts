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

// Import service after mocking environment
const { geolocationService } = await import('../src/services/geolocation');

function setNavigator(val: any) {
  Object.defineProperty(globalThis, 'navigator', {
    value: val,
    configurable: true,
    writable: true,
  });
}

describe('Device Geolocation Permission Service', () => {
  it('Test 1: Unsupported browser environment handled gracefully', async () => {
    mockLocalStorage.clear(); mockSessionStorage.clear();
    setNavigator({}); // No geolocation property

    expect(geolocationService.isSupported()).toBe(false);

    const result = await geolocationService.requestDeviceLocation();
    expect(result.outcome).toBe('UNSUPPORTED');
    expect(result.success).toBe(false);
    expect(result.coords).toBeNull();
    expect(result.message).toMatch(/not supported/i);

    const stored = geolocationService.getStoredState();
    expect(stored.isGranted).toBe(false);
  });

  it('Test 2: Permission Granted outcome correctly verifies and stores GPS data', async () => {
    mockLocalStorage.clear(); mockSessionStorage.clear();

    let getCurrentPositionCalled = false;
    let watchPositionCalled = false;

    setNavigator({
      geolocation: {
        getCurrentPosition: (success: Function) => {
          getCurrentPositionCalled = true;
          success({ coords: { latitude: 12.9716, longitude: 77.5946, accuracy: 4.8 }, timestamp: 1729864200000 });
        },
        watchPosition: () => { watchPositionCalled = true; },
      },
    });

    expect(geolocationService.isSupported()).toBe(true);

    const result = await geolocationService.requestDeviceLocation();
    expect(getCurrentPositionCalled).toBe(true);
    expect(watchPositionCalled).toBe(false); // Must NOT continuously track
    expect(result.outcome).toBe('GRANTED');
    expect(result.success).toBe(true);
    expect(result.coords).toBeTruthy();
    expect(result.coords!.latitude).toBe(12.9716);
    expect(result.coords!.longitude).toBe(77.5946);
    expect(result.message).toMatch(/granted/i);

    const stored = geolocationService.getStoredState();
    expect(stored.isGranted).toBe(true);
    expect(stored.coords).not.toBeNull();

    const fallback = geolocationService.getLastKnownCoordinates();
    expect(fallback).toBeTruthy();
    expect(fallback!.latitude).toBe(12.9716);
  });

  it('Test 3: Permission Denied outcome properly leaves checklist incomplete', async () => {
    mockLocalStorage.clear(); mockSessionStorage.clear();

    setNavigator({
      geolocation: {
        getCurrentPosition: (_success: Function, error: Function) => {
          error({ code: 1, message: 'User denied Geolocation' });
        },
      },
    });

    const result = await geolocationService.requestDeviceLocation();
    expect(result.outcome).toBe('DENIED');
    expect(result.success).toBe(false);
    expect(result.coords).toBeNull();
    expect(result.message).toMatch(/denied/i);

    const stored = geolocationService.getStoredState();
    expect(stored.isGranted).toBe(false);
    expect(stored.coords).toBeNull();
  });

  it('Test 4: Position Unavailable outcome handled with explanatory message', async () => {
    mockLocalStorage.clear(); mockSessionStorage.clear();

    setNavigator({
      geolocation: {
        getCurrentPosition: (_success: Function, error: Function) => {
          error({ code: 2, message: 'Position acquisition failed' });
        },
      },
    });

    const result = await geolocationService.requestDeviceLocation();
    expect(result.outcome).toBe('POSITION_UNAVAILABLE');
    expect(result.success).toBe(false);
    expect(result.coords).toBeNull();
    expect(result.message).toMatch(/unavailable/i);

    const stored = geolocationService.getStoredState();
    expect(stored.isGranted).toBe(false);
  });

  it('Test 5: Timeout outcome handled gracefully with retry prompt', async () => {
    mockLocalStorage.clear(); mockSessionStorage.clear();

    setNavigator({
      geolocation: {
        getCurrentPosition: (_success: Function, error: Function) => {
          error({ code: 3, message: 'Timeout expired' });
        },
      },
    });

    const result = await geolocationService.requestDeviceLocation();
    expect(result.outcome).toBe('TIMEOUT');
    expect(result.success).toBe(false);
    expect(result.coords).toBeNull();
    expect(result.message).toMatch(/timed out/i);

    const stored = geolocationService.getStoredState();
    expect(stored.isGranted).toBe(false);
  });

  it('Test 6: Checklist completion conditions rigorously enforced', () => {
    mockLocalStorage.clear(); mockSessionStorage.clear();

    // Case A: denied
    mockLocalStorage.setItem('geo_permission_granted', 'false');
    let state = geolocationService.getStoredState();
    expect(state.isGranted).toBe(false);

    // Case B: granted flag but no coordinates
    mockLocalStorage.setItem('geo_permission_granted', 'true');
    mockLocalStorage.removeItem('geo_last_coords');
    state = geolocationService.getStoredState();
    expect(state.isGranted).toBe(false);

    // Case C: granted with valid coordinates
    mockLocalStorage.setItem('geo_permission_granted', 'true');
    mockLocalStorage.setItem('geo_last_coords', JSON.stringify({
      latitude: 12.9716, longitude: 77.5946, accuracy: 5.0, timestamp: Date.now(),
    }));
    state = geolocationService.getStoredState();
    expect(state.isGranted).toBe(true);
  });
});
