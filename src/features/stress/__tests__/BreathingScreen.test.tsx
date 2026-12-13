import { beforeAll, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { initI18n } from '../../../lib/i18n';
import BreathingScreen from '../BreathingScreen';

beforeAll(async () => {
  await initI18n();
});

describe('BreathingScreen', () => {
  it('guides through breathing phases and can be stopped', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<BreathingScreen />);
    expect(screen.getByRole('status')).toHaveTextContent('Choose a pattern');
    await user.click(screen.getByRole('button', { name: 'Start' }));
    expect(screen.getByRole('status')).toHaveTextContent('Breathe in');
    await act(async () => {
      vi.advanceTimersByTime(4500);
    });
    expect(screen.getByRole('status')).toHaveTextContent('Breathe out');
    await user.click(screen.getByRole('button', { name: 'Stop' }));
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
    vi.useRealTimers();
  });
});
