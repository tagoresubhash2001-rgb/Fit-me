import { env } from './env';
import { isNative } from './platform';

/**
 * Product events: which steps people complete, so the team can see where FitMe is hard to use. Privacy rules,
 * enforced by this file and its test:
 * - Only the event names below exist. An event carries at most the few labels listed for it.
 * - Never a health value, a food name, an amount, free text or anything that identifies a person.
 * - Nothing is sent in the emulators or when Analytics is not configured. Nothing goes to an advertising service.
 */
export const EVENTS = {
  onboarding_started: [],
  onboarding_completed: ['skipped'],
  food_logged: ['method'],
  food_repeated: [],
  water_logged: [],
  daily_goal_completed: ['goal'],
  device_connection_started: [],
  device_connection_completed: ['result'],
  notification_opened: ['kind'],
  points_earned: [],
  language_changed: ['language'],
} as const satisfies Record<string, readonly string[]>;
export type EventName = keyof typeof EVENTS;

/** The values a label may take. Anything else is dropped, so a health value can never slip into a label. */
export const LABEL_VALUES: Record<string, readonly string[]> = {
  skipped: ['yes', 'no'],
  method: ['search', 'voice', 'photo', 'barcode', 'history', 'manual', 'other'],
  goal: ['water', 'steps'],
  result: ['granted', 'denied', 'unavailable', 'failed'],
  kind: ['list', 'reminder'],
  language: ['en', 'hi', 'te', 'ta', 'kn', 'ml', 'es', 'pt', 'fr', 'de', 'ar', 'id'],
};

/** What would be sent for an event: only allowed labels with allowed values. Pure, so it is unit tested. */
export function cleanEvent(name: EventName, labels: Record<string, string | undefined> = {}): Record<string, string> {
  const out: Record<string, string> = {};
  for (const key of EVENTS[name] as readonly string[]) {
    const v = labels[key];
    if (v !== undefined && LABEL_VALUES[key]?.includes(v)) out[key] = v;
  }
  return out;
}

let pending: Promise<((name: string, params: Record<string, string>) => void) | null> | null = null;
function loader() {
  if (pending) return pending;
  pending = (async () => {
    if (env.useEmulators || !env.firebase.measurementId) return null;
    const { getAnalytics, isSupported, logEvent } = await import('firebase/analytics');
    if (!(await isSupported())) return null;
    const { firebase } = await import('./firebase');
    const analytics = getAnalytics(firebase().app);
    return (name: string, params: Record<string, string>) => logEvent(analytics, name, { ...params, platform: isNative() ? 'native' : 'web' });
  })().catch(() => null);
  return pending;
}

/** Listeners for tests and for checking in the browser what would be sent. */
const observers = new Set<(name: EventName, params: Record<string, string>) => void>();
export const observeEvents = (fn: (name: EventName, params: Record<string, string>) => void) => {
  observers.add(fn);
  return () => observers.delete(fn);
};

export function track(name: EventName, labels?: Record<string, string | undefined>) {
  const params = cleanEvent(name, labels);
  observers.forEach((fn) => fn(name, params));
  void loader().then((log) => log?.(name, params));
}
