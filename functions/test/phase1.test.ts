import { describe, it, expect } from 'vitest';
import { isGuest, addressKey, GUEST_AI_DAILY_PER_ADDRESS } from '../src/lib/rateLimit';
import { appCheckStatus, clientPlatform } from '../src/lib/callable';
import { normCountry } from '../src/lib/policyStore';

const req = (origin?: string) => ({ rawRequest: { headers: origin ? { origin } : {} } }) as never;

describe('Phase 1: guest AI pool (S3)', () => {
  it('recognises guest (anonymous) callers only', () => {
    expect(isGuest({ auth: { uid: 'a', token: { firebase: { sign_in_provider: 'anonymous' } } } } as never)).toBe(true);
    expect(isGuest({ auth: { uid: 'a', token: { firebase: { sign_in_provider: 'password' } } } } as never)).toBe(false);
    expect(isGuest({} as never)).toBe(false);
  });
  it('stores the network address only as a salted hash', () => {
    const k = addressKey('203.0.113.7')!;
    expect(k).toMatch(/^[0-9a-f]{32}$/);
    expect(k).not.toContain('203');
    expect(addressKey('203.0.113.7')).toBe(k);
    expect(addressKey('203.0.113.8')).not.toBe(k);
    expect(addressKey(undefined)).toBeNull();
    expect(GUEST_AI_DAILY_PER_ADDRESS).toBeGreaterThan(0);
  });
});

describe('Phase 1: App Check monitor mode', () => {
  it('counts a call as verified only with an App Check app id', () => {
    expect(appCheckStatus({ app: { appId: '1:2:web:3', token: {} } } as never)).toBe('valid');
    expect(appCheckStatus({ app: undefined } as never)).toBe('missing');
  });
  it('tells Android, iOS and web apart by the Capacitor origin', () => {
    expect(clientPlatform(req('https://localhost'))).toBe('android');
    expect(clientPlatform(req('capacitor://localhost'))).toBe('ios');
    expect(clientPlatform(req('https://fit-me1.web.app'))).toBe('web');
    expect(clientPlatform(req())).toBe('web');
  });
});

describe('Phase 1: billing country (S2)', () => {
  it('accepts only two-letter codes', () => {
    expect(normCountry('in')).toBe('IN');
    expect(normCountry('IND')).toBeNull();
    expect(normCountry(5)).toBeNull();
    expect(normCountry(undefined)).toBeNull();
  });
});
