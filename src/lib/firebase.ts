import { FirebaseApp, getApp, getApps, initializeApp } from 'firebase/app';
import { AppCheck, initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check';
import {
  Auth,
  browserLocalPersistence,
  browserSessionPersistence,
  getAuth,
  GoogleAuthProvider,
  setPersistence,
} from 'firebase/auth';
import {
  doc,
  Firestore,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';

type FirebaseEnvKey =
  | 'VITE_FIREBASE_API_KEY'
  | 'VITE_FIREBASE_AUTH_DOMAIN'
  | 'VITE_FIREBASE_PROJECT_ID'
  | 'VITE_FIREBASE_STORAGE_BUCKET'
  | 'VITE_FIREBASE_MESSAGING_SENDER_ID'
  | 'VITE_FIREBASE_APP_ID'
  | 'VITE_FIREBASE_MEASUREMENT_ID'
  | 'VITE_FIREBASE_DATABASE_ID'
  | 'VITE_FIREBASE_RECAPTCHA_SITE_KEY';

function readEnv(key: FirebaseEnvKey): string {
  const value = import.meta.env[key];
  if (typeof value !== 'string') return '';
  return value
    .trim()
    .replace(/^["']+/, '')
    .replace(/["',;]+$/, '')
    .trim();
}

const REQUIRED_ENV_KEYS: ReadonlyArray<FirebaseEnvKey> = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_STORAGE_BUCKET',
  'VITE_FIREBASE_MESSAGING_SENDER_ID',
  'VITE_FIREBASE_APP_ID',
];

export const missingFirebaseEnvVars: string[] = REQUIRED_ENV_KEYS.filter(
  (key) => readEnv(key).length === 0
);

export const isFirebaseConfigured: boolean = missingFirebaseEnvVars.length === 0;

let firebaseApp: FirebaseApp | null = null;
let firebaseAuth: Auth | null = null;
let firestoreDb: Firestore | null = null;
let firebaseGoogleProvider: GoogleAuthProvider | null = null;
let firebaseAppCheck: AppCheck | null = null;
let firebaseInitError: string | null = null;

if (isFirebaseConfigured) {
  try {
    const measurementId = readEnv('VITE_FIREBASE_MEASUREMENT_ID');
    const databaseId = readEnv('VITE_FIREBASE_DATABASE_ID');
    const recaptchaSiteKey = readEnv('VITE_FIREBASE_RECAPTCHA_SITE_KEY');

    const configuredAuthDomain = readEnv('VITE_FIREBASE_AUTH_DOMAIN');
    // On deployed HTTPS origins (e.g. *.vercel.app), use same-origin authDomain proxied
    // via vercel.json (`/__/auth/*` -> chot-keo-project.firebaseapp.com) so Chrome/Safari
    // treat Firebase Auth cookies as first-party and never drop Google signInWithRedirect.
    const isDeployedHttpsHost =
      typeof window !== 'undefined' &&
      window.location.protocol === 'https:' &&
      window.location.hostname !== 'localhost' &&
      window.location.hostname !== '127.0.0.1';

    const config = {
      apiKey: readEnv('VITE_FIREBASE_API_KEY'),
      authDomain: isDeployedHttpsHost ? window.location.host : configuredAuthDomain,
      projectId: readEnv('VITE_FIREBASE_PROJECT_ID'),
      storageBucket: readEnv('VITE_FIREBASE_STORAGE_BUCKET'),
      messagingSenderId: readEnv('VITE_FIREBASE_MESSAGING_SENDER_ID'),
      appId: readEnv('VITE_FIREBASE_APP_ID'),
      ...(measurementId ? { measurementId } : {}),
    };

    firebaseApp = getApps().length > 0 ? getApp() : initializeApp(config);
    firebaseAuth = getAuth(firebaseApp);
    // Explicitly prefer local persistence (with session fallback) so signed-in sessions survive reloads on Vercel
    void setPersistence(firebaseAuth, browserLocalPersistence).catch(() =>
      firebaseAuth ? setPersistence(firebaseAuth, browserSessionPersistence).catch(() => {}) : undefined
    );

    // Enable multi-tab IndexedDB persistent cache + long-polling fallback so F5 reloads &
    // repeat room visits serve unchanged docs locally (saving ~50% Firestore Spark read quota).
    try {
      firestoreDb = initializeFirestore(
        firebaseApp,
        {
          experimentalAutoDetectLongPolling: true,
          localCache: persistentLocalCache({
            tabManager: persistentMultipleTabManager(),
          }),
        },
        databaseId || undefined
      );
    } catch {
      try {
        firestoreDb = initializeFirestore(
          firebaseApp,
          { experimentalAutoDetectLongPolling: true },
          databaseId || undefined
        );
      } catch {
        firestoreDb = databaseId
          ? getFirestore(firebaseApp, databaseId)
          : getFirestore(firebaseApp);
      }
    }

    firebaseGoogleProvider = new GoogleAuthProvider();
    firebaseGoogleProvider.setCustomParameters({ prompt: 'select_account' });

    // Optional Firebase App Check (reCAPTCHA v3 / Enterprise) — activates only when site key is set
    if (typeof window !== 'undefined' && recaptchaSiteKey) {
      try {
        firebaseAppCheck = initializeAppCheck(firebaseApp, {
          provider: new ReCaptchaV3Provider(recaptchaSiteKey),
          isTokenAutoRefreshEnabled: true,
        });
      } catch {
        // Keep app usable if App Check provider fails to initialize in restricted environments
        firebaseAppCheck = null;
      }
    }
  } catch (error) {
    firebaseInitError =
      error instanceof Error ? error.message : 'Không thể khởi tạo kết nối Firebase.';
    firebaseApp = null;
    firebaseAuth = null;
    firestoreDb = null;
    firebaseGoogleProvider = null;
  }
}

export const app = firebaseApp;
export const auth = firebaseAuth;
export const db = firestoreDb;
export const googleProvider = firebaseGoogleProvider;
export const appCheck = firebaseAppCheck;
export const isAppCheckEnabled = Boolean(firebaseAppCheck);
export const firebaseInitializationError = firebaseInitError;
export const isFirebaseReady = Boolean(firebaseApp && firebaseAuth && firestoreDb);

export function requireFirestoreDb(): Firestore {
  if (!firestoreDb) {
    throw new Error(
      'Firebase chưa được cấu hình. Vui lòng nạp đầy đủ biến VITE_FIREBASE_* trong Secrets.'
    );
  }
  return firestoreDb;
}

export function requireFirebaseAuth(): Auth {
  if (!firebaseAuth) {
    throw new Error(
      'Firebase Authentication chưa sẵn sàng. Vui lòng kiểm tra biến môi trường VITE_FIREBASE_*.'
    );
  }
  return firebaseAuth;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  code: string | null;
  operationType: OperationType;
  path: string | null;
  isSignedIn: boolean;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const currentUser = firebaseAuth?.currentUser;
  const errorCode =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code ?? '')
      : null;
  const rawMessage = error instanceof Error ? error.message : String(error);

  // P2-04: Never serialize or log PII (email, uid, providerData) to console or thrown errors
  const errInfo: FirestoreErrorInfo = {
    error: rawMessage,
    code: errorCode || null,
    operationType,
    path,
    isSignedIn: Boolean(currentUser),
  };

  if (import.meta.env.DEV) {
    console.error('Firestore Error:', errInfo);
  } else {
    console.error(`Firestore Error [${operationType}]${errorCode ? ` (${errorCode})` : ''}`);
  }

  throw new Error(rawMessage || `Firestore ${operationType} failed`);
}

let connectionTested = false;
let firestoreOffline = false;

export function isFirestoreClientOffline(): boolean {
  return firestoreOffline;
}

export async function testFirestoreConnection(): Promise<boolean> {
  if (connectionTested || !firestoreDb) return !firestoreOffline;
  connectionTested = true;
  try {
    await getDocFromServer(doc(firestoreDb, 'test', 'connection'));
    firestoreOffline = false;
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (message.includes('the client is offline')) {
      firestoreOffline = true;
      console.warn(
        'Firestore chưa kết nối được tới server. Hãy kiểm tra Firestore Database đã được tạo và API Key cho phép Cloud Firestore API + tên miền hiện tại.'
      );
      return false;
    }
    // Permission denied means Firestore server IS reachable and Security Rules are active
    firestoreOffline = false;
    return true;
  }
}

// Connection check is available on demand without blocking initial auth/Firestore handshake.
