import React from 'react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { initI18n } from '../../../lib/i18n';
import { GoalPicker } from '../goals';

beforeAll(async () => {
  await initI18n();
});

describe('Goal picker: under 18', () => {
  it('cannot pick weight loss and says why', async () => {
    const onChange = vi.fn();
    render(<GoalPicker selected={[]} primary={null} onChange={onChange} bmi={28} age={15} activity="light" />);
    const lose = screen.getAllByRole('checkbox')[0];
    expect(lose).toHaveAttribute('aria-disabled', 'true');
    await userEvent.setup().click(lose);
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText(/under 18/i)).toBeInTheDocument();
  });

  it('adults can pick it', async () => {
    const onChange = vi.fn();
    render(<GoalPicker selected={[]} primary={null} onChange={onChange} bmi={28} age={30} activity="light" />);
    await userEvent.setup().click(screen.getAllByRole('checkbox')[0]);
    expect(onChange).toHaveBeenCalledWith(['lose'], 'lose');
  });
});
