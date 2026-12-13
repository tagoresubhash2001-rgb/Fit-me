import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { initI18n } from '../../../lib/i18n';
import { useSession } from '../../../data/session';

const calls: string[] = [];
let verifiedAfterCheck = false;
let sendError: unknown = null;
vi.mock('../../../lib/errors', () => ({ reportError: () => calls.push('reported') }));
vi.mock('../../../data/auth', async () => {
  const real = await vi.importActual<typeof import('../../../data/auth')>('../../../data/auth');
  return {
    authErrorKey: real.authErrorKey,
    lastVerificationSentAt: () => null,
    sendVerificationEmail: async () => {
      calls.push('send');
      if (sendError) throw sendError;
    },
    refreshVerification: async () => {
      calls.push('check');
      return verifiedAfterCheck;
    },
  };
});

const { VerifyEmailBanner } = await import('../VerifyEmailBanner');
const emailUser = (over: Record<string, unknown> = {}) =>
  ({ uid: 'u1', isAnonymous: false, email: 'asha@example.com', emailVerified: false, phoneNumber: null, providerData: [{ providerId: 'password' }], ...over }) as never;

beforeAll(async () => {
  await initI18n();
});
beforeEach(() => {
  calls.length = 0;
  verifiedAfterCheck = false;
  sendError = null;
  sessionStorage.clear();
  useSession.setState({ user: emailUser(), accessPending: true, authRev: 0 });
});

describe('Verify email banner', () => {
  it('shows for an unverified email account waiting for its free week', () => {
    render(<VerifyEmailBanner />);
    expect(screen.getByText('Verify your email to unlock your free Pro week')).toBeInTheDocument();
    expect(screen.getByText(/asha@example\.com/)).toBeInTheDocument();
  });

  it('stays hidden for guests, verified accounts and older accounts', () => {
    useSession.setState({ user: emailUser({ isAnonymous: true, email: null, providerData: [] }) });
    const { container, rerender } = render(<VerifyEmailBanner />);
    expect(container.textContent).toBe('');
    useSession.setState({ user: emailUser({ emailVerified: true }) });
    rerender(<VerifyEmailBanner />);
    expect(container.textContent).toBe('');
    useSession.setState({ user: emailUser(), accessPending: false });
    rerender(<VerifyEmailBanner />);
    expect(container.textContent).toBe('');
  });

  it('Resend sends once, then waits 60 seconds', async () => {
    const u = userEvent.setup();
    render(<VerifyEmailBanner />);
    await u.click(screen.getByRole('button', { name: 'Resend email' }));
    expect(calls).toEqual(['send']);
    expect(await screen.findByRole('status')).toHaveTextContent('We sent a new link to asha@example.com.');
    expect(screen.getByRole('button', { name: /Resend in \d+s/ })).toBeDisabled();
  });

  it("Firebase's own email limit shows a calm message and starts the wait", async () => {
    sendError = Object.assign(new Error('Firebase: Error (auth/too-many-requests).'), { code: 'auth/too-many-requests' });
    const u = userEvent.setup();
    render(<VerifyEmailBanner />);
    await u.click(screen.getByRole('button', { name: 'Resend email' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Too many emails were sent');
    expect(screen.getByRole('button', { name: /Resend in \d+s/ })).toBeDisabled();
    expect(calls).not.toContain('reported');
  });

  it("I've verified: not yet tells the user what to do", async () => {
    const u = userEvent.setup();
    render(<VerifyEmailBanner />);
    await u.click(screen.getByRole('button', { name: "I've verified" }));
    expect(calls).toEqual(['check']);
    expect(await screen.findByRole('alert')).toHaveTextContent('not verified yet');
  });

  it("I've verified: confirms the free week started", async () => {
    verifiedAfterCheck = true;
    const u = userEvent.setup();
    render(<VerifyEmailBanner />);
    await u.click(screen.getByRole('button', { name: "I've verified" }));
    expect(await screen.findByText('Email verified. Your free Pro week has started.')).toBeInTheDocument();
  });

  it('closing hides it for the rest of the visit', async () => {
    const u = userEvent.setup();
    const { container, unmount } = render(<VerifyEmailBanner />);
    await u.click(screen.getByRole('button', { name: 'Close' }));
    expect(container.textContent).toBe('');
    unmount();
    const again = render(<VerifyEmailBanner />);
    expect(again.container.textContent).toBe('');
  });
});
