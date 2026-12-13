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
