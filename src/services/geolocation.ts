export type GeolocationOutcome =
  | 'GRANTED'
  | 'DENIED'
  | 'POSITION_UNAVAILABLE'
  | 'TIMEOUT'
  | 'UNSUPPORTED'
  | 'IDLE';

export interface CoordinatesData {
  latitude: number;
  longitude: number;
  accuracy: number;
  timestamp: number;
}

export interface GeolocationState {
  isGranted: boolean;
  outcome: GeolocationOutcome;
  coords: CoordinatesData | null;
  statusMessage: string;
  lastUpdated: number | null;
}

export interface GeolocationResult {
  outcome: GeolocationOutcome;
  success: boolean;
  message: string;
  coords: CoordinatesData | null;
}

const STORAGE_KEY_GRANTED = 'geo_permission_granted';
const STORAGE_KEY_OUTCOME = 'geo_permission_outcome';
const STORAGE_KEY_COORDS = 'geo_last_coords';
const STORAGE_KEY_MESSAGE = 'geo_status_message';
const STORAGE_KEY_TIMESTAMP = 'geo_last_updated';

// Legacy keys for backwards-compatibility
const LEGACY_STORAGE_KEY = 'geo_granted';

class GeolocationService {
  /**
   * Check whether the browser environment supports the W3C Geolocation API.
   */
  public isSupported(): boolean {
    return (
      typeof window !== 'undefined' &&
      typeof navigator !== 'undefined' &&
      'geolocation' in navigator &&
      typeof navigator.geolocation?.getCurrentPosition === 'function'
    );
  }

  /**
   * Query current permissions status via Permissions API if available.
   */
  public async queryPermissionStatus(): Promise<'granted' | 'denied' | 'prompt' | 'unsupported'> {
    if (typeof navigator !== 'undefined' && 'permissions' in navigator && navigator.permissions?.query) {
      try {
        const status = await navigator.permissions.query({ name: 'geolocation' as PermissionName });
        return status.state;
      } catch {
        // Some browsers do not support querying 'geolocation'
      }
    }
    return 'unsupported';
  }

  /**
   * Retrieve the current stored geolocation state from browser storage.
   */
  public getStoredState(): GeolocationState {
    if (typeof window === 'undefined') {
      return {
        isGranted: false,
        outcome: 'IDLE',
        coords: null,
        statusMessage: 'Geolocation not initialized.',
        lastUpdated: null,
      };
    }

    try {
      const isGrantedVal =
        localStorage.getItem(STORAGE_KEY_GRANTED) === 'true' ||
        sessionStorage.getItem(STORAGE_KEY_GRANTED) === 'true' ||
        sessionStorage.getItem(LEGACY_STORAGE_KEY) === 'true';

      const outcome = (
        localStorage.getItem(STORAGE_KEY_OUTCOME) ||
        sessionStorage.getItem(STORAGE_KEY_OUTCOME) ||
        (isGrantedVal ? 'GRANTED' : 'IDLE')
      ) as GeolocationOutcome;

      const rawCoords =
        localStorage.getItem(STORAGE_KEY_COORDS) ||
        sessionStorage.getItem(STORAGE_KEY_COORDS);

      let coords: CoordinatesData | null = null;
      if (rawCoords) {
        try {
          const parsed = JSON.parse(rawCoords);
          if (
            typeof parsed.latitude === 'number' &&
            !isNaN(parsed.latitude) &&
            typeof parsed.longitude === 'number' &&
            !isNaN(parsed.longitude)
          ) {
            coords = parsed;
          }
        } catch {
          coords = null;
        }
      }

      const statusMessage =
        localStorage.getItem(STORAGE_KEY_MESSAGE) ||
        sessionStorage.getItem(STORAGE_KEY_MESSAGE) ||
        (isGrantedVal && coords
          ? `Device location active (±${Math.round(coords.accuracy || 10)}m accuracy).`
          : 'Location access not yet verified.');

      const rawTime =
        localStorage.getItem(STORAGE_KEY_TIMESTAMP) ||
        sessionStorage.getItem(STORAGE_KEY_TIMESTAMP);
      const lastUpdated = rawTime ? Number(rawTime) : null;

      // Rule: Mark granted only if genuinely verified with valid coordinates
      const genuinelyGranted = isGrantedVal && coords !== null;

      return {
        isGranted: genuinelyGranted,
        outcome,
        coords,
        statusMessage,
        lastUpdated,
      };
    } catch {
      return {
        isGranted: false,
        outcome: 'IDLE',
        coords: null,
        statusMessage: 'Unable to read stored location state.',
        lastUpdated: null,
      };
    }
  }

