import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions/v2';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { adminAuth, db } from '../lib/admin';
import { callableOptions, requireAuth } from '../lib/callable';
import { consume } from '../lib/rateLimit';

/**
 * One-time sign-in link from the app to the website (owner decision: buying happens only on the website). The
 * signed-in app asks for a link; the website redeems it once, within 5 minutes, for a Firebase custom token and
 * signs in as the same account, so the user does not type a password again. Links live in webLinks/{id}
 * (server-only). If anything fails, the website simply asks the user to sign in.
 */
export const LINK_TTL_MS = 5 * 60 * 1000;
const Path = z.string().regex(/^(\/pricing(\?[A-Za-z0-9=&_-]{0,120})?|\/app\/plans)$/);

export const createWebLink = onCall(callableOptions(), async (req) => {
  const uid = await requireAuth(req);
  const path = Path.safeParse((req.data as { path?: unknown } | null)?.path ?? '/pricing');
  if (!path.success) throw new HttpsError('invalid-argument', 'bad_request');
  await consume(uid, 'webLink', 20);
  const id = randomBytes(24).toString('base64url');
  await db().doc(`webLinks/${id}`).set({ uid, path: path.data, expiresAt: Timestamp.fromMillis(Date.now() + LINK_TTL_MS), usedAt: null, createdAt: FieldValue.serverTimestamp() });
  return { id, path: path.data, expiresInSec: LINK_TTL_MS / 1000 };
});

export const redeemWebLink = onCall(callableOptions(), async (req) => {
  const id = z.string().regex(/^[A-Za-z0-9_-]{20,64}$/).safeParse((req.data as { id?: unknown } | null)?.id);
  if (!id.success) throw new HttpsError('invalid-argument', 'bad_request');
  const ref = db().doc(`webLinks/${id.data}`);
  const uid = await db().runTransaction(async (tx) => {
    const d = (await tx.get(ref)).data();
    if (!d) throw new HttpsError('not-found', 'link_invalid');
    if (d.usedAt) throw new HttpsError('failed-precondition', 'link_used');
    if ((d.expiresAt as Timestamp).toMillis() < Date.now()) throw new HttpsError('deadline-exceeded', 'link_expired');
    tx.update(ref, { usedAt: FieldValue.serverTimestamp() });
    return String(d.uid);
  });
  try {
    return { token: await adminAuth().createCustomToken(uid, { via: 'webLink' }) };
  } catch (e) {
    // The service account needs permission to sign tokens (docs/BILLING_SETUP.md); the website falls back to sign-in.
    logger.error('custom token failed', { e: String(e) });
    throw new HttpsError('unavailable', 'token_unavailable');
  }
});
