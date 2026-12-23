import { useEffect, useRef, useState } from 'react';
import { track } from '../lib/track';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { toast } from '../components/ui';
import { currentUid, useCanUse, useSession } from '../data/session';
import { recordShownReminder } from '../data/inbox';
import { useAllRecords, useRecords } from '../data/useRecords';
import { NOTIFICATIONS_PERMISSION_EVENT } from '../data/permissions';
import { applyReminders, drainNativeActions, handleReminderAction, useReminderSettings } from '../data/reminders';
import { NativeNotify, hasNativeNotify, liveElapsed, useLive, type PendingAction } from '../data/notify';
import { useFormat, useToday } from '../lib/hooks';
import { isNative } from '../lib/platform';
import { noteError } from '../lib/diagnostics';
import { addDays } from '../domain/dates';
import { sumNutrients } from '../domain/nutrition';
import { pickDaily } from '../domain/steps';
import type { DoseEvent, Medication } from '../domain/medication';
import type { FoodLog, ScheduleItem, StepLog, WaterLog } from '../domain/models';
import { elapsedMs, useWorkoutSession } from '../features/workouts/session';

/**
 * Keeps notifications in step with the user's data, from one place in the signed-in shell:
 *  - schedules reminders again whenever settings, targets, today's water, planned items, the language or the time
 *    zone change (the scheduler skips the work when nothing changed);
 *  - saves notification button taps (Add water, Done, live workout buttons) and opens a reminder's screen on tap;
 *  - mirrors the running workout to the Android live notification and the in-app Nova Bar.
 * Renders nothing.
 */
