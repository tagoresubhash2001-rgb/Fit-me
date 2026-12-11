import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  sendPasswordResetEmail: vi.fn(async () => undefined),
}));

vi.mock('firebase/auth', async (orig) => {
  const actual = await orig<typeof import('firebase/auth')>();
  return {
    ...actual,
    sendPasswordResetEmail: mocks.sendPasswordResetEmail,
  };
});

vi.mock('../../../lib/firebase', () => ({
  auth: () => ({}),
  db: () => ({}),
  functions: () => ({}),
  flushPendingWrites: async () => undefined,
  markLocalDataForClearing: () => undefined,
}));

import { authErrorKey, resetPassword, startPhoneSignIn } from '../../../data/auth';

describe('auth error mapping and input validation', () => {
  it('maps expired, invalid action, session expired, and captcha timeout codes cleanly', () => {
    expect(authErrorKey({ code: 'auth/expired-action-code' })).toBe('auth.errors.actionExpired');
    expect(authErrorKey({ code: 'auth/invalid-action-code' })).toBe('auth.errors.actionInvalid');
    expect(authErrorKey({ code: 'auth/user-token-expired' })).toBe('auth.errors.sessionExpired');
    expect(authErrorKey({ code: 'auth/captcha-timeout' })).toBe('auth.errors.captchaTimeout');
    expect(authErrorKey({ code: 'auth/captcha-check-failed' })).toBe('auth.errors.captchaFailed');
  });

  it('rejects malformed email in resetPassword without calling Firebase', async () => {
    await expect(resetPassword('not-an-email')).rejects.toMatchObject({ code: 'auth/invalid-email' });
    expect(mocks.sendPasswordResetEmail).not.toHaveBeenCalled();
  });

  it('sends resetPassword with ActionCodeSettings continue URL pointing to /app', async () => {
    await resetPassword(' qa@example.com ');
    expect(mocks.sendPasswordResetEmail).toHaveBeenCalledWith(expect.anything(), 'qa@example.com', {
      url: expect.stringMatching(/\/app$/),
      handleCodeInApp: false,
    });
  });

  it('rejects malformed phone numbers immediately before rendering reCAPTCHA', async () => {
    await expect(startPhoneSignIn('9876543210', 'recaptcha-container')).rejects.toMatchObject({
      code: 'auth/invalid-phone-number',
    });
  });
});
