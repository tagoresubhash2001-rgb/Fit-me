import { describe, expect, it, vi } from 'vitest';
import {
  CapabilityTimeoutError,
  buildCapabilityProfile,
  classifyOem,
  isAggressiveBatteryOem,
  safeCapability,
  singleFlight,
  withTimeout,
} from './capabilities';

describe('capabilities helpers', () => {
  it('resolves within timeout and clears timer', async () => {
    const val = await withTimeout(Promise.resolve('ok'), 500, 'test_op');
    expect(val).toBe('ok');
  });

  it('rejects with CapabilityTimeoutError when operation hangs', async () => {
    vi.useFakeTimers();
    const never = new Promise<string>(() => undefined);
    const p = withTimeout(never, 200, 'hang_op');
    const handled = expect(p).rejects.toBeInstanceOf(CapabilityTimeoutError);
    await vi.advanceTimersByTimeAsync(205);
    await handled;
    vi.useRealTimers();
  });

  it('returns fallback with timedOut flag from safeCapability', async () => {
    vi.useFakeTimers();
    const p = safeCapability('plugin_hang', () => new Promise<number>(() => undefined), -1, 150);
    await vi.advanceTimersByTimeAsync(160);
    const res = await p;
    expect(res.ok).toBe(false);
    expect(res.value).toBe(-1);
    expect('timedOut' in res && res.timedOut).toBe(true);
    vi.useRealTimers();
  });

  it('deduplicates concurrent calls via singleFlight', async () => {
    let calls = 0;
    const fn = async () => {
      calls += 1;
      await new Promise((r) => setTimeout(r, 15));
      return calls;
    };
    const [a, b] = await Promise.all([singleFlight('sync', fn), singleFlight('sync', fn)]);
    expect(calls).toBe(1);
    expect(a).toBe(1);
    expect(b).toBe(1);
    const c = await singleFlight('sync', fn);
    expect(calls).toBe(2);
    expect(c).toBe(2);
  });

  it('classifies major Android and iOS manufacturers accurately', () => {
    expect(classifyOem('Xiaomi')).toBe('xiaomi');
    expect(classifyOem('Redmi')).toBe('xiaomi');
    expect(classifyOem('POCO')).toBe('xiaomi');
    expect(classifyOem('samsung')).toBe('samsung');
    expect(classifyOem('OnePlus')).toBe('oneplus');
    expect(classifyOem('vivo')).toBe('vivo');
    expect(classifyOem('iQOO')).toBe('vivo');
    expect(classifyOem('OPPO')).toBe('oppo');
    expect(classifyOem('realme')).toBe('oppo');
    expect(classifyOem('motorola')).toBe('motorola');
    expect(classifyOem('Nothing')).toBe('nothing');
    expect(classifyOem('Google')).toBe('google');
    expect(isAggressiveBatteryOem('xiaomi')).toBe(true);
    expect(isAggressiveBatteryOem('google')).toBe(false);
  });

  it('builds runtime capability profile cleanly in web environment', () => {
    const profile = buildCapabilityProfile({ manufacturer: 'Samsung', sdkInt: 34 });
    expect(profile.platform).toBe('web');
    expect(profile.oem).toBe('samsung');
    expect(typeof profile.supportsGeolocation).toBe('boolean');
  });
});
