import { noteError } from './diagnostics';
import { reportError } from './errors';
import { isNative, platform } from './platform';

export type OemFamily =
  | 'samsung'
  | 'google'
  | 'oneplus'
  | 'xiaomi'
  | 'vivo'
  | 'oppo'
  | 'motorola'
  | 'nothing'
  | 'apple'
  | 'other';

export interface DeviceCapabilityProfile {
  platform: 'android' | 'ios' | 'web';
  native: boolean;
  sdkInt: number | null;
  manufacturer: string;
  oem: OemFamily;
  aggressiveBatteryOem: boolean;
  requiresPostNotificationsRuntime: boolean;
  builtInHealthConnect: boolean;
  requiresForegroundLocationServiceType: boolean;
  supportsWebBarcodeDetector: boolean;
  supportsWebSpeechRecognition: boolean;
  supportsWebSpeechSynthesis: boolean;
  supportsGeolocation: boolean;
}

export class CapabilityTimeoutError extends Error {
  readonly code = 'timeout';
  readonly operation: string;
  constructor(operation: string, ms: number) {
    super(`${operation} timed out after ${ms}ms`);
    this.name = 'CapabilityTimeoutError';
    this.operation = operation;
  }
}

/**
 * Race any async native plugin or network operation against a bounded timeout so UI spinners and
 * permission sheets can never hang indefinitely. Always clears its timer on settlement.
 */
export async function withTimeout<T>(promise: Promise<T>, ms: number, operation: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new CapabilityTimeoutError(operation, ms)), ms);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

/**
 * Resolve a bounded native or async capability call with a safe fallback on error or timeout.
 * Records non-personal technical context for diagnostics and analytics without leaking user data.
 */
export async function safeCapability<T>(
  operation: string,
  fn: () => Promise<T>,
  fallback: T,
  ms = 8000,
): Promise<{ ok: true; value: T } | { ok: false; value: T; timedOut: boolean; error: unknown }> {
  try {
    const value = await withTimeout(fn(), ms, operation);
    return { ok: true, value };
  } catch (error) {
    noteError(operation, error);
    reportError(error, operation);
    return { ok: false, value: fallback, timedOut: error instanceof CapabilityTimeoutError, error };
  }
}

const inFlight = new Map<string, Promise<unknown>>();

/** Deduplicate concurrent initialization, permission requests, or sync triggers under the same key. */
export function singleFlight<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const existing = inFlight.get(key) as Promise<T> | undefined;
  if (existing) return existing;
  const run = fn().finally(() => {
    if (inFlight.get(key) === run) inFlight.delete(key);
  });
  inFlight.set(key, run);
  return run;
}

export function classifyOem(manufacturer: string): OemFamily {
  const m = manufacturer.toLowerCase().trim();
  if (!m) return platform() === 'ios' ? 'apple' : 'other';
  if (/xiaomi|redmi|poco/.test(m)) return 'xiaomi';
  if (m.includes('samsung')) return 'samsung';
  if (m.includes('oneplus')) return 'oneplus';
  if (/vivo|iqoo/.test(m)) return 'vivo';
  if (/oppo|realme/.test(m)) return 'oppo';
  if (/motorola|moto\b/.test(m)) return 'motorola';
  if (m.includes('nothing')) return 'nothing';
  if (m.includes('google') || m.includes('pixel')) return 'google';
  if (m.includes('apple') || m.includes('iphone') || m.includes('ipad')) return 'apple';
  return 'other';
}

export function isAggressiveBatteryOem(oem: OemFamily): boolean {
  return oem === 'xiaomi' || oem === 'samsung' || oem === 'oppo' || oem === 'vivo' || oem === 'oneplus';
}

export function buildCapabilityProfile(info: { manufacturer?: string; sdkInt?: number | null } = {}): DeviceCapabilityProfile {
  const p = platform() === 'ios' ? 'ios' : platform() === 'android' ? 'android' : 'web';
  const manufacturer = (info.manufacturer ?? '').trim();
  const sdkInt = typeof info.sdkInt === 'number' && Number.isFinite(info.sdkInt) ? info.sdkInt : null;
  const oem = classifyOem(manufacturer);
  const w = typeof window !== 'undefined' ? (window as unknown as Record<string, unknown>) : {};
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  return {
    platform: p,
    native: isNative(),
    sdkInt,
    manufacturer,
    oem,
    aggressiveBatteryOem: p === 'android' && isAggressiveBatteryOem(oem),
    requiresPostNotificationsRuntime: p === 'android' && (sdkInt === null || sdkInt >= 33),
    builtInHealthConnect: p === 'android' && (sdkInt === null || sdkInt >= 34),
    requiresForegroundLocationServiceType: p === 'android' && (sdkInt === null || sdkInt >= 34),
    supportsWebBarcodeDetector: 'BarcodeDetector' in w,
    supportsWebSpeechRecognition: Boolean(w.SpeechRecognition || w.webkitSpeechRecognition),
    supportsWebSpeechSynthesis: typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined',
    supportsGeolocation: Boolean(nav && 'geolocation' in nav),
  };
}
