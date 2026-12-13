/**
 * Time zone follows the phone (December 2026). Each record keeps the day it was logged on (its own date and tz), so
 * changing the profile's time zone never moves past days; only new entries and "today" use the new zone.
 */
export function validTimeZone(tz: string | null | undefined): tz is string {
  if (!tz) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** The zone to save when the device's differs from the stored one, otherwise null. */
export function timeZoneChange(stored: string | null | undefined, device: string | null | undefined, offsetMin = new Date().getTimezoneOffset()): string | null {
  if (!validTimeZone(device) || device === stored) return null;
  // Some browsers report "UTC" when they don't know the zone: only trust it when the clock really has no offset.
  if (device === 'UTC' && offsetMin !== 0) return null;
  return device;
}
