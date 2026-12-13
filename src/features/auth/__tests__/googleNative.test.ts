import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  native: vi.fn(),
  signInWithCredential: vi.fn(async () => ({ user: { uid: 'g1' } })),
}));

vi.mock('firebase/auth', async (orig) => {
  const actual = await orig<typeof import('firebase/auth')>();
  return { ...actual, signInWithCredential: mocks.signInWithCredential };
});
vi.mock('../../../lib/firebase', () => ({
  auth: () => ({}),
  db: () => ({}),
  functions: () => ({}),
  flushPendingWrites: async () => undefined,
  markLocalDataForClearing: () => undefined,
}));
vi.mock('../../../lib/platform', () => ({ isNative: () => true, platform: () => 'android' }));
vi.mock('../../../lib/errors', () => ({ reportError: () => undefined }));
vi.mock('@capacitor-firebase/authentication', () => ({ FirebaseAuthentication: { signInWithGoogle: mocks.native } }));

import { authErrorKey, cancelGoogleSignIn, GOOGLE_SHEET_TIMEOUT_MS, signInWithGoogle } from '../../../data/auth';

const token = { credential: { idToken: 'id-token', accessToken: null } };
const never = () => new Promise(() => undefined);

beforeEach(() => {
  mocks.native.mockReset();
  mocks.signInWithCredential.mockClear();
  vi.useRealTimers();
});

describe('Android Google sign-in never hangs the app', () => {
  it('opens the classic Google account picker first', async () => {
    mocks.native.mockResolvedValueOnce(token);
    await signInWithGoogle();
    expect(mocks.native).toHaveBeenCalledTimes(1);
    expect(mocks.native.mock.calls[0][0]).toEqual({ skipNativeAuth: true, useCredentialManager: false });
    expect(mocks.signInWithCredential).toHaveBeenCalledTimes(1);
  });

  it('falls back to the Google sheet when the picker fails', async () => {
    mocks.native.mockRejectedValueOnce(new Error('10: Developer error')).mockResolvedValueOnce(token);
    await signInWithGoogle();
    expect(mocks.native.mock.calls[1][0]).toEqual({ skipNativeAuth: true });
    expect(mocks.signInWithCredential).toHaveBeenCalledTimes(1);
  });

  it('the sheet fallback is bounded too', async () => {
    vi.useFakeTimers();
    mocks.native.mockRejectedValueOnce(new Error('picker failed')).mockImplementationOnce(never);
    const p = signInWithGoogle().catch((e) => e);
    await vi.advanceTimersByTimeAsync(GOOGLE_SHEET_TIMEOUT_MS + 10);
    expect(authErrorKey(await p)).toBe('auth.errors.googleTimeout');
  });

  it('closing the picker is a cancel, with no second sheet', async () => {
    mocks.native.mockRejectedValueOnce(new Error('12501: Sign in action cancelled'));
    await expect(signInWithGoogle()).rejects.toThrow(/cancel/i);
    expect(mocks.native).toHaveBeenCalledTimes(1);
  });

  it('gives up with a clear message when nothing answers at all', async () => {
    vi.useFakeTimers();
    mocks.native.mockImplementation(never);
    const p = signInWithGoogle().catch((e) => e);
    await vi.advanceTimersByTimeAsync(90_000 + 10);
    expect(authErrorKey(await p)).toBe('auth.errors.googleTimeout');
    expect(mocks.native).toHaveBeenCalledTimes(1);
  });

  it('a late answer after Cancel never signs in', async () => {
    let answer!: (v: unknown) => void;
    mocks.native.mockImplementationOnce(() => new Promise((r) => (answer = r)));
    const p = signInWithGoogle();
    await vi.waitFor(() => expect(mocks.native).toHaveBeenCalled());
    cancelGoogleSignIn();
    answer(token);
    await expect(p).rejects.toMatchObject({ code: 'auth/cancelled' });
    expect(mocks.signInWithCredential).not.toHaveBeenCalled();
  });
});
