import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { initI18n } from '../../../lib/i18n';

const calls: Array<[string, unknown]> = [];
let confirmError: unknown = null;
vi.mock('../../../lib/errors', () => ({ reportError: () => undefined }));
vi.mock('../../../data/auth', async () => {
  const real = await vi.importActual<typeof import('../../../data/auth')>('../../../data/auth');
  return {
    authErrorKey: real.authErrorKey,
    isAlreadyInUse: real.isAlreadyInUse,
    startPhoneSignIn: async (phone: string, _host: string, opts: unknown) => {
      calls.push(['send', { phone, opts }]);
      return {
        confirm: async (code: string) => {
          calls.push(['confirm', code]);
          if (confirmError) throw confirmError;
        },
        cancel: () => undefined,
      };
    },
  };
});

const LinkNumberCard = (await import('../LinkNumberCard')).default;

beforeAll(async () => {
  await initI18n();
});
beforeEach(() => {
  calls.length = 0;
  confirmError = null;
});

describe('Add mobile number (Google / email accounts)', () => {
  it('links the number to the signed-in account with an SMS code', async () => {
    const u = userEvent.setup();
    render(<LinkNumberCard />);
    await u.click(screen.getByRole('button', { name: 'Add mobile number' }));
    await u.type(screen.getByLabelText(/mobile number/i), '+91 98765 43210');
    await u.click(screen.getByRole('button', { name: /send code/i }));
    expect(calls[0]).toEqual(['send', { phone: '+919876543210', opts: { link: true } }]);
    await u.type(screen.getByLabelText('6-digit code'), '123456');
    await u.click(screen.getByRole('button', { name: /verify/i }));
    expect(calls[1]).toEqual(['confirm', '123456']);
    expect(screen.getByRole('button', { name: 'Add mobile number' })).toBeInTheDocument();
  });

  it('explains when the number belongs to another account', async () => {
    confirmError = Object.assign(new Error('x'), { code: 'auth/credential-already-in-use' });
    const u = userEvent.setup();
    render(<LinkNumberCard />);
    await u.click(screen.getByRole('button', { name: 'Add mobile number' }));
    await u.type(screen.getByLabelText(/mobile number/i), '+919876543210');
    await u.click(screen.getByRole('button', { name: /send code/i }));
    await u.type(screen.getByLabelText('6-digit code'), '123456');
    await u.click(screen.getByRole('button', { name: /verify/i }));
    expect(screen.getByRole('alert')).toHaveTextContent('already belongs to another FitMe account');
  });
});

describe('Add mobile number: country code', () => {
  it('defaults to +91 and checks the Indian number before sending', async () => {
    const u = userEvent.setup();
    render(<LinkNumberCard />);
    await u.click(screen.getByRole('button', { name: 'Add mobile number' }));
    expect((screen.getByLabelText('Country code') as HTMLSelectElement).value).toBe('+91');
    await u.type(screen.getByLabelText('Mobile number'), '12345');
    await u.click(screen.getByRole('button', { name: /send code/i }));
    expect(calls).toEqual([]);
    expect(screen.getByText(/10-digit mobile number starting with 6, 7, 8 or 9/)).toBeInTheDocument();
    await u.clear(screen.getByLabelText('Mobile number'));
    await u.type(screen.getByLabelText('Mobile number'), '95500 89689');
    await u.click(screen.getByRole('button', { name: /send code/i }));
    expect(calls[0]).toEqual(['send', { phone: '+919550089689', opts: { link: true } }]);
  });
});
