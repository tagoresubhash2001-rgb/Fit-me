import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { initI18n } from '../../../lib/i18n';

const calls: string[] = [];
let linkError: unknown = null;
vi.mock('../../../lib/errors', () => ({ reportError: () => calls.push('reported') }));
vi.mock('../../../data/auth', async () => {
  const real = await vi.importActual<typeof import('../../../data/auth')>('../../../data/auth');
  return {
    authErrorKey: real.authErrorKey,
    isAlreadyInUse: real.isAlreadyInUse,
    createAccountWithEmail: async (email: string) => {
      calls.push(`link:${email}`);
      if (linkError) throw linkError;
    },
    startPhoneSignIn: async (phone: string, _id: string, opts: { link?: boolean }) => {
      calls.push(`phone:${phone}:${opts.link ? 'link' : 'signin'}`);
      return {
        confirm: async () => {
          calls.push('confirm');
          if (linkError) throw linkError;
        },
        cancel: () => undefined,
      };
    },
  };
});

const GuestCreateAccount = (await import('../GuestCreateAccount')).default;

beforeAll(async () => {
  await initI18n();
});
beforeEach(() => {
  calls.length = 0;
  linkError = null;
});

describe('Guest: Create account', () => {
  it('links an email and password to the guest account', async () => {
    const u = userEvent.setup();
    render(<GuestCreateAccount />);
    await u.click(screen.getByRole('button', { name: 'Use email' }));
    await u.type(screen.getByLabelText('Email'), 'asha@example.com');
    await u.type(screen.getByLabelText(/^Password/), 'a-long-password');
    await u.click(screen.getByRole('button', { name: 'Create account' }));
    expect(calls).toEqual(['link:asha@example.com']);
  });

  it('an email that already has an account is refused clearly, nothing is merged', async () => {
    linkError = Object.assign(new Error('Firebase: Error (auth/email-already-in-use).'), { code: 'auth/email-already-in-use' });
    const u = userEvent.setup();
    render(<GuestCreateAccount />);
    await u.click(screen.getByRole('button', { name: 'Use email' }));
    await u.type(screen.getByLabelText('Email'), 'taken@example.com');
    await u.type(screen.getByLabelText(/^Password/), 'a-long-password');
    await u.click(screen.getByRole('button', { name: 'Create account' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('This email already has a FitMe account');
    expect(alert.textContent).not.toMatch(/auth\/|Firebase/);
    expect(calls).not.toContain('reported');
  });

  it('links a phone number with an SMS code (link mode, not a new sign-in)', async () => {
    const u = userEvent.setup();
    render(<GuestCreateAccount />);
    await u.click(screen.getByRole('button', { name: 'Use phone number' }));
    await u.type(screen.getByLabelText(/^Mobile number/), '+919876543210');
    await u.click(screen.getByRole('button', { name: /send code/i }));
    await u.type(await screen.findByLabelText(/^6-digit code/), '123456');
    await u.click(screen.getByRole('button', { name: 'Verify' }));
    expect(calls).toEqual(['phone:+919876543210:link', 'confirm']);
  });

  it('a number that already has an account gets its own message', async () => {
    linkError = Object.assign(new Error('Firebase: Error (auth/credential-already-in-use).'), { code: 'auth/credential-already-in-use' });
    const u = userEvent.setup();
    render(<GuestCreateAccount />);
    await u.click(screen.getByRole('button', { name: 'Use phone number' }));
    await u.type(screen.getByLabelText(/^Mobile number/), '+919876543210');
    await u.click(screen.getByRole('button', { name: /send code/i }));
    await u.type(await screen.findByLabelText(/^6-digit code/), '123456');
    await u.click(screen.getByRole('button', { name: 'Verify' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('This number already has a FitMe account');
  });
});
