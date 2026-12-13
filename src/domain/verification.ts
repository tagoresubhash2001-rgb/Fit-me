/**
 * Who has a verified identity, and when the "verify your email" banner shows (owner decision Dec 2026: free stages
 * start only for a known person, see functions/src/account/access.ts identityKey). Pure, shared by the app.
 */
export interface IdentityLike {
  isAnonymous: boolean;
  email?: string | null;
  emailVerified: boolean;
  phoneNumber?: string | null;
  providerData: ReadonlyArray<{ providerId: string }>;
}

const TRUSTED_PROVIDERS = ['google.com', 'apple.com'];

/** Same rule as the server: a verified email, a phone number, or a Google / Apple sign-in. Guests never. */
export function hasVerifiedIdentity(u: IdentityLike | null | undefined): boolean {
  if (!u || u.isAnonymous) return false;
  return u.emailVerified || !!u.phoneNumber || u.providerData.some((p) => TRUSTED_PROVIDERS.includes(p.providerId));
}

/**
 * The banner shows for an email-and-password account whose email is not verified yet, while its free stages wait
 * for that (access record pendingIdentity). Older accounts that already have their free stages are not asked.
 */
export function needsEmailVerification(u: IdentityLike | null | undefined, accessPending: boolean): boolean {
  if (!u || u.isAnonymous || !u.email || !accessPending) return false;
  return !hasVerifiedIdentity(u);
}

/** Seconds left before another verification email may be sent (Firebase also limits this per account). */
export const RESEND_COOLDOWN_MS = 60_000;
export function cooldownLeftSec(lastSentMs: number | null, nowMs: number, cooldownMs = RESEND_COOLDOWN_MS): number {
  if (!lastSentMs || !Number.isFinite(lastSentMs)) return 0;
  const sentAt = Math.min(lastSentMs, nowMs); // a send time in the future (clock change) waits one cooldown, never longer
  return Math.max(0, Math.ceil((sentAt + cooldownMs - nowMs) / 1000));
}
