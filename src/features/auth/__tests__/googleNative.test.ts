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
// Like a real Capacitor plugin: every property is a method, "then" included (a call that never answers).
vi.mock('@capacitor-firebase/authentication', () => ({
  FirebaseAuthentication: new Proxy(
    {},
    { get: (_t, prop) => (prop === 'signInWithGoogle' ? mocks.native : () => new Promise(() => undefined)) },
  ),
}));

import { authErrorKey, cancelGoogleSignIn, GOOGLE_SHEET_TIMEOUT_MS, signInWithGoogle } from '../../../data/auth';

const token = { credential: { idToken: 'id-token', accessToken: null } };
const never = () => new Promise(() => undefined);

beforeEach(() => {
  mocks.native.mockReset();
  mocks.signInWithCredential.mockClear();
  vi.useRealTimers();
});

describe('Android Google sign-in never hangs the app', () => {
  it('uses the Google sheet when it answers', async () => {
    mocks.native.mockResolvedValueOnce(token);
    await signInWithGoogle();
    expect(mocks.native).toHaveBeenCalledTimes(1);
    expect(mocks.native.mock.calls[0][0]).toEqual({ skipNativeAuth: true });
    expect(mocks.signInWithCredential).toHaveBeenCalledTimes(1);
  });

  it('falls back to the classic account picker when the sheet has no account or fails', async () => {
    mocks.native.mockRejectedValueOnce(new Error('No credentials available')).mockResolvedValueOnce(token);
    await signInWithGoogle();
    expect(mocks.native.mock.calls[1][0]).toEqual({ skipNativeAuth: true, useCredentialManager: false });
    expect(mocks.signInWithCredential).toHaveBeenCalledTimes(1);
  });

  it('falls back to the classic picker when the sheet never answers', async () => {
    vi.useFakeTimers();
    mocks.native.mockImplementationOnce(never).mockResolvedValueOnce(token);
    const p = signInWithGoogle();
    await vi.advanceTimersByTimeAsync(GOOGLE_SHEET_TIMEOUT_MS + 10);
    await p;
    expect(mocks.native).toHaveBeenCalledTimes(2);
    expect(mocks.signInWithCredential).toHaveBeenCalledTimes(1);
  });

  it('closing the sheet is a cancel, with no second picker', async () => {
    mocks.native.mockRejectedValueOnce(new Error('activity is cancelled by the user.'));
    await expect(signInWithGoogle()).rejects.toThrow(/cancel/);
    expect(mocks.native).toHaveBeenCalledTimes(1);
  });

  it('gives up with a clear message when nothing answers at all', async () => {
    vi.useFakeTimers();
    mocks.native.mockImplementation(never);
    const p = signInWithGoogle().catch((e) => e);
    await vi.advanceTimersByTimeAsync(GOOGLE_SHEET_TIMEOUT_MS + 90_000 + 10);
    expect(authErrorKey(await p)).toBe('auth.errors.googleTimeout');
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
