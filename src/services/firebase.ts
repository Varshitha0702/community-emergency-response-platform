import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut as fbSignOut,
  onAuthStateChanged,
  User as FirebaseUser,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  collection,
  setDoc,
  updateDoc,
  onSnapshot,
  query,
  where,
  orderBy,
  limit,
  getDocFromServer,
  Timestamp,
  serverTimestamp,
  Unsubscribe,
} from 'firebase/firestore';
// Firebase applet config is optional. Keep it out of the static import graph so
// local development works when the private/generated JSON file is not supplied.
// Add the public Firebase web settings to the root .env.local when Firebase is used.
const rawFirebaseConfig: {
  apiKey?: string;
  authDomain?: string;
  projectId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId?: string;
  measurementId?: string;
  firestoreDatabaseId?: string;
  oAuthClientId?: string;
} = {};

// Read optional Firebase web configuration from Vite environment variables.
const env = typeof import.meta !== 'undefined' && import.meta.env ? (import.meta.env as Record<string, string | undefined>) : {};

const resolvedProjectId =
  env.VITE_FIREBASE_PROJECT_ID ||
  rawFirebaseConfig.projectId ||
  'community-emergency-resp-c87e5';

export const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY || rawFirebaseConfig.apiKey || '',
  authDomain:
    env.VITE_FIREBASE_AUTH_DOMAIN ||
    rawFirebaseConfig.authDomain ||
    (resolvedProjectId ? `${resolvedProjectId}.firebaseapp.com` : ''),
  projectId: resolvedProjectId,
  storageBucket:
    env.VITE_FIREBASE_STORAGE_BUCKET ||
    rawFirebaseConfig.storageBucket ||
    (resolvedProjectId ? `${resolvedProjectId}.firebasestorage.app` : ''),
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || rawFirebaseConfig.messagingSenderId || '',
  appId: env.VITE_FIREBASE_APP_ID || rawFirebaseConfig.appId || '',
  measurementId: env.VITE_FIREBASE_MEASUREMENT_ID || rawFirebaseConfig.measurementId || 'G-YFQJCWBPHQ',
  firestoreDatabaseId: env.VITE_FIREBASE_FIRESTORE_DATABASE_ID || rawFirebaseConfig.firestoreDatabaseId || '',
  oAuthClientId: env.VITE_FIREBASE_OAUTH_CLIENT_ID || (rawFirebaseConfig as { oAuthClientId?: string }).oAuthClientId || '',
};

// Safe initialization of Firebase App to prevent crashes from blocking Django auth
function initFirebaseApp() {
  try {
    if (getApps().length > 0) {
      return getApp();
    }
    return initializeApp(firebaseConfig);
  } catch (err) {
    console.warn('[Firebase] App initialization warning:', err);
    try {
      return initializeApp({
        apiKey: firebaseConfig.apiKey || 'dev-dummy-key',
        projectId: firebaseConfig.projectId || 'community-emergency-resp-c87e5',
      });
    } catch {
      return getApps()[0];
    }
  }
}

export const app = initFirebaseApp();

// Safe initialization of Firebase Authentication
function initFirebaseAuth() {
  try {
    if (!app) return null as unknown as ReturnType<typeof getAuth>;
    return getAuth(app);
  } catch (err) {
    console.warn('[Firebase] Auth initialization warning:', err);
    return null as unknown as ReturnType<typeof getAuth>;
  }
}

export const auth = initFirebaseAuth();
export const googleAuthProvider = new GoogleAuthProvider();
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });

// Safe initialization of Firestore targeting custom database ID if specified
function initFirestore() {
  try {
    if (!app) return null as unknown as ReturnType<typeof getFirestore>;
    return firebaseConfig.firestoreDatabaseId
      ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
      : getFirestore(app);
  } catch (err) {
    console.warn('[Firebase] Firestore initialization warning:', err);
    return null as unknown as ReturnType<typeof getFirestore>;
  }
}

export const db = initFirestore();

export interface FirestoreEmergencyAlert {
  id?: string;
  incident_id: number;
  resident_id?: number;
  resident_name: string;
  flat_display?: string;
  category: string;
  message?: string;
  status: 'OPEN' | 'ACTIVE_RESPONSE' | 'RESOLVED';
  responder_name?: string;
  responder_role?: string;
  sound_alarm: boolean;
  latitude?: number | null;
  longitude?: number | null;
  created_at: string;
  updated_at?: string;
}

// Generate stable client device ID
export const getDeviceId = (): string => {
  if (typeof window === 'undefined') return 'server';
  let deviceId = localStorage.getItem('resq_device_id');
  if (!deviceId) {
    deviceId = `dev-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 8)}`;
    localStorage.setItem('resq_device_id', deviceId);
  }
  return deviceId;
};

