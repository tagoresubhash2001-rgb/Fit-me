import { describe, expect, it } from 'vitest';
import { isStaleGuest, readGuestCleanupConfig } from '../src/account/guestCleanup';

const NOW = Date.parse('2026-12-05T00:00:00Z');
const daysAgo = (d: number) => new Date(NOW - d * 86400000).toUTCString();
const guest = (last: number, extra: Record<string, unknown> = {}) =>
  ({ providerData: [], customClaims: undefined, metadata: { creationTime: daysAgo(last + 10), lastSignInTime: daysAgo(last), lastRefreshTime: null }, ...extra }) as never;

describe('guest clean-up', () => {
  it('is off by default and never shorter than 90 days', () => {
    expect(readGuestCleanupConfig(undefined)).toEqual({ enabled: false, inactiveDays: 180, maxPerRun: 200 });
    expect(readGuestCleanupConfig({ enabled: 'yes', inactiveDays: 5 })).toMatchObject({ enabled: false, inactiveDays: 90 });
    expect(readGuestCleanupConfig({ enabled: true, maxPerRun: 99999 })).toMatchObject({ enabled: true, maxPerRun: 1000 });
  });
  it('matches only anonymous accounts unused for longer than the limit', () => {
    expect(isStaleGuest(guest(400), NOW, 365)).toBe(true);
    expect(isStaleGuest(guest(300), NOW, 365)).toBe(false);
  });
  it('uses the most recent activity (token refresh counts as use)', () => {
    const g = guest(400, {});
    (g as { metadata: { lastRefreshTime: string } }).metadata.lastRefreshTime = daysAgo(2);
    expect(isStaleGuest(g, NOW, 365)).toBe(false);
  });
  it('never matches linked accounts or staff', () => {
    expect(isStaleGuest(guest(900, { providerData: [{ providerId: 'password' }] }), NOW, 365)).toBe(false);
    expect(isStaleGuest(guest(900, { customClaims: { role: 'support' } }), NOW, 365)).toBe(false);
  });
  it('does nothing when no time is known', () => {
    expect(isStaleGuest({ providerData: [], metadata: {} } as never, NOW, 365)).toBe(false);
  });
});

import { GUEST_DELETION_ALLOWED } from '../src/account/guestCleanup';

describe('existing guests are kept (owner decision, Dec 2026)', () => {
  it('guest cleanup never deletes, whatever appConfig/guestCleanup says', () => {
    expect(GUEST_DELETION_ALLOWED).toBe(false);
  });
});
