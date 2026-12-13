import { onSchedule } from 'firebase-functions/v2/scheduler';
import { logger } from 'firebase-functions';
import type { UserRecord } from 'firebase-admin/auth';
import { adminAuth, db } from '../lib/admin';
import { deleteUserData } from './deleteAccount';

/**
 * Guest data lifecycle (Phase 8, DPDP storage limitation). A guest (anonymous) account that has not been used for
 * `inactiveDays` (default 180) is deleted with all its data, exactly like "Delete account".
 *
 * Safe by default: it only COUNTS and logs matching guests until an admin sets appConfig/guestCleanup.enabled = true.
 *
 * December 2026 (owner decision): new guest sign-ups are closed and the existing guests are kept, with a prompt to
 * add a phone number or email. Until that decision changes, nothing is deleted whatever the config says
 * (GUEST_DELETION_ALLOWED); the job still counts and logs matching guests.
 * Never touches an account with any linked sign-in method (email, Google, phone), any staff role, or any paid or
 * granted plan, and deletes at most `maxPerRun` (default 200) accounts per day.
 */
export interface GuestCleanupConfig {
  enabled: boolean;
  inactiveDays: number;
  maxPerRun: number;
}
export const DEFAULT_GUEST_CLEANUP: GuestCleanupConfig = { enabled: false, inactiveDays: 180, maxPerRun: 200 };
const DAY = 24 * 3600 * 1000;
export const GUEST_DELETION_ALLOWED = false;

export function readGuestCleanupConfig(raw: unknown): GuestCleanupConfig {
  const r = (raw ?? {}) as Partial<GuestCleanupConfig>;
  const days = Number(r.inactiveDays);
  const max = Number(r.maxPerRun);
  return {
    enabled: r.enabled === true,
    // Never shorter than 90 days, whatever is configured.
    inactiveDays: Number.isFinite(days) ? Math.max(90, Math.round(days)) : DEFAULT_GUEST_CLEANUP.inactiveDays,
    maxPerRun: Number.isFinite(max) ? Math.min(1000, Math.max(1, Math.round(max))) : DEFAULT_GUEST_CLEANUP.maxPerRun,
  };
}

type GuestLike = Pick<UserRecord, 'providerData' | 'customClaims'> & { metadata: { lastSignInTime?: string; lastRefreshTime?: string | null; creationTime?: string } };

/** True only for an anonymous account with no linked sign-in, no role, and no activity for `inactiveDays`. */
export function isStaleGuest(u: GuestLike, now: number, inactiveDays: number): boolean {
  if (u.providerData.length > 0) return false;
  if (u.customClaims && (u.customClaims.role || u.customClaims.admin)) return false;
  const times = [u.metadata.lastRefreshTime, u.metadata.lastSignInTime, u.metadata.creationTime]
    .map((t) => (t ? Date.parse(t) : NaN))
    .filter((t) => Number.isFinite(t));
  if (!times.length) return false;
  return now - Math.max(...times) > inactiveDays * DAY;
}

const PAID = new Set(['active', 'trialing', 'grace', 'cancelled']);

export async function runGuestCleanup(now = Date.now()) {
  const cfg = readGuestCleanupConfig((await db().doc('appConfig/guestCleanup').get()).data());
  let matched = 0;
  let deleted = 0;
  let pageToken: string | undefined;
  do {
    const page = await adminAuth().listUsers(1000, pageToken);
    for (const u of page.users) {
      if (!isStaleGuest(u, now, cfg.inactiveDays)) continue;
      const ent = (await db().doc(`entitlements/${u.uid}`).get()).data() as { status?: string; plan?: string } | undefined;
      if (ent && (PAID.has(String(ent.status)) || (ent.plan && ent.plan !== 'free'))) continue;
      matched++;
      if (!GUEST_DELETION_ALLOWED || !cfg.enabled || deleted >= cfg.maxPerRun) continue;
      try {
        await deleteUserData(u.uid);
        deleted++;
      } catch (e) {
        logger.warn('guest cleanup failed for one account', { uid: u.uid, error: (e as Error).message });
      }
    }
    pageToken = page.pageToken;
  } while (pageToken);
  const enabled = GUEST_DELETION_ALLOWED && cfg.enabled;
  logger.info('guest cleanup', { enabled, inactiveDays: cfg.inactiveDays, matched, deleted });
  return { enabled, matched, deleted };
}

export const guestCleanup = onSchedule({ schedule: 'every day 03:17', timeZone: 'Asia/Kolkata', region: 'asia-south1', maxInstances: 1, timeoutSeconds: 540, cpu: 'gcf_gen1' }, async () => {
  await runGuestCleanup();
});
