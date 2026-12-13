import { describe, expect, it } from 'vitest';
import { cooldownLeftSec, hasVerifiedIdentity, needsEmailVerification, RESEND_COOLDOWN_MS } from '../verification';

const base = { isAnonymous: false, email: 'a@example.com', emailVerified: false, phoneNumber: null, providerData: [{ providerId: 'password' }] };

describe('hasVerifiedIdentity', () => {
  it('guests are never verified', () => {
    expect(hasVerifiedIdentity({ ...base, isAnonymous: true, email: null, providerData: [] })).toBe(false);
    expect(hasVerifiedIdentity(null)).toBe(false);
  });
  it('email and password only after the email is verified', () => {
    expect(hasVerifiedIdentity(base)).toBe(false);
    expect(hasVerifiedIdentity({ ...base, emailVerified: true })).toBe(true);
  });
  it('phone, Google and Apple count as verified', () => {
    expect(hasVerifiedIdentity({ ...base, email: null, phoneNumber: '+919876543210', providerData: [{ providerId: 'phone' }] })).toBe(true);
    expect(hasVerifiedIdentity({ ...base, providerData: [{ providerId: 'google.com' }] })).toBe(true);
    expect(hasVerifiedIdentity({ ...base, providerData: [{ providerId: 'apple.com' }] })).toBe(true);
  });
});

describe('needsEmailVerification', () => {
  it('shows for an unverified email account whose free stages wait', () => {
    expect(needsEmailVerification(base, true)).toBe(true);
  });
  it('hides for older accounts that already have their free stages', () => {
    expect(needsEmailVerification(base, false)).toBe(false);
  });
  it('hides once verified, for guests, phone and Google accounts', () => {
    expect(needsEmailVerification({ ...base, emailVerified: true }, true)).toBe(false);
    expect(needsEmailVerification({ ...base, isAnonymous: true, email: null, providerData: [] }, true)).toBe(false);
    expect(needsEmailVerification({ ...base, email: null, phoneNumber: '+919876543210', providerData: [{ providerId: 'phone' }] }, true)).toBe(false);
    expect(needsEmailVerification({ ...base, providerData: [{ providerId: 'google.com' }] }, true)).toBe(false);
  });
});

describe('cooldownLeftSec', () => {
  const now = 1_000_000_000;
  it('no wait before the first email', () => {
    expect(cooldownLeftSec(null, now)).toBe(0);
  });
  it('counts down 60 seconds after a send', () => {
    expect(cooldownLeftSec(now, now)).toBe(60);
    expect(cooldownLeftSec(now - 15_500, now)).toBe(45);
    expect(cooldownLeftSec(now - RESEND_COOLDOWN_MS, now)).toBe(0);
    expect(cooldownLeftSec(now - 10 * RESEND_COOLDOWN_MS, now)).toBe(0);
  });
  it('a send time in the future (clock change) waits a full cooldown, never longer', () => {
    expect(cooldownLeftSec(now + 3_600_000, now)).toBe(60);
  });
});
