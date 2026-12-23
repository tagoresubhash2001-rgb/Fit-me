import { describe, expect, it, vi } from 'vitest';
import { handleBack, pushBackHandler } from '../backButton';

describe('phone Back button', () => {
  it('does nothing special when nothing is open', () => {
    expect(handleBack()).toBe(false);
  });
  it('closes the newest thing first, then the one under it', () => {
    const first = vi.fn();
    const second = vi.fn();
    const offFirst = pushBackHandler(first);
    const offSecond = pushBackHandler(second);
    expect(handleBack()).toBe(true);
    expect(second).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
    offSecond();
    expect(handleBack()).toBe(true);
    expect(first).toHaveBeenCalledTimes(1);
    offFirst();
    expect(handleBack()).toBe(false);
  });
  it('removing a handler twice is harmless', () => {
    const off = pushBackHandler(() => undefined);
    off();
    off();
    expect(handleBack()).toBe(false);
  });
});
