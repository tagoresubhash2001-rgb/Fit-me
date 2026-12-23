import type { DoseEvent, Medication } from '../domain/medication';
import { useEffect, useState } from 'react';
import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import type { TFunction } from 'i18next';
import { db } from '../lib/firebase';
import { isNative } from '../lib/platform';
import { noteError } from '../lib/diagnostics';
import { localDate, localMinutes } from '../domain/dates';
import { planReminders, resolveReminderSettings, type PlannedItem, type PlannedReminder, type ReminderProfile, type ReminderSettings } from '../domain/reminders';
import { createRecord, updateRecord, userTz } from './records';
import { NativeNotify, hasNativeNotify, useLive, type PendingAction } from './notify';
import { currentUid, useSession } from './session';
import { recordShownReminder } from './inbox';
import i18n from '../lib/i18n';

/**
 * Reminders on the device (owner decisions, 29 Nov 2026). Settings: users/{uid}/settings/notifications (Firestore,
 * so they follow the user to every device). Scheduling: @capacitor/local-notifications on the phone (works offline,
 * survives a restart through the plugin's boot receiver, exact alarms where Android allows them, otherwise a few
 * minutes late); on the web, while a FitMe tab is open. Cloud Functions never send reminder categories.
 */
const settingsRef = (uid: string) => doc(db(), `users/${uid}/settings/notifications`);

export function useReminderSettings(): { settings: ReminderSettings | null; loading: boolean } {
  const uid = useSession((s) => s.user?.uid);
  const profile = useSession((s) => s.profile);
  const [stored, setStored] = useState<{ v: Partial<ReminderSettings> | null; loading: boolean }>({ v: null, loading: true });
  useEffect(() => {
    if (!uid) return;
    return onSnapshot(
      settingsRef(uid),
      (s) => setStored({ v: (s.data()?.reminders as Partial<ReminderSettings> | undefined) ?? null, loading: false }),
      () => setStored({ v: null, loading: false }),
    );
  }, [uid]);
  if (!profile) return { settings: null, loading: true };
  return { settings: resolveReminderSettings(stored.v, profile as ReminderProfile), loading: stored.loading };
}

export async function saveReminderSettings(next: ReminderSettings): Promise<void> {
  await setDoc(settingsRef(currentUid()), { reminders: { ...next, customised: true }, updatedAt: serverTimestamp() }, { merge: true });
}

export interface ApplyInput {
  settings: ReminderSettings;
  allowed: boolean;
  waterTodayMl: number;
  waterTargetMl: number;
  stepsToday?: number;
  stepGoal?: number;
  medications?: Medication[];
  doses?: DoseEvent[];
  sleepStartMinutes: number;
  planned: PlannedItem[];
  t: TFunction;
}

let lastSignature = '';
let webTimers: ReturnType<typeof setTimeout>[] = [];

const text = (t: TFunction, r: PlannedReminder) => ({ title: t(r.title, r.params), body: t(r.body, r.params) });

/** (Re)schedules every reminder for the next 7 days. Cheap to call often: nothing changes when the plan is the same. */
export async function applyReminders(input: ApplyInput): Promise<PlannedReminder[]> {
  const list = input.allowed ? planReminders(input.settings, { nowMs: Date.now(), tz: userTz(), waterTodayMl: input.waterTodayMl, waterTargetMl: input.waterTargetMl, stepsToday: input.stepsToday, stepGoal: input.stepGoal, medications: input.medications, doses: input.doses, sleepStartMinutes: input.sleepStartMinutes, planned: input.planned }) : [];
  const t = input.t;
  const signature = `${t('reminders.n.waterTitle')}|${input.settings.glassMl}|${list.map((r) => `${r.id}@${r.at}:${r.params.name ?? ''}`).join(',')}`;
  // Native also re-checks the exact-alarm setting (it can change in system settings), inside scheduleNative.
  if (signature === lastSignature && !isNative()) return list;
  try {
    // Remembered only when the reminders really were scheduled (not while the permission is missing).
    const done = isNative() ? await scheduleNative(list, input, signature) : (scheduleWeb(list, t), true);
    if (done) lastSignature = signature;
  } catch (e) {
    noteError('reminders.schedule', e);
  }
  return list;
}

let lastExact: boolean | null = null;

