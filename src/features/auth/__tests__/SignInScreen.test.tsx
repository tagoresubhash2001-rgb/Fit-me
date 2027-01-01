import React from 'react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { initI18n } from '../../../lib/i18n';

const calls: string[] = [];
let features = { googleSignIn: false };
let googleError: unknown = null;
let googleHangs = false;
const phoneSend: { resolve?: (v: unknown) => void } = {};
vi.mock('../../../data/appConfig', () => ({
  useContent: () => ({ tagline: {} }),
  useFeatures: () => features,
}));
vi.mock('../../../lib/env', () => ({ isConfigured: () => true }));
vi.mock('../../../lib/errors', () => ({ reportError: () => calls.push('reported') }));
vi.mock('../../../data/auth', async () => {
  const real = await vi.importActual<typeof import('../../../data/auth')>('../../../data/auth');
  return {
    authErrorKey: real.authErrorKey,
    googleSignInEnabled: (on: boolean) => on,
    appleSignInAvailable: () => false,
    signInWithGoogle: () => {
      calls.push('google');
      if (googleError) return Promise.reject(googleError);
      return googleHangs ? new Promise(() => undefined) : Promise.resolve();
    },
    cancelGoogleSignIn: () => calls.push('cancel-google'),
    signInWithApple: async () => calls.push('apple'),
    signInWithEmail: async () => calls.push('email'),
    signUpWithEmail: async () => calls.push('signup'),
    resetPassword: async () => undefined,
    startPhoneSignIn: () =>
      new Promise((resolve) => {
        calls.push('send');
        phoneSend.resolve = resolve;
      }),
    cancelPhoneSignIn: () => calls.push('cancel-phone'),
    consumeRedirectError: () => null,
  };
});
vi.mock('../../settings/LanguagePicker', () => ({ LanguagePicker: () => null }));

const SignInScreen = (await import('../SignInScreen')).default;

beforeAll(async () => {
  await initI18n();
});
beforeEach(() => {
  calls.length = 0;
  features = { googleSignIn: false };
  googleError = null;
  googleHangs = false;
});

// These tests are about the sign-in screen itself: the device has already chosen its language.
beforeEach(() => localStorage.setItem('fit_me_language_chosen', '1'));

describe('Sign-in screen (no guest entry since Dec 2026)', () => {
  it('offers no guest entry: only Google, phone and email', async () => {
    features = { googleSignIn: true };
    render(<SignInScreen />);
    expect(screen.queryByRole('button', { name: 'Get started' })).toBeNull();
    expect(document.getElementById('auth-guest')).toBeNull();
    expect(screen.getByRole('button', { name: 'Continue with Google' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Continue with phone' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Continue with email' })).toBeInTheDocument();
  });

  it('Google is hidden when its feature is off; phone and email stay', async () => {
    render(<SignInScreen />);
    expect(screen.queryByText('Continue with Google')).toBeNull();
    expect(screen.getByRole('button', { name: 'Continue with phone' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Continue with email' })).toBeEnabled();
  });

  it('a Firebase error is shown as a friendly sentence, never the raw code', async () => {
    features = { googleSignIn: true };
    googleError = Object.assign(new Error('Firebase: Error (auth/admin-restricted-operation).'), { code: 'auth/admin-restricted-operation' });
    const u = userEvent.setup();
    render(<SignInScreen />);
    await u.click(document.getElementById('auth-google')!);
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/not available right now/);
    expect(alert.textContent).not.toMatch(/auth\/|Firebase/);
  });

  it('waiting for Google never locks phone or email sign-in', async () => {
    features = { googleSignIn: true };
    googleHangs = true;
    const u = userEvent.setup();
    render(<SignInScreen />);
    await u.click(document.getElementById('auth-google')!);
    expect(screen.getByRole('button', { name: 'Continue with phone' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Continue with email' })).toBeEnabled();
    await u.click(screen.getByRole('button', { name: 'Continue with email' }));
    expect(calls).toEqual(['google', 'cancel-google']);
    expect(screen.getByLabelText('Email')).toBeInTheDocument();
  });

  it('Cancel stops waiting for Google and frees the button', async () => {
    features = { googleSignIn: true };
    googleHangs = true;
    const u = userEvent.setup();
    render(<SignInScreen />);
    await u.click(document.getElementById('auth-google')!);
    await u.click(screen.getByRole('button', { name: 'Stop waiting for Google' }));
    expect(calls).toEqual(['google', 'cancel-google']);
    expect(document.getElementById('auth-google')).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Stop waiting for Google' })).toBeNull();
  });
});

describe('Sign-in screen: mobile number on the first screen', () => {
  it('opens the phone form from the first screen and Back returns there', async () => {
    const u = userEvent.setup();
    render(<SignInScreen />);
    await u.click(screen.getByRole('button', { name: 'Continue with phone' }));
    expect(screen.getByRole('button', { name: /send code/i })).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('button', { name: 'Continue with phone' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /send code/i })).toBeNull();
  });
});

describe('Sign-in screen: Cancel while the code is being sent', () => {
  it('a code that arrives after Cancel is ignored (stays on the number step)', async () => {
    const u = userEvent.setup();
    render(<SignInScreen />);
    await u.click(screen.getByRole('button', { name: 'Continue with phone' }));
    await u.type(screen.getByLabelText('Mobile number'), '9550089689');
    await u.click(screen.getByRole('button', { name: /send code/i }));
    expect(calls).toContain('send');
    await u.click(screen.getByRole('button', { name: 'Cancel' }));
    let cancelled = false;
    phoneSend.resolve?.({ confirm: async () => undefined, cancel: () => (cancelled = true) });
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByLabelText('6-digit code')).toBeNull();
    expect(cancelled).toBe(true);
    expect(calls).toContain('cancel-phone');
  });

  it('without Cancel the code step opens', async () => {
    const u = userEvent.setup();
    render(<SignInScreen />);
    await u.click(screen.getByRole('button', { name: 'Continue with phone' }));
    await u.type(screen.getByLabelText('Mobile number'), '9550089689');
    await u.click(screen.getByRole('button', { name: /send code/i }));
    phoneSend.resolve?.({ confirm: async () => undefined, cancel: () => undefined });
    expect(await screen.findByLabelText('6-digit code')).toBeInTheDocument();
  });
});
