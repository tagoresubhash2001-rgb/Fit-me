/**
 * Watches and rings FitMe can read, and HOW (phase 5). FitMe never talks to a watch directly: it reads the phone's
 * health platform (Health Connect on Android, Apple Health on iOS), the phone's own step counter, or - once the
 * owner has the vendor credentials - a vendor's official cloud API on the server. See
 * docs/FITME_WEARABLE_COMPATIBILITY.md for the full capability matrix and sources.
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
  /** Brand, model and companion app names are product names and are not translated. */
  name: string;
  /** Examples of the brand's product lines, not a list FitMe has tested. */
  models: string;
  app: string;
  android: Route;
  ios: Route;
  /** Apps (Health Connect package name, or the start of an Apple bundle id) whose records prove this brand's data arrived. */
  packages: string[];
  /** Official vendor cloud API that needs FitMe developer credentials (server side only). */
  cloud?: { api: string; needs: string };
  verification: Verification;
}

/** Routes checked against vendor pages in December 2026; sources are in docs/FITME_WEARABLE_COMPATIBILITY.md. */
export const WEARABLE_BRANDS: WearableBrand[] = [
  { id: 'samsung', name: 'Samsung Galaxy Watch', models: 'Galaxy Watch, Galaxy Fit, Galaxy Ring', app: 'Samsung Health', android: 'platform', ios: 'none', packages: ['com.sec.android.app.shealth'], verification: 'awaitingHardware' },
  { id: 'pixel', name: 'Google Pixel Watch', models: 'Pixel Watch', app: 'Google Health (Fitbit)', android: 'platform', ios: 'none', packages: ['com.fitbit.FitbitMobile'], verification: 'awaitingHardware' },
  {
    id: 'fitbit',
    name: 'Fitbit',
    models: 'Charge, Inspire, Versa, Sense',
    app: 'Google Health (Fitbit)',
    android: 'platform',
    ios: 'unconfirmed',
    packages: ['com.fitbit.FitbitMobile'],
    // The older Fitbit Web API was switched off on 30 October 2026.
    cloud: { api: 'Google Health API', needs: 'Google Cloud OAuth client and app review' },
    verification: 'awaitingHardware',
  },
  { id: 'xiaomi', name: 'Xiaomi Smart Band / Watch', models: 'Smart Band, Redmi Watch, Xiaomi Watch', app: 'Mi Fitness', android: 'platform', ios: 'platform', packages: ['com.xiaomi.wearable', 'com.mi.health'], verification: 'awaitingHardware' },
  { id: 'amazfit', name: 'Amazfit', models: 'GTR, GTS, T-Rex, Bip, Balance', app: 'Zepp', android: 'platform', ios: 'platform', packages: ['com.huami.watch.hmwatchmanager', 'com.xiaomi.hm.health'], verification: 'awaitingHardware' },
  { id: 'oneplus', name: 'OnePlus Watch', models: 'OnePlus Watch', app: 'OHealth', android: 'unconfirmed', ios: 'none', packages: ['com.heytap.health.international'], verification: 'awaitingHardware' },
  {
    id: 'garmin',
    name: 'Garmin',
    models: 'Forerunner, Venu, Instinct, vívosmart',
    app: 'Garmin Connect',
    android: 'platform',
    ios: 'platform',
    packages: ['com.garmin.android.apps.connectmobile', 'com.garmin.connect'],
    cloud: { api: 'Garmin Connect Developer Program (Health API)', needs: 'Approved business application, consumer key and secret' },
    verification: 'awaitingHardware',
  },
  { id: 'noise', name: 'Noise', models: 'ColorFit, NoiseFit', app: 'NoiseFit', android: 'unconfirmed', ios: 'platform', packages: ['com.noisefit'], verification: 'awaitingHardware' },
  { id: 'boat', name: 'boAt', models: 'Wave, Storm, Lunar', app: 'boAt Crest', android: 'unconfirmed', ios: 'platform', packages: [], verification: 'awaitingHardware' },
  { id: 'apple', name: 'Apple Watch', models: 'Apple Watch', app: 'Apple Health', android: 'none', ios: 'platform', packages: ['com.apple.health'], verification: 'awaitingHardware' },
  {
    id: 'whoop',
    name: 'WHOOP',
    models: 'WHOOP',
    app: 'WHOOP',
    android: 'platform',
    ios: 'platform',
    packages: ['com.whoop'],
    cloud: { api: 'WHOOP Developer Platform API', needs: 'OAuth client ID and secret' },
    verification: 'awaitingHardware',
  },
  {
    id: 'oura',
    name: 'Oura Ring',
    models: 'Oura Ring',
    app: 'Oura',
    android: 'platform',
    ios: 'platform',
    packages: ['com.ouraring.oura'],
    cloud: { api: 'Oura API v2', needs: 'OAuth client ID and secret' },
    verification: 'awaitingHardware',
  },
];

/** The route for this phone type ('web' has no health platform: everything comes from the phone app). */
export function routeFor(b: WearableBrand, os: 'android' | 'ios' | 'web'): Route {
  return os === 'web' ? 'none' : b[os];
}

/**
 * What really arrived from a brand's app in the last sync, or null. This, not the list, is what makes a brand
 * "connected": the user allowed it and records came through.
 */
export function receivedFrom(b: WearableBrand, sources: Array<{ app: string; types: string[]; lastAt: number }>): { types: string[]; lastAt: number } | null {
  const mine = sources.filter((s) => b.packages.some((p) => s.app === p || s.app.startsWith(`${p}.`)));
  if (!mine.length) return null;
  return { types: [...new Set(mine.flatMap((s) => s.types))], lastAt: Math.max(...mine.map((s) => s.lastAt)) };
}
