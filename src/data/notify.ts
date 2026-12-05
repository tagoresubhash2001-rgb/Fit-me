import { registerPlugin } from '@capacitor/core';
import { create } from 'zustand';
import { isNative, platform } from '../lib/platform';

/** Native side (android/.../notify/NotifyPlugin.java). Only on Android; every call is a no-op elsewhere. */
export interface PendingAction {
  type: 'water_add' | 'planner_done' | 'live_pause' | 'live_resume' | 'live_stop';
  at: number;
  ml?: number;
  scheduleId?: string;
}
interface FitMeNotify {
  takePending(): Promise<{ actions: PendingAction[] }>;
  live(o: { title: string; detail: string; gps: boolean; paused: boolean; elapsedMs: number; labels: Record<string, string> }): Promise<void>;
  liveStop(): Promise<void>;
  daily(o: { title: string; text: string }): Promise<void>;
  dailyStop(): Promise<void>;
  exactAlarms(): Promise<{ exact: boolean }>;
  openExactAlarmSettings(): Promise<void>;
  secureScreen(o: { on: boolean }): Promise<void>;
  addListener(e: 'pending', cb: () => void): Promise<{ remove: () => Promise<void> }>;
}
export const NativeNotify = registerPlugin<FitMeNotify>('FitMeNotify');
export const hasNativeNotify = () => isNative() && platform() === 'android';

/**
 * Nova Bar live activity: the one running workout (strength session or GPS route), shared by the in-app pill
 * (src/app/NovaBar.tsx) and the Android live notification (src/app/NotificationsSync.tsx). The owner of the
 * activity publishes it with handlers, so Pause / Resume / Stop work the same from the pill and the notification.
 */
export interface LiveActivity {
  kind: 'workout' | 'route' | 'timer';
  title: string;
  /** Elapsed active time at `at` (ms). */
  elapsedMs: number;
  at: number;
  paused: boolean;
  distanceKm?: number;
  /** Short text under the title (timer: phase and round). */
  detail?: string;
}
/** `at`: when the user tapped (a notification tap may be handled a little later). */
export interface LiveHandlers {
  pause: (at: number) => void;
  resume: (at: number) => void;
  stop: (at: number) => void;
}
interface LiveState {
  live: LiveActivity | null;
  handlers: LiveHandlers | null;
  publish: (live: LiveActivity, handlers: LiveHandlers) => void;
  clear: (kind: LiveActivity['kind']) => void;
}
export const useLive = create<LiveState>((set, get) => ({
  live: null,
  handlers: null,
  publish: (live, handlers) => set({ live, handlers }),
  clear: (kind) => {
    if (get().live?.kind === kind) set({ live: null, handlers: null });
  },
}));

export const liveElapsed = (l: LiveActivity, now = Date.now()) => (l.paused ? l.elapsedMs : l.elapsedMs + Math.max(0, now - l.at));
