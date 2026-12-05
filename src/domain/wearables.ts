/**
 * Watches and rings FitMe can read, and HOW (phase 5). FitMe never talks to a watch directly: it reads the phone's
 * health platform (Health Connect on Android, Apple Health on iOS), the phone's own step counter, or - once the
 * owner has the vendor credentials - a vendor's official cloud API on the server. See
 * docs/FITME_WEARABLE_INTEGRATION.md for the full capability matrix and sources.
 *
 * Route values:
 * - 'platform': the vendor's own app writes to Health Connect / Apple Health (vendor documentation), FitMe reads it.
 * - 'unconfirmed': the vendor does not document writing to the platform; it may work, it must be checked on a device.
 * - 'none': not possible on that phone type.
 * Every row is AWAITING HARDWARE VERIFICATION until a real device test is recorded in
 * docs/FITME_DEVICE_TEST_REPORT.md.
 */
export type Route = 'platform' | 'unconfirmed' | 'none';
export type Verification = 'awaitingHardware' | 'deviceVerified';

export interface WearableBrand {
  id: string;
  /** Brand and companion app names are product names and are not translated. */
  name: string;
  app: string;
  android: Route;
  ios: Route;
  /** Official vendor cloud API that needs FitMe developer credentials (server side only). */
  cloud?: { api: string; needs: string };
  verification: Verification;
}

export const WEARABLE_BRANDS: WearableBrand[] = [
  { id: 'samsung', name: 'Samsung Galaxy Watch', app: 'Samsung Health', android: 'platform', ios: 'none', verification: 'awaitingHardware' },
  { id: 'pixel', name: 'Google Pixel Watch', app: 'Fitbit', android: 'platform', ios: 'none', verification: 'awaitingHardware' },
  {
    id: 'fitbit',
    name: 'Fitbit',
    app: 'Fitbit',
    android: 'platform',
    ios: 'unconfirmed',
    cloud: { api: 'Fitbit Web API (moving to the Google Health API)', needs: 'OAuth client ID and secret' },
    verification: 'awaitingHardware',
  },
  { id: 'xiaomi', name: 'Xiaomi Smart Band / Watch', app: 'Mi Fitness', android: 'platform', ios: 'platform', verification: 'awaitingHardware' },
  { id: 'amazfit', name: 'Amazfit', app: 'Zepp', android: 'platform', ios: 'platform', verification: 'awaitingHardware' },
  { id: 'oneplus', name: 'OnePlus Watch', app: 'OHealth', android: 'platform', ios: 'none', verification: 'awaitingHardware' },
  {
    id: 'garmin',
    name: 'Garmin',
    app: 'Garmin Connect',
    android: 'unconfirmed',
    ios: 'platform',
    cloud: { api: 'Garmin Connect Developer Program (Health API)', needs: 'Approved business application, consumer key and secret' },
    verification: 'awaitingHardware',
  },
  { id: 'noise', name: 'Noise', app: 'NoiseFit', android: 'unconfirmed', ios: 'unconfirmed', verification: 'awaitingHardware' },
  { id: 'boat', name: 'boAt', app: 'boAt Crest', android: 'unconfirmed', ios: 'unconfirmed', verification: 'awaitingHardware' },
  { id: 'apple', name: 'Apple Watch', app: 'Apple Health', android: 'none', ios: 'platform', verification: 'awaitingHardware' },
  {
    id: 'whoop',
    name: 'WHOOP',
    app: 'WHOOP',
    android: 'platform',
    ios: 'platform',
    cloud: { api: 'WHOOP Developer Platform API', needs: 'OAuth client ID and secret' },
    verification: 'awaitingHardware',
  },
  {
    id: 'oura',
    name: 'Oura Ring',
    app: 'Oura',
    android: 'platform',
    ios: 'platform',
    cloud: { api: 'Oura API v2', needs: 'OAuth client ID and secret' },
    verification: 'awaitingHardware',
  },
];

/** The route for this phone type ('web' has no health platform: everything comes from the phone app). */
export function routeFor(b: WearableBrand, os: 'android' | 'ios' | 'web'): Route {
  return os === 'web' ? 'none' : b[os];
}