async function scheduleNative(list: PlannedReminder[], input: ApplyInput, signature: string): Promise<boolean> {
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  const t = input.t;
  // Never trigger the system prompt from here: the Settings screen asks with FitMe's explanation first.
  if ((await LocalNotifications.checkPermissions()).display !== 'granted') return false;
  // Exact only when Android allows it: asking for an exact alarm without the permission makes the plugin open the
  // system settings page with no explanation. Without it the reminders are scheduled as inexact alarms.
  const exact = hasNativeNotify() ? await NativeNotify.exactAlarms().then((r) => r.exact).catch(() => false) : false;
  if (signature === lastSignature && exact === lastExact) return true;
  lastExact = exact;
  const add = t('reminders.actions.add', { ml: input.settings.glassMl });
  const snooze = t('reminders.actions.snooze');
  const done = t('reminders.actions.done');
  await LocalNotifications.registerActionTypes({
    types: [
      { id: 'water', actions: [ { id: 'water_add', title: add }, { id: 'water_snooze', title: snooze } ] },
      { id: 'planner', actions: [{ id: 'planner_done', title: done }] },
    ],
  });
  const pending = await LocalNotifications.getPending();
  const ours = pending.notifications.filter((n) => (n.extra as { kind?: string } | undefined)?.kind === 'reminder');
  if (ours.length) await LocalNotifications.cancel({ notifications: ours.map((n) => ({ id: n.id })) });
  if (!list.length) return true;
  await LocalNotifications.schedule({
    notifications: list.map((r) => {
      const { title, body } = text(t, r);
      return {
        id: r.id,
        title,
        body,
        largeBody: body,
        channelId: 'reminders',
        smallIcon: 'ic_stat_fitme',
        schedule: { at: new Date(r.at), allowWhileIdle: true },
        isExactNotification: exact,
        actionTypeId: r.actions ?? undefined,
        group: r.category,
        extra: {
          kind: 'reminder',
          category: r.category,
          route: r.route,
          ...r.extra,
          ...(r.actions === 'water'
            ? { doneText: t('reminders.n.waterAdded', { ml: input.settings.glassMl }), actionLabels: { water_add: add, water_snooze: snooze } }
            : r.actions === 'planner'
              ? { actionLabels: { planner_done: done } }
              : {}),
        },
      };
    }),
  });
  return true;
}

/** Web: shown by the service worker while a FitMe tab is open (browsers cannot schedule them for later). */
function scheduleWeb(list: PlannedReminder[], t: TFunction) {
  webTimers.forEach(clearTimeout);
  webTimers = [];
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted' || !('serviceWorker' in navigator)) return;
  const horizon = Date.now() + 24 * 3600_000;
  for (const r of list) {
    if (r.at > horizon) break;
    webTimers.push(
      setTimeout(async () => {
        const reg = await navigator.serviceWorker.ready;
        const { title, body } = text(t, r);
        const actions = r.actions === 'water' ? [{ action: 'water_add', title: t('reminders.actions.add', { ml: r.params.ml }) }] : r.actions === 'planner' ? [{ action: 'planner_done', title: t('reminders.actions.done') }] : [];
        await reg.showNotification(title, { body, tag: r.key, icon: '/icons/icon-192.png', badge: '/icons/badge-96.png', data: { route: `/app${r.route === '/' ? '/' : r.route}`, extra: r.extra }, ...(actions.length ? { actions } : {}) } as NotificationOptions);
        const uid = currentUid();
        if (uid) void recordShownReminder(uid, { key: r.key, category: r.category, title, body, shownAt: Date.now(), language: i18n.language });
      }, r.at - Date.now()),
    );
  }
}

/** Saves a notification button tap (Add water, Done, live workout buttons). `at` is when it was tapped. */
export async function handleReminderAction(a: PendingAction): Promise<void> {
  const tz = userTz();
  switch (a.type) {
    case 'water_add':
      await createRecord('waterLogs', { ml: Math.max(1, Math.min(5000, Math.round(a.ml ?? 250))), timeMinutes: localMinutes(a.at, tz) }, { date: localDate(a.at, tz) });
      return;
    case 'planner_done':
      if (a.scheduleId) await updateRecord('schedule', a.scheduleId, { status: 'completed' });
      return;
    case 'live_pause':
      useLive.getState().handlers?.pause(a.at);
      return;
    case 'live_resume':
      useLive.getState().handlers?.resume(a.at);
      return;
    case 'live_stop':
      useLive.getState().handlers?.stop(a.at);
      return;
  }
}

/** Reads and saves the taps the phone kept while FitMe was in the background or closed. */
export async function drainNativeActions(): Promise<number> {
  if (!hasNativeNotify()) return 0;
  const { actions } = await NativeNotify.takePending();
  for (const a of actions) await handleReminderAction(a).catch((e) => noteError('reminders.action', e));
  return actions.length;
}
