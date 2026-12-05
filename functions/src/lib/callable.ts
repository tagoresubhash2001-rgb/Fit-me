import { HttpsError, type CallableOptions, type CallableRequest } from 'firebase-functions/v2/https';
import { FieldValue } from 'firebase-admin/firestore';
import { db, isEmulator } from './admin';
import { dayKey } from './rateLimit';

/**
 * App Check enforcement for callables. Off until reCAPTCHA Enterprise (web) and App Attest / Play Integrity
 * (mobile) are registered for the project; see docs/DEPLOY.md "Not set up yet". Turn on by setting this to true.
 */
export const ENFORCE_APP_CHECK = false;

/**
 * Cost and quota safety: at most this many instances per function (per-user rate limits still apply). With many
 * functions, a full vCPU each for several instances exceeds the project's regional CPU quota, so functions run
 * on fractional CPU (one request at a time per instance). Raise both for production traffic.
 */
export const MAX_INSTANCES = 2;
/** Fractional CPU sized to the memory (gen-1 style), counted much lower against the regional CPU quota. */
export const LIGHT_CPU = 'gcf_gen1' as const;

/** Shared options for every callable. */
export const callableOptions = (extra: Partial<CallableOptions> = {}): CallableOptions => ({
  region: 'asia-south1',
  maxInstances: MAX_INSTANCES,
  cpu: LIGHT_CPU,
  enforceAppCheck: ENFORCE_APP_CHECK && !isEmulator(),
  consumeAppCheckToken: false,
  ...extra,
});

const statusCache = new Map<string, { disabled: boolean; at: number }>();

/** True when an admin deactivated the account (userStatus/{uid}, server-written). Cached for 30 s. */
export async function isDeactivated(uid: string): Promise<boolean> {
  const hit = statusCache.get(uid);
  if (hit && Date.now() - hit.at < 30_000) return hit.disabled;
  const snap = await db().doc(`userStatus/${uid}`).get();
  const disabled = snap.exists && snap.get('disabled') === true;
  statusCache.set(uid, { disabled, at: Date.now() });
  return disabled;
}

/**
 * Signed-in, active user. Deactivated accounts are also disabled in Auth with refresh tokens revoked; this check
 * blocks their still-valid ID token (up to an hour) from calling any function in the meantime.
 */
export async function requireAuth(req: CallableRequest<unknown>): Promise<string> {
  const uid = req.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'sign_in_required');
  noteAppCheck(req);
  if (await isDeactivated(uid)) throw new HttpsError('permission-denied', 'account_disabled');
  return uid;
}

/**
 * App Check monitor mode (Phase 1): before enforcement is switched on, count how many calls arrive with a valid
 * App Check token, per day and platform, in `metrics/appCheck_{day}` (server-only; counts only, no user data).
 * Enforcement is turned on only when nearly all calls from current app versions are verified
 * (docs/FITME_SECURITY_AUDIT.md, "App Check plan").
 */
export function appCheckStatus(req: Pick<CallableRequest<unknown>, 'app' | 'rawRequest'>): 'valid' | 'missing' {
  return req.app?.appId ? 'valid' : 'missing';
}

export function clientPlatform(req: Pick<CallableRequest<unknown>, 'rawRequest'>): 'android' | 'ios' | 'web' {
  // Capacitor's default origins: Android https://localhost, iOS capacitor://localhost.
  const origin = String(req.rawRequest?.headers?.origin ?? '');
  if (/^(capacitor|ionic):\/\//.test(origin)) return 'ios';
  if (/^https?:\/\/localhost$/.test(origin)) return 'android';
  return 'web';
}

function noteAppCheck(req: CallableRequest<unknown>) {
  if (isEmulator()) return;
  const status = appCheckStatus(req);
  const platform = clientPlatform(req);
  void db()
    .doc(`metrics/appCheck_${dayKey(Date.now())}`)
    .set({ [`${platform}_${status}`]: FieldValue.increment(1), updatedAt: FieldValue.serverTimestamp() }, { merge: true })
    .catch(() => undefined);
}
