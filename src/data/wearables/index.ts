import { connectHealth, disconnectHealth, healthStatus, syncHealth } from '../healthSync';
import { disablePhoneSteps, enablePhoneSteps, phoneStepsStatus, syncPhoneSteps } from '../steps';

/**
 * One interface for every place step and health data comes from (phase 5). Each adapter wraps one official route:
 * - healthPlatform: Health Connect (Android) / HealthKit (iOS), which carries most watches through the vendor app
 * - phoneSensor: this phone's own step counter (Recording API / step sensor on Android, CoreMotion on iOS)
 * Cloud vendor APIs (Garmin, Oura, WHOOP, Fitbit ...) run server side in functions/src/wearables and are listed in
 * src/features/settings/CloudWearables.tsx; they stay off until the owner adds the vendor credentials.
 *
 * Records written by an adapter carry a stable id prefix (device-, phone-, cloud-) so the step logic picks one
 * source per day by priority and never adds sources together (src/domain/steps.ts).
 */
export type AdapterId = 'healthPlatform' | 'phoneSensor';

export interface AdapterStatus {
  available: boolean;
  connected: boolean;
  lastSyncAt: number | null;
}

export interface WearableAdapter {
  id: AdapterId;
  /** Record id prefix this adapter writes (used by source priority). */
  recordPrefix: 'device-' | 'phone-';
  status(): Promise<AdapterStatus>;
  connect(): Promise<'granted' | 'denied' | 'unavailable'>;
  disconnect(): Promise<void>;
  /** Re-reads the last `days` days; returns how many days were stored. */
  sync(days: number): Promise<number>;
}

export const healthPlatform: WearableAdapter = {
  id: 'healthPlatform',
  recordPrefix: 'device-',
  async status() {
    const s = await healthStatus();
    return { available: s.availability === 'ready', connected: s.connected, lastSyncAt: s.lastSyncAt };
  },
  connect: connectHealth,
  disconnect: disconnectHealth,
  async sync(days) {
    return (await syncHealth(days)).days ?? 0;
  },
};

export const phoneSensor: WearableAdapter = {
  id: 'phoneSensor',
  recordPrefix: 'phone-',
  async status() {
    const s = await phoneStepsStatus();
    return { available: s.supported, connected: s.enabled, lastSyncAt: s.lastSyncAt };
  },
  connect: enablePhoneSteps,
  disconnect: disablePhoneSteps,
  sync: syncPhoneSteps,
};

/** In source-priority order (see PRIORITY in src/domain/steps.ts). */
export const ADAPTERS: WearableAdapter[] = [healthPlatform, phoneSensor];

/** Syncs every connected adapter; one failing source does not stop the others. */
export async function syncAll(days = 7): Promise<Record<AdapterId, number | 'failed' | 'off'>> {
  const out = {} as Record<AdapterId, number | 'failed' | 'off'>;
  for (const a of ADAPTERS) {
    try {
      const s = await a.status();
      out[a.id] = s.connected ? await a.sync(days) : 'off';
    } catch {
      out[a.id] = 'failed';
    }
  }
  return out;
}
