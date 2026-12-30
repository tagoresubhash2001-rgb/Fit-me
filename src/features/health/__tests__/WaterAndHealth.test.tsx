import React from 'react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { initI18n } from '../../../lib/i18n';
import { useSession } from '../../../data/session';
import { localDate } from '../../../domain/dates';

let resolveCreate: ((id: string) => void) | null = null;
const createRecordMock = vi.fn(
  () =>
    new Promise<string>((res) => {
      resolveCreate = res;
    }),
);

vi.mock('../../../data/records', () => ({
  createRecord: () => createRecordMock(),
  restore: vi.fn(),
  softDelete: vi.fn(),
  updateRecord: vi.fn(),
}));
vi.mock('../../../data/useRecords', () => ({
  useRecords: (col: string) => {
    const today = localDate(Date.now(), Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
    if (col === 'waterLogs') return { rows: [{ id: 'w1', date: today, ml: 500, timeMinutes: 600 }], loading: false };
    return { rows: [], loading: false };
  },
}));
vi.mock('../../../data/auth', () => ({ updateProfileFields: vi.fn() }));
vi.mock('../../../lib/platform', () => ({ isNative: () => false, platform: () => 'web' }));
vi.mock('../../../lib/firebase', () => ({ db: () => ({}), functions: () => ({}) }));
vi.mock('../../../data/healthSync', () => ({
  connectHealth: vi.fn(),
  healthAvailable: async () => false,
  healthAppName: () => 'healthConnect',
  healthStatus: async () => ({ availability: 'web', connected: false, granted: [], denied: [], lastSyncAt: null }),
  isHealthConnected: async () => false,
}));
vi.mock('../../../data/wearables', () => ({ syncAll: vi.fn() }));

const WaterScreen = (await import('../WaterScreen')).default;
const HealthScreen = (await import('../HealthScreen')).default;

describe('Water Screen & Health Overview', () => {
  beforeAll(async () => {
    await initI18n();
  });

  beforeEach(() => {
    createRecordMock.mockClear();
    resolveCreate = null;
    useSession.setState({
      user: { uid: 'u1' } as never,
      profile: {
        name: 'Ravi',
        country: 'IN',
        language: 'en',
        waterTargetMl: 2000,
        targets: { calories: 2000, bmr: 1600, tdee: 2000, proteinG: 120, carbsG: 220, fatG: 60, fiberG: 30, waterMl: 2000 },
      } as never,
    } as never);
  });

  it('renders dedicated /water screen with 100/150/200/250/300/500 ml presets, remaining & %, and blocks duplicate taps', () => {
    render(
      <MemoryRouter initialEntries={['/water']}>
        <WaterScreen />
      </MemoryRouter>,
    );
    for (const ml of [100, 150, 200, 250, 300, 500]) {
      expect(document.getElementById(`water-preset-${ml}`)).toBeInTheDocument();
    }
    expect(document.getElementById('water-pct')?.textContent).toContain('25%');
    expect(document.getElementById('water-remaining')?.textContent).toContain('1,500');

    const btn = document.getElementById('water-preset-250')!;
    fireEvent.click(btn);
    fireEvent.click(btn);
    expect(createRecordMock).toHaveBeenCalledTimes(1);
    resolveCreate?.('w-new');
  });

  it('renders focused Health Overview without Water/Weight/Steps/Progress tabs and prioritizes Calories Burned', () => {
    render(
      <MemoryRouter initialEntries={['/health']}>
        <Routes>
          <Route path="/health" element={<HealthScreen />} />
        </Routes>
      </MemoryRouter>,
    );
    for (const tabLabel of ['Water', 'Weight', 'Steps', 'Progress']) {
      expect(screen.queryByRole('tab', { name: tabLabel })).toBeNull();
    }
    expect(document.getElementById('calories-burned-card')).toBeInTheDocument();
    expect(document.getElementById('heart-rate-card')).toBeInTheDocument();
    expect(document.getElementById('stress-card')).toBeInTheDocument();
    expect(document.getElementById('sleep-overview-card')).toBeInTheDocument();
    expect(document.getElementById('health-metrics')).toBeInTheDocument();
  });
});
