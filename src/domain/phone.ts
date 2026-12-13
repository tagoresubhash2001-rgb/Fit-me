/**
 * Mobile numbers for SMS sign-in (December 2026): a country code picker (India +91 by default) and the national
 * number typed on its own, joined into E.164 (+919876543210) for Firebase.
 */
export interface DialCode {
  /** ISO country code, used for the flag-free label. */
  iso: string;
  dial: string;
  /** Digits in a national mobile number, when fixed. */
  digits?: number;
  /** Allowed first digit of a national mobile number, when known. */
  first?: RegExp;
}

export const DIAL_CODES: DialCode[] = [
  { iso: 'IN', dial: '+91', digits: 10, first: /^[6-9]/ },
  { iso: 'AE', dial: '+971', digits: 9, first: /^5/ },
  { iso: 'SA', dial: '+966', digits: 9, first: /^5/ },
  { iso: 'QA', dial: '+974', digits: 8 },
  { iso: 'KW', dial: '+965', digits: 8 },
  { iso: 'OM', dial: '+968', digits: 8 },
  { iso: 'BH', dial: '+973', digits: 8 },
  { iso: 'US', dial: '+1', digits: 10 },
  { iso: 'GB', dial: '+44', digits: 10, first: /^7/ },
  { iso: 'SG', dial: '+65', digits: 8 },
  { iso: 'MY', dial: '+60' },
  { iso: 'ID', dial: '+62' },
  { iso: 'AU', dial: '+61', digits: 9, first: /^4/ },
  { iso: 'DE', dial: '+49' },
  { iso: 'FR', dial: '+33', digits: 9 },
  { iso: 'ES', dial: '+34', digits: 9 },
  { iso: 'BR', dial: '+55' },
  { iso: 'LK', dial: '+94', digits: 9 },
  { iso: 'NP', dial: '+977', digits: 10 },
  { iso: 'BD', dial: '+880', digits: 10 },
];
export const DEFAULT_DIAL = '+91';

export const dialCode = (dial: string) => DIAL_CODES.find((d) => d.dial === dial) ?? DIAL_CODES[0];

/** Digits only, without a leading 0 (trunk prefix) or the country code if the person typed it too. */
export function nationalDigits(dial: string, input: string): string {
  let d = input.replace(/\D/g, '');
  const cc = dial.replace('+', '');
  if (input.trim().startsWith('+') && d.startsWith(cc)) d = d.slice(cc.length);
  else if (d.length > (dialCode(dial).digits ?? 15) && d.startsWith(cc)) d = d.slice(cc.length);
  return d.replace(/^0+/, '');
}

/** True when the national number has the right shape for the country (India: 10 digits starting 6-9). */
export function validNational(dial: string, input: string): boolean {
  const c = dialCode(dial);
  const d = nationalDigits(dial, input);
  if (c.digits ? d.length !== c.digits : d.length < 6 || d.length > 13) return false;
  return !c.first || c.first.test(d);
}

export const toE164 = (dial: string, input: string) => `${dial}${nationalDigits(dial, input)}`;