  /**
   * Explicitly requests the resident's device location using the Geolocation API.
   * Handles all outcomes: GRANTED, DENIED, POSITION_UNAVAILABLE, TIMEOUT, UNSUPPORTED.
   * Does NOT continuously track - performs a single on-demand getCurrentPosition call.
   */
  public async requestDeviceLocation(options?: PositionOptions): Promise<GeolocationResult> {
    if (!this.isSupported()) {
      const message = 'Geolocation is not supported by your current browser or device platform.';
      this.persistState('UNSUPPORTED', false, null, message);
      return {
        outcome: 'UNSUPPORTED',
        success: false,
        message,
        coords: null,
      };
    }

    const posOptions: PositionOptions = {
      enableHighAccuracy: true,
      timeout: options?.timeout ?? 8000,
      maximumAge: options?.maximumAge ?? 0,
    };

    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = Number(pos.coords.latitude.toFixed(6));
          const lng = Number(pos.coords.longitude.toFixed(6));
          const acc = Number(pos.coords.accuracy.toFixed(1));
          const ts = pos.timestamp || Date.now();

          const coords: CoordinatesData = {
            latitude: lat,
            longitude: lng,
            accuracy: acc,
            timestamp: ts,
          };

          const message = `Device location access granted and verified successfully. GPS: ${lat.toFixed(4)}, ${lng.toFixed(4)} (±${Math.round(acc)}m accuracy). Ready for emergency responder routing.`;

          this.persistState('GRANTED', true, coords, message);

          resolve({
            outcome: 'GRANTED',
            success: true,
            message,
            coords,
          });
        },
        (err) => {
          let outcome: GeolocationOutcome;
          let message: string;

          switch (err.code) {
            case 1: // GeolocationPositionError.PERMISSION_DENIED
              outcome = 'DENIED';
              message =
                'Location access was denied. Please allow location permissions in your browser or device settings to enable rapid GPS dispatch.';
              break;
            case 2: // GeolocationPositionError.POSITION_UNAVAILABLE
              outcome = 'POSITION_UNAVAILABLE';
              message =
                'Device location information is currently unavailable. Please verify that device location services (GPS) are enabled and retry.';
              break;
            case 3: // GeolocationPositionError.TIMEOUT
              outcome = 'TIMEOUT';
              message =
                'Location acquisition timed out. Please check your network/GPS connection and try again.';
              break;
            default:
              outcome = 'POSITION_UNAVAILABLE';
              message = err.message || 'An unexpected error occurred while retrieving device location.';
          }

          this.persistState(outcome, false, null, message);

          resolve({
            outcome,
            success: false,
            message,
            coords: null,
          });
        },
        posOptions
      );
    });
  }

  /**
   * Returns recent last-known coordinates for emergency SOS dispatch fallback.
   * Validates freshness (default 24h) and coordinate sanity.
   */
  public getLastKnownCoordinates(maxAgeMs = 86400000): CoordinatesData | null {
    const state = this.getStoredState();
    if (!state.isGranted || !state.coords) return null;

    if (state.lastUpdated && Date.now() - state.lastUpdated > maxAgeMs) {
      return null;
    }

    return state.coords;
  }

  /**
   * Resets stored geolocation permission and coordinates.
   */
  public clearStoredState(): void {
    if (typeof window === 'undefined') return;
    try {
      localStorage.removeItem(STORAGE_KEY_GRANTED);
      localStorage.removeItem(STORAGE_KEY_OUTCOME);
      localStorage.removeItem(STORAGE_KEY_COORDS);
      localStorage.removeItem(STORAGE_KEY_MESSAGE);
      localStorage.removeItem(STORAGE_KEY_TIMESTAMP);
      sessionStorage.removeItem(STORAGE_KEY_GRANTED);
      sessionStorage.removeItem(STORAGE_KEY_OUTCOME);
      sessionStorage.removeItem(STORAGE_KEY_COORDS);
      sessionStorage.removeItem(STORAGE_KEY_MESSAGE);
      sessionStorage.removeItem(STORAGE_KEY_TIMESTAMP);
      sessionStorage.removeItem(LEGACY_STORAGE_KEY);
    } catch {
      // ignore storage access errors
    }
  }

  private persistState(
    outcome: GeolocationOutcome,
    isGranted: boolean,
    coords: CoordinatesData | null,
    message: string
  ): void {
    if (typeof window === 'undefined') return;
    const now = Date.now();

    try {
      if (isGranted && coords) {
        localStorage.setItem(STORAGE_KEY_GRANTED, 'true');
        localStorage.setItem(STORAGE_KEY_OUTCOME, outcome);
        localStorage.setItem(STORAGE_KEY_COORDS, JSON.stringify(coords));
        localStorage.setItem(STORAGE_KEY_MESSAGE, message);
        localStorage.setItem(STORAGE_KEY_TIMESTAMP, String(now));

        sessionStorage.setItem(STORAGE_KEY_GRANTED, 'true');
        sessionStorage.setItem(STORAGE_KEY_OUTCOME, outcome);
        sessionStorage.setItem(STORAGE_KEY_COORDS, JSON.stringify(coords));
        sessionStorage.setItem(STORAGE_KEY_MESSAGE, message);
        sessionStorage.setItem(STORAGE_KEY_TIMESTAMP, String(now));
        sessionStorage.setItem(LEGACY_STORAGE_KEY, 'true');
      } else {
        localStorage.setItem(STORAGE_KEY_GRANTED, 'false');
        localStorage.setItem(STORAGE_KEY_OUTCOME, outcome);
        localStorage.removeItem(STORAGE_KEY_COORDS);
        localStorage.setItem(STORAGE_KEY_MESSAGE, message);
        localStorage.setItem(STORAGE_KEY_TIMESTAMP, String(now));

        sessionStorage.setItem(STORAGE_KEY_GRANTED, 'false');
        sessionStorage.setItem(STORAGE_KEY_OUTCOME, outcome);
        sessionStorage.removeItem(STORAGE_KEY_COORDS);
        sessionStorage.setItem(STORAGE_KEY_MESSAGE, message);
        sessionStorage.setItem(STORAGE_KEY_TIMESTAMP, String(now));
        sessionStorage.removeItem(LEGACY_STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }
}

export const geolocationService = new GeolocationService();
