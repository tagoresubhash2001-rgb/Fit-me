import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { initI18n } from '../../../lib/i18n';
import { useSession } from '../../../data/session';
import { GuestUpgradePrompt, GUEST_PROMPT_SNOOZE_MS } from '../GuestUpgradePrompt';

const setUser = (u: Record<string, unknown> | null) => useSession.setState({ user: u as never });
const view = () => render(<MemoryRouter><GuestUpgradePrompt /></MemoryRouter>);

beforeAll(async () => {
  await initI18n();
});
beforeEach(() => {
  localStorage.clear();
});

describe('Guest upgrade prompt (existing guests)', () => {
  it('asks an existing guest to add a phone number or email', () => {
    setUser({ uid: 'g1', isAnonymous: true });
    view();
    expect(screen.getByText('Keep your FitMe data safe')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add phone or email' })).toBeInTheDocument();
  });

  it('is never shown to a real account', () => {
    setUser({ uid: 'u1', isAnonymous: false, email: 'a@b.co' });
    view();
    expect(document.getElementById('guest-upgrade-prompt')).toBeNull();
  });

  it('"Later" hides it for three days, then it comes back', async () => {
    setUser({ uid: 'g2', isAnonymous: true });
    const u = userEvent.setup();
    const first = view();
    await u.click(screen.getByRole('button', { name: 'Later' }));
    expect(document.getElementById('guest-upgrade-prompt')).toBeNull();
    first.unmount();
    view();
    expect(document.getElementById('guest-upgrade-prompt')).toBeNull();
    localStorage.setItem('fit_me_guest_prompt_hidden_until:g2', String(Date.now() - 1));
    expect(GUEST_PROMPT_SNOOZE_MS).toBe(3 * 24 * 3600 * 1000);
    document.body.innerHTML = '';
    view();
    expect(document.getElementById('guest-upgrade-prompt')).not.toBeNull();
  });
});
