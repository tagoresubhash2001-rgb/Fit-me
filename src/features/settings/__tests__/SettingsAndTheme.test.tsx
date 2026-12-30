import React from 'react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { initI18n } from '../../../lib/i18n';
import { useSession } from '../../../data/session';
import { useThemeStore } from '../../../stores/theme.store';

vi.mock('firebase/firestore', () => ({
  collection: vi.fn(),
  doc: vi.fn(() => ({})),
  getDoc: vi.fn(async () => ({ exists: () => false, data: () => ({}) })),
  onSnapshot: vi.fn(() => () => undefined),
  serverTimestamp: vi.fn(),
  setDoc: vi.fn(),
}));
vi.mock('../../../lib/firebase', () => ({ db: () => ({}), functions: () => ({}) }));
vi.mock('../../../lib/platform', () => ({ isNative: () => false, platform: () => 'web' }));
vi.mock('../../../data/healthSync', () => ({
  connectHealth: vi.fn(),
  disconnectHealth: vi.fn(),
  healthAvailable: async () => false,
  healthAppName: () => 'healthConnect',
  healthStatus: async () => ({ availability: 'web', connected: false, granted: [], denied: [], lastSyncAt: null }),
  HEALTH_TYPES: [],
  openHealthSettings: vi.fn(),
  SyncCancelledError: class extends Error {},
  syncHealth: vi.fn(),
}));
vi.mock('../../../data/steps', () => ({
  phoneStepsStatus: async () => ({ supported: false, enabled: false, lastSyncAt: null }),
  enablePhoneSteps: vi.fn(),
  disablePhoneSteps: vi.fn(),
  syncPhoneSteps: vi.fn(),
}));
vi.mock('../../../data/auth', () => ({
  deleteAccount: vi.fn(),
  exportDataObject: vi.fn(),
  updateProfileFields: vi.fn(),
  authErrorKey: () => 'common.error',
  isServerUnavailable: () => false,
  isGuestUser: () => false,
  hasPhone: () => true,
}));
vi.mock('../../../data/appConfig', () => ({
  useFeatures: () => ({ deviceSync: true, reminders: false, testimonials: false }),
  useAppSettings: () => ({ androidUrl: '/download', iosUrl: '' }),
}));
vi.mock('../../../data/permissions', () => ({ openSystemSettings: vi.fn() }));
vi.mock('../ProfilePhoto', () => ({ ProfilePhoto: () => <div data-testid="profile-photo" /> }));
vi.mock('../LanguagePicker', () => ({ LanguagePicker: () => <div data-testid="lang-picker" /> }));
vi.mock('../../auth/VerifyEmailBanner', () => ({ VerifyEmailBanner: () => null }));
vi.mock('../../auth/GuestCreateAccount', () => ({ default: () => null }));
vi.mock('../../auth/LinkNumberCard', () => ({ default: () => null }));
vi.mock('../../auth/GuestSignOut', () => ({ requestSignOut: vi.fn() }));
vi.mock('../../plans/PlanPrompts', () => ({ AccessStageCard: () => null }));
vi.mock('../CareTeamCard', () => ({ CareTeamCard: () => null }));

const SettingsScreen = (await import('../SettingsScreen')).default;

describe('Customer Settings & Theme Selector', () => {
  beforeAll(async () => {
    await initI18n();
  });

  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
    useThemeStore.getState().setTheme('light');
    useSession.setState({
      user: { uid: 'u1', email: 'qa@fitme.test' } as never,
      policyLoaded: true,
      policy: { version: 1, freeLaunch: { enabled: true, countries: [] }, overrides: [], stageDays: {} },
      plan: 'free',
      profile: {
        name: 'Ravi',
        country: 'IN',
        currency: 'INR',
        timezone: 'Asia/Kolkata',
        language: 'en',
        targets: { calories: 2000, bmr: 1600, tdee: 2000, proteinG: 120, carbsG: 220, fatG: 60, fiberG: 30, waterMl: 2000 },
      } as never,
    } as never);
  });

  it('orders Settings simply for customers, omits wearable catalogue & technical permission dump, and places Theme at bottom', () => {
    render(
      <MemoryRouter>
        <SettingsScreen />
      </MemoryRouter>,
    );

    expect(document.getElementById('supported-watches')).toBeNull();
    expect(document.getElementById('perm-health')).toBeNull();
    expect(document.getElementById('diagnostics-entry')).toBeNull();
    expect(document.getElementById('settings-upgrade')).toBeNull();

    const ids = ['account', 'profile', 'preferences', 'privacy', 'devices', 'help-entry', 'theme', 'about'];
    const els = ids.map((id) => document.getElementById(id)!);
    for (const el of els) expect(el).toBeInTheDocument();
    for (let i = 1; i < els.length; i++) {
      expect(els[i - 1].compareDocumentPosition(els[i]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });

  it('switches between Light, Dark, and System Default themes and persists across store updates', () => {
    render(
      <MemoryRouter>
        <SettingsScreen />
      </MemoryRouter>,
    );
    const darkTab = screen.getByRole('tab', { name: 'Dark' });
    fireEvent.click(darkTab);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(localStorage.getItem('fit_me_theme')).toBe('dark');

    const lightTab = screen.getByRole('tab', { name: 'Light' });
    fireEvent.click(lightTab);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(localStorage.getItem('fit_me_theme')).toBe('light');

    const sysTab = screen.getByRole('tab', { name: 'System Default' });
    fireEvent.click(sysTab);
    expect(localStorage.getItem('fit_me_theme')).toBe('system');
  });
});