export function NotificationsSync() {
  const { t, i18n } = useTranslation();
  const { n } = useFormat();
  const navigate = useNavigate();
  const profile = useSession((s) => s.profile)!;
  const allowed = useCanUse('reminders');
  const { settings } = useReminderSettings();
  const today = useToday();
  const water = useRecords<WaterLog>('waterLogs', today, today);
  const planned = useRecords<ScheduleItem>('schedule', today, addDays(today, 7));
  const food = useRecords<FoodLog>('foodLogs', today, today);
  const steps = useRecords<StepLog>('stepLogs', today, today);
  const meds = useAllRecords<Medication>('medications', 100);
  const doses = useRecords<DoseEvent>('medicationDoses', today, addDays(today, 7));
  const waterTarget = profile.waterTargetMl ?? profile.targets.waterMl;
  const waterToday = water.rows.reduce((s, r) => s + r.ml, 0);
  const stepsToday = pickDaily(steps.rows, today).steps;

  // 1. Schedule (debounced: a burst of edits schedules once).
  // Bumped when the app comes back to the foreground: past reminders drop out and the day may have changed.
  const [resumed, setResumed] = useState(0);
  // Also bumped when the notification permission was just asked, so reminders start right after "Allow".
  useEffect(() => {
    const bump = () => setResumed((n) => n + 1);
    window.addEventListener(NOTIFICATIONS_PERMISSION_EVENT, bump);
    return () => window.removeEventListener(NOTIFICATIONS_PERMISSION_EVENT, bump);
  }, []);
  useEffect(() => {
    if (!settings || water.loading || planned.loading || meds.loading) return;
    const id = setTimeout(() => {
      void applyReminders({
        settings,
        allowed,
        waterTodayMl: waterToday,
        waterTargetMl: waterTarget,
        stepsToday,
        stepGoal: profile.stepTarget ?? 8000,
        medications: meds.rows.filter((m) => m.status !== 'deleted'),
        doses: doses.rows,
        sleepStartMinutes: profile.sleepStartMinutes,
        planned: planned.rows.map((p) => ({ id: p.id, date: p.date, timeMinutes: p.timeMinutes, title: p.title, kind: p.kind, status: p.status })),
        t,
      });
    }, 1200);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- t changes with the language (listed)
  }, [settings, allowed, waterToday, waterTarget, profile.sleepStartMinutes, profile.timezone, profile.stepTarget, stepsToday >= (profile.stepTarget ?? 8000), meds.rows, meds.loading, doses.rows, planned.rows, planned.loading, water.loading, i18n.language, resumed]);

  // 2. Notification taps and buttons.
  useEffect(() => {
    let alive = true;
    const cleanups: Array<() => void> = [];
    const drain = () =>
      void drainNativeActions()
        .then((count) => count && toast(t('reminders.savedFromNotification'), 'success'))
        .catch((e) => noteError('reminders.drain', e));
    if (hasNativeNotify()) {
      drain();
      void NativeNotify.addListener('pending', drain).then((h) => (alive ? cleanups.push(() => void h.remove()) : void h.remove()));
      const onVisible = () => {
        if (document.visibilityState !== 'visible') return;
        drain();
        setResumed((x) => x + 1);
      };
      document.addEventListener('visibilitychange', onVisible);
      cleanups.push(() => document.removeEventListener('visibilitychange', onVisible));
    }
    if (isNative()) {
      // History: a reminder is kept only when this phone showed it (still in the tray, shown while FitMe was open, or tapped).
      type Shown = { id: number; title?: string; body?: string; extra?: unknown; schedule?: { at?: Date | string } };
      const keep = (n: Shown) => {
        const extra = (n.extra ?? {}) as { kind?: string; category?: string };
        const uid = currentUid();
        if (!uid || extra.kind !== 'reminder' || !n.title) return;
        const at = n.schedule?.at ? new Date(n.schedule.at).getTime() : Date.now();
        void recordShownReminder(uid, { key: String(n.id), category: extra.category ?? 'reminder', title: n.title, body: n.body ?? '', shownAt: Number.isFinite(at) ? at : Date.now(), language: i18n.language });
      };
      void import('@capacitor/local-notifications').then(({ LocalNotifications }) => {
        const delivered = () => void LocalNotifications.getDeliveredNotifications().then((r) => r.notifications.forEach((n) => keep(n as Shown))).catch(() => undefined);
        delivered();
        const onVisible = () => document.visibilityState === 'visible' && delivered();
        document.addEventListener('visibilitychange', onVisible);
        cleanups.push(() => document.removeEventListener('visibilitychange', onVisible));
        void LocalNotifications.addListener('localNotificationReceived', (n) => keep(n as Shown)).then((h) => (alive ? cleanups.push(() => void h.remove()) : void h.remove()));
        return LocalNotifications.addListener('localNotificationActionPerformed', (e) => {
          keep(e.notification as Shown);
          track('notification_opened', { kind: 'reminder' });
          const extra = (e.notification.extra ?? {}) as { route?: string };
          if (e.actionId === 'tap' && extra.route?.startsWith('/')) navigate(extra.route);
        }).then((h) => (alive ? cleanups.push(() => void h.remove()) : void h.remove()));
      });
    } else if ('serviceWorker' in navigator) {
      const onMessage = (e: MessageEvent) => {
        const d = e.data as { type?: string; action?: string; extra?: Record<string, string>; at?: number; route?: string } | null;
        if (d?.type === 'FITME_NAVIGATE' && d.route) navigate(d.route.replace(/^\/app/, '') || '/');
        if (d?.type === 'FITME_NOTIFICATION_ACTION') {
          const type = d.action as PendingAction['type'];
          void handleReminderAction({ type, at: d.at ?? Date.now(), ml: Number(d.extra?.ml) || undefined, scheduleId: d.extra?.scheduleId }).then(() => toast(t('reminders.savedFromNotification'), 'success'));
        }
      };
      navigator.serviceWorker.addEventListener('message', onMessage);
      cleanups.push(() => navigator.serviceWorker.removeEventListener('message', onMessage));
    }
    return () => {
      alive = false;
      cleanups.forEach((c) => c());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- set up once per signed-in shell
  }, []);

  // Plan bought on the website: entitlements/{uid} is live, so the app unlocks by itself. Say so once.
  const plan = useSession((s) => s.plan);
  const lastPlan = useRef<string | null>(null);
  useEffect(() => {
    const rank = (p: string | null) => (p === 'pro' ? 2 : p === 'premium' ? 1 : 0);
    if (lastPlan.current !== null && rank(plan) > rank(lastPlan.current)) toast(t('plans.nowActive', { plan: t(`plans.${plan}`) }), 'success');
    lastPlan.current = plan;
  }, [plan, t]);

  // 3. Strength workout -> live activity (a GPS route, while it runs, takes the Nova Bar instead).
  const active = useWorkoutSession((s) => s.active);
  const togglePause = useWorkoutSession((s) => s.togglePause);
  useEffect(() => {
    const live = useLive.getState();
    if (!active) {
      live.clear('workout');
      return;
    }
    if (live.live?.kind === 'route' || live.live?.kind === 'timer') return;
    live.publish(
      { kind: 'workout', title: active.name || t('workouts.title'), elapsedMs: elapsedMs(active), at: Date.now(), paused: !!active.pausedAt },
      {
        pause: (at) => !useWorkoutSession.getState().active?.pausedAt && togglePause(at),
        resume: (at) => useWorkoutSession.getState().active?.pausedAt && togglePause(at),
        stop: (at) => {
          if (!useWorkoutSession.getState().active?.pausedAt) togglePause(at);
          navigate('/workouts');
          toast(t('live.stopped'), 'info');
        },
      },
    );
  }, [active, t, togglePause, navigate]);

  // 4. Live activity -> Android live notification (only when what it shows changes).
  const live = useLive((s) => s.live);
  const sent = useRef('');
  useEffect(() => {
    if (!hasNativeNotify()) return;
    if (!live) {
      if (sent.current) void NativeNotify.liveStop();
      sent.current = '';
      return;
    }
    const detail = live.detail ?? (live.distanceKm !== undefined ? t('live.distance', { km: n(live.distanceKm, 2) }) : '');
    const key = `${live.title}|${live.paused}|${detail}|${live.kind}`;
    if (key === sent.current) return;
    sent.current = key;
    void NativeNotify.live({
      title: live.title,
      detail,
      gps: live.kind === 'route' && !live.paused,
      paused: live.paused,
      elapsedMs: liveElapsed(live),
      labels: { pause: t('live.pause'), resume: t('live.resume'), stop: t('live.stop'), paused: t('live.paused') },
    }).catch((e) => noteError('live.notify', e));
  }, [live, t, n]);

  // 5. Optional daily live notification: today's steps and calories left, outside workouts.
  const kcalLeft = Math.round(profile.targets.calories - sumNutrients(food.rows.map((r) => r.nutrients)).calories);
  const daily = !!settings?.liveDaily && !live;
  useEffect(() => {
    if (!hasNativeNotify() || !settings) return;
    if (!daily) {
      void NativeNotify.dailyStop();
      return;
    }
    void NativeNotify.daily({
      title: t('live.dailyTitle'),
      text: t(kcalLeft >= 0 ? 'live.dailyText' : 'live.dailyTextOver', { steps: n(stepsToday), kcal: n(Math.abs(kcalLeft)) }),
    });
  }, [daily, settings, stepsToday, kcalLeft, t, n]);

  return null;
}
