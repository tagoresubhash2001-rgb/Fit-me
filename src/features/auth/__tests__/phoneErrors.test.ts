import { describe, expect, it, vi } from 'vitest';
vi.mock('../../../lib/firebase', () => ({ auth: () => ({}), db: () => ({}), functions: () => ({}) }));
const { authErrorKey } = await import('../../../data/auth');
const err = (code: string, message = '') => Object.assign(new Error(message), { code });

describe('phone sign-in errors say what is wrong', () => {
  it('SMS country not allowed in Firebase (web and Android) is not shown as "not set up"', () => {
    expect(authErrorKey(err('auth/operation-not-allowed', 'Firebase: SMS unable to be sent until this region enabled by the app developer. (auth/operation-not-allowed).'))).toBe('auth.errors.smsRegion');
    expect(authErrorKey(err('ERROR_OPERATION_NOT_ALLOWED', 'SMS unable to be sent until this region enabled by the app developer.'))).toBe('auth.errors.smsRegion');
  });
  it('Android native codes map like the web ones', () => {
    expect(authErrorKey(err('ERROR_INVALID_PHONE_NUMBER'))).toBe('auth.errors.invalidPhone');
    expect(authErrorKey(err('ERROR_TOO_MANY_REQUESTS'))).toBe('auth.errors.tooMany');
    expect(authErrorKey(err('ERROR_INVALID_VERIFICATION_CODE'))).toBe('auth.errors.invalidCode');
    expect(authErrorKey(err('ERROR_SESSION_EXPIRED'))).toBe('auth.errors.codeExpired');
  });
  it('SMS quota and app verification failures', () => {
    expect(authErrorKey(err('auth/quota-exceeded'))).toBe('auth.errors.smsQuota');
    expect(authErrorKey(err('auth/invalid-app-credential'))).toBe('auth.errors.captchaFailed');
  });
});
