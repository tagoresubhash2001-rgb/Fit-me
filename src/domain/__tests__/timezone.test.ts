import { describe, expect, it } from 'vitest';
import { timeZoneChange, validTimeZone } from '../timezone';

describe('time zone follows the phone', () => {
  it('returns the new zone when the phone moved', () => {
    expect(timeZoneChange('Asia/Kolkata', 'Asia/Dubai', 240)).toBe('Asia/Dubai');
  });
  it('no change when equal or the device zone is unknown', () => {
    expect(timeZoneChange('Asia/Kolkata', 'Asia/Kolkata', -330)).toBeNull();
    expect(timeZoneChange('Asia/Kolkata', 'Not/AZone', -330)).toBeNull();
    expect(timeZoneChange('Asia/Kolkata', '', -330)).toBeNull();
  });
  it('ignores a "UTC" the browser reports while the clock has an offset', () => {
    expect(timeZoneChange('Asia/Kolkata', 'UTC', -330)).toBeNull();
    expect(timeZoneChange('Asia/Kolkata', 'UTC', 0)).toBe('UTC');
  });
  it('validates zones', () => {
    expect(validTimeZone('Europe/London')).toBe(true);
    expect(validTimeZone('Mars/Base')).toBe(false);
  });
});

describe('startOfLocalDay', () => {
  it('is local midnight, also across a clock change and in another zone than the phone', async () => {
    const { startOfLocalDay } = await import('../dates');
    expect(startOfLocalDay('2026-12-21', 'Asia/Kolkata').toISOString()).toBe('2026-12-20T18:30:00.000Z');
    expect(startOfLocalDay('2026-12-21', 'UTC').toISOString()).toBe('2026-12-21T00:00:00.000Z');
    expect(startOfLocalDay('2026-03-29', 'Europe/London').toISOString()).toBe('2026-03-29T00:00:00.000Z');
    expect(startOfLocalDay('2026-03-30', 'Europe/London').toISOString()).toBe('2026-03-29T23:00:00.000Z');
    expect(startOfLocalDay('2026-11-01', 'America/New_York').toISOString()).toBe('2026-11-01T04:00:00.000Z');
  });
});
