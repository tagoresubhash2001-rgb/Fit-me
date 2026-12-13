import React from 'react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { initI18n } from '../../../lib/i18n';

const calls: string[] = [];
let features = { googleSignIn: false };
let guestError: unknown = null;
let googleHangs = false;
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
    signInAsGuest: async () => {
      calls.push('guest');
      if (guestError) throw guestError;
    },
    signInWithGoogle: () => {
      calls.push('google');
      return googleHangs ? new Promise(() => undefined) : Promise.resolve();
    },
    cancelGoogleSignIn: () => calls.push('cancel-google'),
    signInWithApple: async () => calls.push('apple'),
    signInWithEmail: async () => calls.push('email'),
    signUpWithEmail: async () => calls.push('signup'),
    resetPassword: async () => undefined,
    startPhoneSignIn: async () => ({ confirm: async () => undefined, cancel: () => undefined }),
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
  guestError = null;
  googleHangs = false;
});

describe('Sign-in screen (guest entry, Google hidden)', () => {
  it('Google is hidden when its feature is off', async () => {
    const u = userEvent.setup();
    render(<SignInScreen />);
    expect(screen.queryByText('Continue with Google')).toBeNull();
    await u.click(screen.getByRole('button', { name: 'Get started' }));
    expect(calls).toEqual(['guest']);
    await u.click(screen.getByRole('button', { name: 'I already have an account' }));
    expect(screen.getByRole('button', { name: /email/i })).toBeInTheDocument();
    expect(document.getElementById('auth-google')).toBeNull();
  });

  it('the admin switch shows Google again for returning users', async () => {
    features = { googleSignIn: true };
    const u = userEvent.setup();
    render(<SignInScreen />);
    await u.click(screen.getByRole('button', { name: 'I already have an account' }));
    expect(document.getElementById('auth-google')).not.toBeNull();
  });

  it('a Firebase error is shown as a friendly sentence, never the raw code', async () => {
    guestError = Object.assign(new Error('Firebase: Error (auth/admin-restricted-operation).'), { code: 'auth/admin-restricted-operation' });
    const u = userEvent.setup();
    render(<SignInScreen />);
    await u.click(screen.getByRole('button', { name: 'Get started' }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/not available right now/);
    expect(alert.textContent).not.toMatch(/auth\/|Firebase/);
  });

  it('waiting for Google never locks Get started or the other sign-in ways', async () => {
    features = { googleSignIn: true };
    googleHangs = true;
    const u = userEvent.setup();
    render(<SignInScreen />);
    await u.click(document.getElementById('auth-google')!);
    expect(screen.getByRole('button', { name: 'Get started' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'I already have an account' })).toBeEnabled();
    await u.click(screen.getByRole('button', { name: 'Get started' }));
    expect(calls).toEqual(['google', 'cancel-google', 'guest']);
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
