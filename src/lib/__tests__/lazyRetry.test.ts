import { describe, expect, it, vi } from 'vitest';
import { retryImport } from '../lazyRetry';

describe('retryImport', () => {
  it('tries once more when the module download was interrupted', async () => {
    const load = vi.fn().mockRejectedValueOnce(new TypeError('error loading dynamically imported module: /x.js')).mockResolvedValueOnce({ default: 1 });
    await expect(retryImport(load, 0)()).resolves.toEqual({ default: 1 });
    expect(load).toHaveBeenCalledTimes(2);
  });
  it('does not retry other errors', async () => {
    const load = vi.fn().mockRejectedValue(new Error('boom'));
    await expect(retryImport(load, 0)()).rejects.toThrow('boom');
    expect(load).toHaveBeenCalledTimes(1);
  });
});
