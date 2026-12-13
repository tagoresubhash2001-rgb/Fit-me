import { describe, it, expect } from 'vitest';
import { nationalDigits, toE164, validNational } from '../phone';

describe('phone numbers with a country code picker', () => {
  it('joins +91 and a 10-digit Indian mobile number', () => {
    expect(toE164('+91', '95500 89689')).toBe('+919550089689');
    expect(validNational('+91', '9550089689')).toBe(true);
  });
  it('accepts numbers typed with the country code or a leading 0', () => {
    expect(nationalDigits('+91', '+91 95500 89689')).toBe('9550089689');
    expect(nationalDigits('+91', '09550089689')).toBe('9550089689');
    expect(nationalDigits('+91', '919550089689')).toBe('9550089689');
    expect(toE164('+91', '+919550089689')).toBe('+919550089689');
  });
  it('rejects Indian numbers that are not 10 digits starting 6-9', () => {
    expect(validNational('+91', '955008968')).toBe(false);
    expect(validNational('+91', '5550089689')).toBe(false);
    expect(validNational('+91', '')).toBe(false);
  });
  it('other countries use their own length', () => {
    expect(validNational('+971', '501234567')).toBe(true);
    expect(validNational('+971', '50123456')).toBe(false);
  });
});
