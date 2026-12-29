import React from 'react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { initI18n } from '../../../lib/i18n';
import { useSession } from '../../../data/session';
import { localDate } from '../../../domain/dates';

const navigateMock = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { ...actual, useNavigate: () => navigateMock };
});

let foodRows: Array<{ date: string; nutrients: { calories: number; proteinG: number; carbsG: number; fatG: number; fiberG: number } }> = [];
let workoutRows: Array<{ date: string; durationMin: number; caloriesEst: number }> = [];

vi.mock('../../../data/useRecords', () => ({
  useRecords: (col: string) => {
    if (col === 'foodLogs') return { rows: foodRows, loading: false };
    if (col === 'workoutLogs') return { rows: workoutRows, loading: false };
    return { rows: [], loading: false };
  },
}));
vi.mock('../../../data/appConfig', () => ({
  useContent: () => ({ homeSections: [], announcements: [], banners: [] }),
  useFeatures: () => ({ upgradePrompt: true, ai: true, coach: true, planner: true, store: true, deviceSync: true }),
}));
vi.mock('../../../data/steps', () => ({ useLivePhoneSteps: () => 0 }));
vi.mock('../../../lib/platform', () => ({ isNative: () => false, platform: () => 'web' }));
vi.mock('../../../lib/firebase', () => ({ db: () => ({}), functions: () => ({}) }));
vi.mock('firebase/firestore', () => ({ collection: () => ({}), limit: () => ({}), orderBy: () => ({}), query: () => ({}), onSnapshot: () => () => undefined }));
vi.mock('../Banners', () => ({ Announcements: () => null, ContentBanners: () => null }));
vi.mock('../StepsHelp', () => ({ StepsHelp: () => null }));
vi.mock('../../auth/VerifyEmailBanner', () => ({ VerifyEmailBanner: () => null }));
vi.mock('../../auth/GuestUpgradePrompt', () => ({ GuestUpgradePrompt: () => null }));
vi.mock('../../settings/ReminderSettings', () => ({ ReminderPrimerCard: () => null }));
vi.mock('../../points/PointsCard', () => ({ PointsCard: () => null }));

const HomeScreen = (await import('../HomeScreen')).default;

describe('Home Dual Calorie Ring', () => {
  const today = localDate(Date.now(), Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');

  beforeAll(async () => {
    await initI18n();
  });

  beforeEach(() => {
    navigateMock.mockReset();
    foodRows = [];
    workoutRows = [];
    useSession.setState({
      user: { uid: 'u1', emailVerified: true } as never,
      profile: {
        name: 'Ravi',
        country: 'IN',
        language: 'en',
        coach: 'jai',
        heightCm: 170,
        weightKg: 70,
        targets: { calories: 2000, bmr: 1600, tdee: 2400, proteinG: 120, carbsG: 220, fatG: 60, fiberG: 30, waterMl: 2500 },
        stepTarget: 8000,
        waterTargetMl: 2500,
      } as never,
      plan: 'pro',
      policyLoaded: true,
    } as never);
  });

  const renderHome = () =>
    render(
      <MemoryRouter>
        <HomeScreen />
      </MemoryRouter>,
    );

  it('uses outer green ring for calories burned and inner semantic red ring for calories consumed (<85%)', () => {
    foodRows = [{ date: today, nutrients: { calories: 1000, proteinG: 50, carbsG: 120, fatG: 30, fiberG: 12 } }];
    workoutRows = [{ date: today, durationMin: 30, caloriesEst: 200 }];
    const { container } = renderHome();
    const outer = container.querySelector('[data-ring-tone]');
    const inner = container.querySelector('[data-inner-tone]');
    expect(outer?.getAttribute('data-ring-tone')).toBe('steps');
    expect(inner?.getAttribute('data-inner-tone')).toBe('consumed');
    expect(screen.getByText('Remaining')).toBeInTheDocument();
  });

  it('switches outer ring to completed green when burned reaches goal and inner ring to warning/over red', () => {
    foodRows = [{ date: today, nutrients: { calories: 1850, proteinG: 80, carbsG: 200, fatG: 50, fiberG: 20 } }];
    workoutRows = [{ date: today, durationMin: 60, caloriesEst: 500 }];
    const { container, rerender } = renderHome();
    expect(container.querySelector('[data-ring-tone]')?.getAttribute('data-ring-tone')).toBe('stepsComplete');
    expect(container.querySelector('[data-inner-tone]')?.getAttribute('data-inner-tone')).toBe('consumedWarn');

    foodRows = [{ date: today, nutrients: { calories: 2250, proteinG: 90, carbsG: 240, fatG: 65, fiberG: 22 } }];
    rerender(
      <MemoryRouter>
        <HomeScreen />
      </MemoryRouter>,
    );
    expect(container.querySelector('[data-inner-tone]')?.getAttribute('data-inner-tone')).toBe('danger');
    expect(screen.getByText('Over by')).toBeInTheDocument();
  });

  it('navigates to Nutrition & Activity (/food) when tapping the calorie ring', () => {
    renderHome();
    fireEvent.click(document.getElementById('calories-ring-button')!);
    expect(navigateMock).toHaveBeenCalledWith('/food');
  });
});
