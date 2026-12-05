import { FieldValue } from 'firebase-admin/firestore';
import { db, isEmulator } from './admin';
import { AccessPolicy, DEFAULT_POLICY } from './policySchema';

let policyCache: { at: number; policy: AccessPolicy } | null = null;

/** Admin access policy (appConfig/policy), cached for 30 seconds. Missing or invalid = defaults. */
export async function loadPolicy(): Promise<AccessPolicy> {
  // 30-second cache in production; none in the emulator so tests see changes at once.
  if (!policyCache || isEmulator() || Date.now() - policyCache.at > 30_000) {
    const snap = await db().doc('appConfig/policy').get().catch(() => null);
    const parsed = snap?.exists ? AccessPolicy.safeParse(snap.data()) : null;
    policyCache = { at: Date.now(), policy: parsed?.success ? parsed.data : DEFAULT_POLICY };
  }
  return policyCache.policy;
}
export function clearPolicyCache() {
  policyCache = null;
}

export function normCountry(c: unknown): string | null {
  return typeof c === 'string' && /^[A-Za-z]{2}$/.test(c) ? c.toUpperCase() : null;
}

/**
 * The country used for plan rules, stage lengths and prices (audit S2). The profile country is editable by the
 * user, so the first known value is copied once into the server-only `accountCountry/{uid}` and used from then on.
 * Changing it later needs staff (Admin > Users > country, logged) or a verified store region.
 */
export async function userCountry(uid: string): Promise<string | null> {
  const ref = db().doc(`accountCountry/${uid}`);
  const locked = normCountry((await ref.get().catch(() => null))?.get('country'));
  if (locked) return locked;
  const profile = normCountry((await db().doc(`users/${uid}`).get().catch(() => null))?.get('country'));
  if (!profile) return null;
  // create() fails if another call locked it first; both read the same profile value, so either result is fine.
  await ref.create({ uid, country: profile, source: 'profile', lockedAt: FieldValue.serverTimestamp() }).catch(() => undefined);
  return profile;
}

