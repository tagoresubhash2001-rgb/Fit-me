import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  connectAuthEmulator,
  indexedDBLocalPersistence,
  initializeAuth,
  browserLocalPersistence,
  type Auth,
} from 'firebase/auth';
import {
  initializeFirestore,
  setLogLevel,
  connectFirestoreEmulator,
  persistentLocalCache,
  persistentMultipleTabManager,
  memoryLocalCache,
  clearIndexedDbPersistence,
  waitForPendingWrites,
  type Firestore,
} from 'firebase/firestore';
import { getFunctions, connectFunctionsEmulator, type Functions } from 'firebase/functions';
import type { FirebaseStorage } from 'firebase/storage';
import { initializeAppCheck, ReCaptchaEnterpriseProvider, CustomProvider } from 'firebase/app-check';
import { env } from './env';
import { isNative } from './platform';
import { withTimeout } from './capabilities';

let app: FirebaseApp | null = null;
let _auth: Auth;
let _db: Firestore;
let _functions: Functions;

let nativeAppCheckStarted: Promise<void> | null = null;

function setupAppCheck(a: FirebaseApp) {
  if (env.useEmulators) return;
  if (env.appEnv === 'dev' && env.appCheckDebugToken) {
    // Debug provider for development builds only (PRD: App Check with debug provider in dev).
    (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN: string }).FIREBASE_APPCHECK_DEBUG_TOKEN = env.appCheckDebugToken;
  }
  if (isNative()) {
    // Native attestation (App Attest / Play Integrity) through the Capacitor plugin.
    initializeAppCheck(a, {
      provider: new CustomProvider({
        getToken: async () => {
          const { FirebaseAppCheck } = await import('@capacitor-firebase/app-check');
          // Native App Check (Play Integrity / App Attest) must be started once before the first token.
          nativeAppCheckStarted ??= withTimeout(
            FirebaseAppCheck.initialize({ isTokenAutoRefreshEnabled: true }),
            5000,
            'app_check_init',
          ).catch((e) => {
            nativeAppCheckStarted = null;
            throw e;
          });
          await nativeAppCheckStarted;
          const r = await withTimeout(FirebaseAppCheck.getToken(), 6000, 'app_check_token');
          return { token: r.token, expireTimeMillis: r.expireTimeMillis ?? Date.now() + 30 * 60 * 1000 };
        },
      }),
      isTokenAutoRefreshEnabled: true,
    });
    return;
  }
  if (env.recaptchaEnterpriseSiteKey) {
    initializeAppCheck(a, { provider: new ReCaptchaEnterpriseProvider(env.recaptchaEnterpriseSiteKey), isTokenAutoRefreshEnabled: true });
  }
}

function createDb(a: FirebaseApp): Firestore {
  let cache;
  try {
    // Offline cache: logs stay readable and writable without a connection and sync later.
    cache = persistentLocalCache({ tabManager: persistentMultipleTabManager() });
  } catch {
    cache = memoryLocalCache();
  }
  const d = initializeFirestore(a, { localCache: cache, ignoreUndefinedProperties: true });
  if (env.useEmulators) connectFirestoreEmulator(d, env.emulatorHost, 8080);
  return d;
}

/** Lets writes still queued on this device reach the server (a few seconds at most) before signing out. */
export async function flushPendingWrites(ms = 3000) {
  if (!app) return;
  try {
    await Promise.race([waitForPendingWrites(_db), new Promise((r) => setTimeout(r, ms))]);
  } catch {
    /* nothing pending */
  }
}

/**
 * Sign-out removes the signed-out user's offline copy of their data from the device (audit S7). The cache can
 * only be deleted while the database client is not running, so sign-out sets this mark and reloads the app, and
 * the next start deletes the cache before anything reads it. If another browser tab still has the cache open it
 * cannot be deleted now and is deleted on a later start; the next user can still read only their own data,
 * because every read is checked by the Security Rules.
 */
const CLEAR_MARK = 'fitme_clear_local_data';
export function markLocalDataForClearing() {
  try {
    localStorage.setItem(CLEAR_MARK, '1');
  } catch {
    /* storage blocked: nothing was cached either */
  }
}

/** Starts Firebase for the member app; deletes the device cache first when the last session signed out. */
export async function startFirebase() {
  const f = firebase();
  let marked = false;
  try {
    marked = localStorage.getItem(CLEAR_MARK) === '1';
  } catch {
    /* storage blocked */
  }
  if (marked) {
    try {
      // Device-only copies of the signed-out user's in-progress activity.
      localStorage.removeItem('fitme_active_timer');
      localStorage.removeItem('fitme_active_route');
    } catch {
      /* storage blocked */
    }
    // The browser waits to delete until every other page has closed the cache (Firefox can take a while to
    // release the page that just reloaded). Never block the app on it: wait up to 3 s, then let it finish
    // in the background (Firestore queues its own work behind the deletion).
    const cleared = clearIndexedDbPersistence(f.db)
      .then(() => localStorage.removeItem(CLEAR_MARK))
      .catch(() => {
        /* another tab still uses the cache: try again on the next start */
      });
    await Promise.race([cleared, new Promise((r) => setTimeout(r, 3000))]);
  }
  return f;
}

export function firebase() {
  if (app) return { app, auth: _auth, db: _db, functions: _functions };
  app = initializeApp(env.firebase);
  setupAppCheck(app);

  _auth = isNative()
    ? initializeAuth(app, { persistence: indexedDBLocalPersistence })
    : // No popup resolver here: it preloads Google's sign-in iframe (about 130 KB) on every visit. It is passed to
      // signInWithPopup instead, so it loads only when someone taps a sign-in button.
      initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] });

  _db = createDb(app);
  // Production: the SDK's connectivity notices (e.g. "transport errored" while offline) are expected and handled
  // by the offline banner and queued writes; keep only real errors in the console.
  if (import.meta.env.PROD) setLogLevel('error');
  _functions = getFunctions(app, env.functionsRegion);

  if (env.useEmulators) {
    const h = env.emulatorHost;
    connectAuthEmulator(_auth, `http://${h}:9099`, { disableWarnings: true });
    connectFunctionsEmulator(_functions, h, 5001);
  }
  return { app, auth: _auth, db: _db, functions: _functions };
}

export const auth = () => firebase().auth;
export const db = () => firebase().db;
export const functions = () => firebase().functions;
/** Storage is loaded on first use (photo uploads) so it is not part of the start-up bundle. */
let _storage: Promise<FirebaseStorage> | null = null;
export const storage = () =>
  (_storage ??= import('firebase/storage').then(({ getStorage, connectStorageEmulator }) => {
    const s = getStorage(firebase().app);
    if (env.useEmulators) connectStorageEmulator(s, env.emulatorHost, 9199);
    return s;
  }));
export { getAuth };
