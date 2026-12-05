import React from 'react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { initI18n } from '../../../lib/i18n';
import { useSession } from '../../../data/session';

const opened: string[] = [];
vi.mock('../../../data/webLink', () => ({ openOnWebsite: async (p: string) => void opened.push(p) }));
vi.mock('../../../lib/platform', () => ({ isNative: () => true, platform: () => 'android' }));
vi.mock('firebase/functions', () => ({ httpsCallable: () => async () => ({ data: { rows: [] } }) }));
vi.mock('firebase/firestore', () => ({ doc: () => ({}), getDocFromServer: async () => ({}) }));
vi.mock('../../../lib/firebase', () => ({ functions: () => ({}), db: () => ({}) }));

const PlansScreen = (await import('../PlansScreen')).default;

beforeAll(async () => {
  await initI18n();
});
beforeEach(() => {
  opened.length = 0;
  useSession.setState({ user: { uid: 'u1' } as never, profile: { country: 'IN', currency: 'INR', name: 'Ravi' } as never, plan: 'free', subscriptionPlan: 'free', entitlement: null, access: null } as never);
});
const renderPlans = () =>
  render(
    <MemoryRouter initialEntries={['/plans']}>
      <PlansScreen />
    </MemoryRouter>,
  );

describe('Plans screen in the app', () => {
  it('shows plans and features but never a price or currency', () => {
    const { container } = renderPlans();
    expect(screen.getAllByText('Pro').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Smart reminders').length).toBeGreaterThan(0);
    expect(container.textContent).not.toMatch(/[₹$€£]|INR|USD|per month|\d+\s*\/\s*month/i);
  });
  it('"Upgrade to Pro" opens the website pricing page (signed in with a one-time link)', async () => {
    const u = userEvent.setup();
    renderPlans();
    await u.click(screen.getByRole('button', { name: 'Upgrade to Pro' }));
    expect(opened).toEqual(['/pricing?plan=pro']);
  });
  it('a free Pro period still offers Upgrade (nothing was bought)', () => {
    useSession.setState({ plan: 'pro', subscriptionPlan: 'free' } as never);
    renderPlans();
    expect(screen.getByRole('button', { name: 'Upgrade to Pro' })).toBeInTheDocument();
  });
  it('shows the active plan with its end date and no upgrade button for it', () => {
    useSession.setState({ plan: 'pro', subscriptionPlan: 'pro', entitlement: { plan: 'pro', status: 'active', source: 'cashfree', expiresAt: Date.UTC(2027, 0, 15), period: 'monthly' } as never });
    renderPlans();
    expect(screen.getByText(/Active until/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Upgrade to Pro' })).toBeNull();
  });
});