// Validate connection on boot as mandated by Firebase skill
export async function validateFirestoreConnection(): Promise<boolean> {
  try {
    if (!db || !firebaseConfig.apiKey || !firebaseConfig.projectId) {
      return false;
    }
    // Attempt getDocFromServer to verify online status
    await getDocFromServer(doc(db, 'emergency_alerts', 'connection_health_check'));
    return true;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('the client is offline')) {
      console.warn('[Firebase] Client is offline or Firestore config check required:', msg);
      return false;
    }
    // Document missing or permission check is still a valid connection
    return true;
  }
}

/**
 * Broadcast an emergency alert to Firestore for instant sub-second cross-device sounding
 */
export async function broadcastAlertToFirestore(alert: FirestoreEmergencyAlert): Promise<string> {
  if (!db) {
    console.warn('[Firebase] Firestore not initialized; skipping broadcast.');
    return '';
  }
  const alertId = `sos_${alert.incident_id}`;
  const alertRef = doc(db, 'emergency_alerts', alertId);

  const payload = {
    incident_id: alert.incident_id,
    resident_id: alert.resident_id ?? 0,
    resident_name: alert.resident_name || 'Resident',
    flat_display: alert.flat_display || 'Community Unit',
    category: alert.category || 'GENERAL_EMERGENCY',
    message: alert.message || '',
    status: alert.status || 'OPEN',
    responder_name: alert.responder_name || '',
    responder_role: alert.responder_role || '',
    sound_alarm: alert.sound_alarm !== false,
    latitude: alert.latitude ?? null,
    longitude: alert.longitude ?? null,
    created_at: alert.created_at || new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  await setDoc(alertRef, payload, { merge: true });

  // Record this device's sounding status in the subcollection
  try {
    const deviceId = getDeviceId();
    const soundingRef = doc(db, 'emergency_alerts', alertId, 'soundings', deviceId);
    await setDoc(soundingRef, {
      alert_id: alertId,
      device_id: deviceId,
      user_name: alert.resident_name,
      is_sounding: alert.sound_alarm !== false,
      timestamp: new Date().toISOString(),
    }, { merge: true });
  } catch (err) {
    console.warn('[Firebase] Subcollection telemetry recording skipped:', err);
  }

  return alertId;
}

/**
 * Update an existing alert in Firestore (e.g. when responder accepts, or alarm is silenced)
 */
export async function updateAlertInFirestore(
  incidentId: number,
  updates: Partial<Pick<FirestoreEmergencyAlert, 'status' | 'responder_name' | 'responder_role' | 'sound_alarm' | 'message'>>
): Promise<void> {
  if (!db) return;
  const alertId = `sos_${incidentId}`;
  const alertRef = doc(db, 'emergency_alerts', alertId);
  const payload: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (updates.status !== undefined) payload.status = updates.status;
  if (updates.responder_name !== undefined) payload.responder_name = updates.responder_name;
  if (updates.responder_role !== undefined) payload.responder_role = updates.responder_role;
  if (updates.sound_alarm !== undefined) payload.sound_alarm = updates.sound_alarm;
  if (updates.message !== undefined) payload.message = updates.message;

  await updateDoc(alertRef, payload);
}

/**
 * Remotely silence the loud siren for all connected devices
 */
export async function silenceAlarmForAllDevices(incidentId: number): Promise<void> {
  if (!db) return;
  const alertId = `sos_${incidentId}`;
  const alertRef = doc(db, 'emergency_alerts', alertId);
  await updateDoc(alertRef, {
    sound_alarm: false,
    updated_at: new Date().toISOString(),
  });
}

/**
 * Subscribe to real-time emergency alerts across all devices
 * Invokes callback instantaneously when any alert is activated, sounding, or resolved.
 */
export function subscribeToCrossDeviceAlerts(
  onAlertsChange: (alerts: FirestoreEmergencyAlert[]) => void
): Unsubscribe {
  if (!db) {
    return () => {};
  }
  const alertsCol = collection(db, 'emergency_alerts');

  return onSnapshot(
    alertsCol,
    (snapshot) => {
      const alerts: FirestoreEmergencyAlert[] = [];
      snapshot.forEach((d) => {
        const data = d.data();
        alerts.push({
          id: d.id,
          incident_id: data.incident_id,
          resident_id: data.resident_id,
          resident_name: data.resident_name,
          flat_display: data.flat_display,
          category: data.category,
          message: data.message,
          status: data.status,
          responder_name: data.responder_name,
          responder_role: data.responder_role,
          sound_alarm: data.sound_alarm,
          latitude: data.latitude,
          longitude: data.longitude,
          created_at: data.created_at,
          updated_at: data.updated_at,
        });
      });

      // Sort with latest open/active alerts first
      alerts.sort((a, b) => {
        const timeA = new Date(a.created_at).getTime() || 0;
        const timeB = new Date(b.created_at).getTime() || 0;
        return timeB - timeA;
      });

      onAlertsChange(alerts);
    },
    (error) => {
      console.warn('[Firebase] Error in live alerts subscription:', error);
    }
  );
}

/**
 * Sign in using Google with Firebase Authentication (standard popup flow)
 */
export async function signInWithGoogle(): Promise<{
  success: boolean;
  user?: FirebaseUser;
  idToken?: string;
  error?: string;
  errorCode?: string;
}> {
  if (
    !firebaseConfig.apiKey ||
    firebaseConfig.apiKey === 'YOUR_FIREBASE_API_KEY' ||
    firebaseConfig.apiKey.includes('YOUR_')
  ) {
    return {
      success: false,
      errorCode: 'auth/missing-api-key',
      error: `Firebase Web App API key required: Please configure VITE_FIREBASE_API_KEY in .env.local for project '${firebaseConfig.projectId}'.`,
    };
  }

  if (!firebaseConfig.authDomain || !firebaseConfig.projectId) {
    return {
      success: false,
      errorCode: 'auth/auth-domain-config-required',
      error: `Firebase Auth Domain configuration required: Please configure VITE_FIREBASE_AUTH_DOMAIN in .env.local (e.g. '${firebaseConfig.projectId || 'community-emergency-resp-c87e5'}.firebaseapp.com').`,
    };
  }

  if (!auth) {
    return {
      success: false,
      errorCode: 'auth/initialization-failed',
      error: 'Firebase Authentication service is not initialized.',
    };
  }

  try {
    const result = await signInWithPopup(auth, googleAuthProvider);
    const idToken = await result.user.getIdToken();
    return { success: true, user: result.user, idToken };
  } catch (err: unknown) {
    const errorObj = err as { code?: string; message?: string };
    const code = errorObj?.code || '';
    const message = errorObj?.message || String(err);
    console.warn('[Firebase Auth] Sign in error with popup:', code, message);

    if (code === 'auth/auth-domain-config-required' || message.includes('auth-domain-config-required')) {
      return {
        success: false,
        errorCode: 'auth/auth-domain-config-required',
        error: `Firebase Auth Domain configuration required: Please add VITE_FIREBASE_AUTH_DOMAIN="${firebaseConfig.projectId || 'community-emergency-resp-c87e5'}.firebaseapp.com" to your .env.local or firebase-applet-config.json.`,
      };
    }

    if (code === 'auth/unauthorized-domain' || message.includes('auth/unauthorized-domain')) {
      const currentHost = typeof window !== 'undefined' ? window.location.hostname : '127.0.0.1';
      return {
        success: false,
        errorCode: 'auth/unauthorized-domain',
        error: `Firebase unauthorized domain: '${currentHost}' is not in the Authorized Domains list for project '${firebaseConfig.projectId}'. To resolve: open Firebase Console > Authentication > Settings > Authorized domains for project '${firebaseConfig.projectId}', and add '${currentHost}' (and 'localhost').`,
      };
    }

    if (code === 'auth/operation-not-allowed' || message.includes('auth/operation-not-allowed')) {
      return {
        success: false,
        errorCode: 'auth/operation-not-allowed',
        error: `Google sign-in is disabled in Firebase Authentication for project '${firebaseConfig.projectId}'. To resolve: open Firebase Console > Authentication > Sign-in method, click Google, and enable it.`,
      };
    }

    if (code === 'auth/popup-closed-by-user' || message.includes('popup-closed-by-user')) {
      return {
        success: false,
        errorCode: 'auth/popup-closed-by-user',
        error: 'Google sign-in was cancelled by closing the popup window.',
      };
    }

    if (code === 'auth/popup-blocked' || message.includes('popup-blocked')) {
      return {
        success: false,
        errorCode: 'auth/popup-blocked',
        error: 'Popups were blocked by your browser. Please allow popups for this site and try again.',
      };
    }

    if (code === 'auth/cancelled-popup-request' || message.includes('cancelled-popup-request')) {
      return {
        success: false,
        errorCode: 'auth/cancelled-popup-request',
        error: 'Another popup request was already in progress and was cancelled.',
      };
    }

    return {
      success: false,
      errorCode: code,
      error: message || 'Google authentication failed. Please check your network connection.',
    };
  }
}

/**
 * Sign out from Firebase Authentication
 */
export async function signOutFirebase(): Promise<void> {
  try {
    if (auth) {
      await fbSignOut(auth);
    }
  } catch (err) {
    console.warn('[Firebase Auth] Sign out error:', err);
  }
}

/**
 * Observe Firebase Authentication user state changes
 */
export function subscribeToAuthState(callback: (user: FirebaseUser | null) => void): Unsubscribe {
  if (!auth) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(auth, callback);
}

/**
 * Get current Firebase User if logged in
 */
export function getCurrentFirebaseUser(): FirebaseUser | null {
  return auth ? auth.currentUser : null;
}
