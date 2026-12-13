import { describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({
  listeners: {} as Record<string, (e: unknown) => void>,
  signInWithPhoneNumber: vi.fn(),
  render: vi.fn(async () => 1),
}));

vi.mock('firebase/auth', async (orig) => {
  const actual = await orig<typeof import('firebase/auth')>();
  return {
    ...actual,
    RecaptchaVerifier: class {
      render = m.render;
      clear() {}
    },
    signInWithPhoneNumber: m.signInWithPhoneNumber,
  };
});
vi.mock('../../../lib/firebase', () => ({
  auth: () => ({ currentUser: null }),
  db: () => ({}),
  functions: () => ({}),
  flushPendingWrites: async () => undefined,
  markLocalDataForClearing: () => undefined,
}));
vi.mock('../../../lib/platform', () => ({ isNative: () => true, platform: () => 'android' }));
vi.mock('../../../lib/errors', () => ({ reportError: () => undefined }));
vi.mock('@capacitor-firebase/authentication', () => ({
  FirebaseAuthentication: {
    addListener: async (name: string, fn: (e: unknown) => void) => {
      m.listeners[name] = fn;
      return { remove: async () => undefined };
    },
    // Play services verifies the number instantly: no SMS, no code.
    signInWithPhoneNumber: async () => {
      setTimeout(() => m.listeners.phoneVerificationCompleted?.({ user: null, credential: null }), 0);
    },
  },
}));

import { startPhoneSignIn } from '../../../data/auth';

describe('Android phone sign-in: instant verification', () => {
  it('sends the code the web way instead of failing', async () => {
    document.body.innerHTML = '<div id="phone-box"></div>';
    const confirm = vi.fn(async () => ({ user: { uid: 'p1' } }));
    m.signInWithPhoneNumber.mockResolvedValue({ confirm });
    const v = await startPhoneSignIn('+919550089689', 'phone-box');
    expect(m.signInWithPhoneNumber).toHaveBeenCalledOnce();
    expect(m.signInWithPhoneNumber.mock.calls[0][1]).toBe('+919550089689');
    await v.confirm('123456');
    expect(confirm).toHaveBeenCalledWith('123456');
  });
});
