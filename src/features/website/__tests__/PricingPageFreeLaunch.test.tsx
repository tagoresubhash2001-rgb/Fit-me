import React from 'react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import i18n, { initI18n } from '../../../lib/i18n';
import siteEn from '../../../locales/site.en.json';

vi.mock('../WebsiteLayout', () => ({
  WebsiteLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

const { PricingPage } = await import('../pages/PricingPage');

describe('Free Launch enforcement on PricingPage', () => {
  beforeAll(async () => {
    await initI18n();
    i18n.addResourceBundle('en', 'translation', siteEn, true, true);
  });

  it('shows all features free and renders no active Cashfree checkout triggers', () => {
    render(
      <MemoryRouter initialEntries={['/pricing']}>
        <PricingPage />
      </MemoryRouter>,
    );
    expect(document.getElementById('pricing-free-banner')).toBeInTheDocument();
    expect(document.getElementById('choose-pro')).toBeNull();
    expect(document.getElementById('choose-premium')).toBeNull();
    expect(document.getElementById('checkout-pay')).toBeNull();
    expect(screen.getAllByRole('link', { name: 'Start free' }).length).toBeGreaterThanOrEqual(3);
  });
});
