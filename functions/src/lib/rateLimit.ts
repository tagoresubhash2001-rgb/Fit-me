import { createHash } from 'node:crypto';
import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https';
import { FieldValue } from 'firebase-admin/firestore';
import { db } from './admin';

/** UTC day key, e.g. 20261114. */
export function dayKey(nowMs: number): string {
  return new Date(nowMs).toISOString().slice(0, 10).replace(/-/g, '');
}

export function overLimit(used: number, limit: number): boolean {
  return limit >= 0 && used >= limit;
}

/**
 * Atomically counts one use of `key` for `uid` today and throws resource-exhausted over the limit.
 * Counters live in `usage/{uid}_{key}_{day}`, which Security Rules deny to clients.
 */
export async function consume(uid: string, key: string, dailyLimit: number, nowMs = Date.now()): Promise<number> {
  const ref = db().doc(`usage/${uid}_${key}_${dayKey(nowMs)}`);
  return db().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const used = (snap.exists ? (snap.get('count') as number) : 0) || 0;
    if (overLimit(used, dailyLimit)) {
      throw new HttpsError('resource-exhausted', 'daily_limit_reached', { key, limit: dailyLimit });
    }
    tx.set(ref, { uid, key, day: dayKey(nowMs), count: FieldValue.increment(1), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    return used + 1;
  });
}

/**
 * Guest accounts (Firebase Anonymous Auth) cost nothing to create, so someone could make many guests to get more
 * free AI use (audit S3). On top of each account's own daily limit, all guests calling AI from the same network
 * address share one daily pool. The address is stored only as a salted hash. The pool is generous because many
 * phones in India share one carrier address (CGNAT); App Check (device attestation) is the stronger control.
 */
export const GUEST_AI_DAILY_PER_ADDRESS = 300;

export function isGuest(req: Pick<CallableRequest<unknown>, 'auth'>): boolean {
  return (req.auth?.token as { firebase?: { sign_in_provider?: string } } | undefined)?.firebase?.sign_in_provider === 'anonymous';
}

export function addressKey(ip: string | undefined): string | null {
  if (!ip) return null;
  return createHash('sha256').update(`fitme-addr-v1|${ip}`).digest('hex').slice(0, 32);
}

export async function consumeGuestAi(req: Pick<CallableRequest<unknown>, 'auth' | 'rawRequest'>, nowMs = Date.now()) {
  if (!isGuest(req)) return;
  const key = addressKey(req.rawRequest?.ip);
  if (!key) return;
  await consume(`addr_${key}`, 'guestAi', GUEST_AI_DAILY_PER_ADDRESS, nowMs);
}
