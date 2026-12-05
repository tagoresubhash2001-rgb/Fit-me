import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Bell, BellOff, RotateCcw } from 'lucide-react';
import { Button, Card, CardHeader, Select, Skeleton, Switch, toast } from '../../components/ui';
import { saveReminderSettings, useReminderSettings } from '../../data/reminders';
import { useCanUse, useSession } from '../../data/session';
import { NativeNotify, hasNativeNotify } from '../../data/notify';
import { isNative } from '../../lib/platform';
import { useFormat } from '../../lib/hooks';
import { defaultReminderSettings, MEAL_REMINDERS, type ReminderProfile, type ReminderSettings } from '../../domain/reminders';
import { TimeField } from '../onboarding/BodyFields';
import { useAskPermission } from '../permissions/PermissionPrimer';
import type { PermissionState } from '../../data/permissions';

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 0];

/**
 * Settings > Notifications (owner decisions, 29 Nov 2026): master switch, quiet hours and every reminder category
 * with its own times. Defaults come from the user's routine (wake, sleep and work times from onboarding) until they
 * change something. Saved to Firestore (users/{uid}/settings/notifications), so every device uses the same settings.
 */
export function ReminderSettingsCard() {
  const { t, i18n } = useTranslation();
  const { lang } = useFormat();
  const profile = useSession((s) => s.profile)!;
  const allowed = useCanUse('reminders');
  const ask = useAskPermission();
  const { settings, loading } = useReminderSettings();
  const [perm, setPerm] = useState<PermissionState | null>(null);
  const [exact, setExact] = useState(true);
  const [saving, setSaving] = useState(false);

  const refresh = () => {
    void import('../../data/permissions').then((m) => m.permissionState('notifications')).then(setPerm);
    if (hasNativeNotify()) void NativeNotify.exactAlarms().then((r) => setExact(r.exact)).catch(() => undefined);
  };
  useEffect(() => {
    refresh();
    const onVisible = () => document.visibilityState === 'visible' && refresh();
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);

  if (loading || !settings) return <Skeleton className="h-48" />;
  const s = settings;
  const save = async (next: ReminderSettings) => {
    setSaving(true);
    try {
      await saveReminderSettings(next);
    } catch {
      toast(t('common.error'), 'error');
    } finally {
      setSaving(false);
    }
  };
  const set = <K extends keyof ReminderSettings>(k: K, v: ReminderSettings[K]) => void save({ ...s, [k]: v });
  const patch = <K extends keyof ReminderSettings>(k: K, v: Partial<ReminderSettings[K]>) => void save({ ...s, [k]: { ...(s[k] as object), ...v } as ReminderSettings[K] });
  const allow = async () => {
    const r = await ask('notifications');
    setPerm(r);
    if (r === 'granted') toast(t('reminders.allowed'), 'success');
  };
  const wd = (d: number) => new Intl.DateTimeFormat(lang, { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, 10, 1 + d)));
  const off = !s.enabled;

  return (
    <Card id="reminders" className="flex scroll-mt-24 flex-col gap-4">
      <CardHeader title={t('settings.notifications')} icon={<Bell className="h-5 w-5" strokeWidth={1.75} />} />
      <p className="text-small text-muted">{t('settings.notificationsBody')}</p>

      {!allowed ? (
        <p className="rounded-input bg-raised px-3 py-2 text-small text-ink">{t('reminders.locked')}</p>
      ) : (
        <>
          {perm && perm !== 'granted' && perm !== 'unsupported' && (
            <div className="flex flex-col gap-2 rounded-input bg-accent-subtle px-3 py-3" role="status">
              <p className="flex items-center gap-2 text-small font-medium text-ink">
                <BellOff className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                {perm === 'blocked' ? t('reminders.blocked') : t('reminders.notAllowed')}
              </p>
              <Button size="sm" className="self-start" id="reminders-allow" onClick={() => void allow()}>
                {perm === 'blocked' ? t('permissions.openSettings') : t('reminders.allow')}
              </Button>
            </div>
          )}
          {perm === 'unsupported' && <p className="text-small text-muted">{t('reminders.unsupported')}</p>}
          {!isNative() && <p className="text-small text-muted">{t('reminders.webNote')}</p>}
          {isNative() && !exact && perm === 'granted' && (
            <div className="flex flex-col gap-2 rounded-input bg-raised px-3 py-3">
              <p className="text-small text-ink">{t('reminders.inexact')}</p>
              <Button size="sm" variant="secondary" className="self-start" onClick={() => void NativeNotify.openExactAlarmSettings()}>
                {t('reminders.exactButton')}
              </Button>
            </div>
          )}

          <Switch id="reminders-master" label={t('reminders.master')} description={t('reminders.masterBody')} checked={s.enabled} onChange={(v) => set('enabled', v)} disabled={saving} />

          <fieldset disabled={off} className={off ? 'flex flex-col gap-4 opacity-50' : 'flex flex-col gap-4'}>
            <legend className="sr-only">{t('reminders.categories')}</legend>
            <section className="flex flex-col gap-2 border-t border-line pt-3">
              <Switch id="rem-water" label={t('reminders.cat.water')} description={t('reminders.cat.waterBody')} checked={s.water.on} onChange={(v) => patch('water', { on: v })} />
              {s.water.on && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <Select label={t('reminders.every')} value={String(s.water.everyMin)} onChange={(e) => patch('water', { everyMin: Number(e.target.value) })}>
                    {[60, 90, 120, 180, 240].map((m) => (
                      <option key={m} value={m}>
                        {t('reminders.everyHours', { count: m / 60, h: new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 1 }).format(m / 60) })}
                      </option>
                    ))}
                  </Select>
                  <TimeField label={t('reminders.from')} minutes={s.water.from} onChange={(m) => patch('water', { from: m })} />
                  <TimeField label={t('reminders.to')} minutes={s.water.to} onChange={(m) => patch('water', { to: m })} />
                  <Select label={t('reminders.glass')} value={String(s.glassMl)} onChange={(e) => set('glassMl', Number(e.target.value))}>
                    {[150, 200, 250, 300, 350, 500].map((ml) => (
                      <option key={ml} value={ml}>
                        {t('reminders.ml', { ml })}
                      </option>
                    ))}
                  </Select>
                </div>
              )}
            </section>

            {MEAL_REMINDERS.map((m) => (
              <section key={m} className="flex flex-col gap-2 border-t border-line pt-3">
                <Switch id={`rem-${m}`} label={t(`reminders.cat.${m}`)} checked={s[m].on} onChange={(v) => patch(m, { on: v })} />
                {s[m].on && <TimeField label={t('reminders.time')} minutes={s[m].time} onChange={(time) => patch(m, { time })} />}
              </section>
            ))}

            <section className="flex flex-col gap-2 border-t border-line pt-3">
              <Switch id="rem-workout" label={t('reminders.cat.workout')} description={t('reminders.cat.workoutBody')} checked={s.workout.on} onChange={(v) => patch('workout', { on: v })} />
              {s.workout.on && (
                <>
                  <TimeField label={t('reminders.time')} minutes={s.workout.time} onChange={(time) => patch('workout', { time })} />
                  <div role="group" aria-label={t('reminders.days')} className="flex flex-wrap gap-2">
                    {WEEKDAYS.map((d) => {
                      const on = s.workout.days.includes(d);
                      return (
                        <button
                          key={d}
                          type="button"
                          aria-pressed={on}
                          onClick={() => patch('workout', { days: on ? s.workout.days.filter((x) => x !== d) : [...s.workout.days, d] })}
                          className={on ? 'min-h-11 min-w-11 rounded-full bg-primary px-3 text-small font-semibold text-on-primary' : 'min-h-11 min-w-11 rounded-full border border-line bg-surface px-3 text-small text-ink'}
                        >
                          {wd(d)}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </section>

            <section className="flex flex-col gap-2 border-t border-line pt-3">
              <Switch id="rem-sleep" label={t('reminders.cat.sleep')} checked={s.sleep.on} onChange={(v) => patch('sleep', { on: v })} />
              {s.sleep.on && (
                <Select label={t('reminders.before')} value={String(s.sleep.minutesBefore)} onChange={(e) => patch('sleep', { minutesBefore: Number(e.target.value) })}>
                  {[15, 30, 45, 60, 90].map((m) => (
                    <option key={m} value={m}>
                      {t('reminders.minutesBefore', { m })}
                    </option>
                  ))}
                </Select>
              )}
            </section>

            <section className="flex flex-col gap-2 border-t border-line pt-3">
              <Switch id="rem-weigh" label={t('reminders.cat.weighIn')} checked={s.weighIn.on} onChange={(v) => patch('weighIn', { on: v })} />
              {s.weighIn.on && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Select label={t('reminders.day')} value={String(s.weighIn.weekday)} onChange={(e) => patch('weighIn', { weekday: Number(e.target.value) })}>
                    {WEEKDAYS.map((d) => (
                      <option key={d} value={d}>
                        {new Intl.DateTimeFormat(lang, { weekday: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, 10, 1 + d)))}
                      </option>
                    ))}
                  </Select>
                  <TimeField label={t('reminders.time')} minutes={s.weighIn.time} onChange={(time) => patch('weighIn', { time })} />
                </div>
              )}
            </section>

            <section className="flex flex-col gap-2 border-t border-line pt-3">
              <Switch id="rem-planner" label={t('reminders.cat.planner')} description={t('reminders.cat.plannerBody')} checked={s.planner.on} onChange={(v) => patch('planner', { on: v })} />
              {s.planner.on && (
                <Select label={t('reminders.lead')} value={String(s.planner.leadMin)} onChange={(e) => patch('planner', { leadMin: Number(e.target.value) })}>
                  {[0, 5, 10, 15, 30, 60].map((m) => (
                    <option key={m} value={m}>
                      {m === 0 ? t('reminders.atTime') : t('reminders.minutesBefore', { m })}
                    </option>
                  ))}
                </Select>
              )}
            </section>

            <section className="flex flex-col gap-2 border-t border-line pt-3">
              <Switch id="rem-yoga" label={t('reminders.cat.yoga')} checked={s.yoga.on} onChange={(v) => patch('yoga', { on: v })} />
              {s.yoga.on && (
                <>
                  <TimeField label={t('reminders.time')} minutes={s.yoga.time} onChange={(time) => patch('yoga', { time })} />
                  <div role="group" aria-label={t('reminders.days')} className="flex flex-wrap gap-2">
                    {WEEKDAYS.map((d) => {
                      const on = s.yoga.days.includes(d);
                      return (
                        <button
                          key={d}
                          type="button"
                          aria-pressed={on}
                          onClick={() => patch('yoga', { days: on ? s.yoga.days.filter((x) => x !== d) : [...s.yoga.days, d] })}
                          className={on ? 'min-h-11 min-w-11 rounded-full bg-primary px-3 text-small font-semibold text-on-primary' : 'min-h-11 min-w-11 rounded-full border border-line bg-surface px-3 text-small text-ink'}
                        >
                          {wd(d)}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </section>

            <section className="flex flex-col gap-2 border-t border-line pt-3">
              <Switch id="rem-medication" label={t('reminders.cat.medication')} description={t('reminders.cat.medicationBody')} checked={s.medication.on} onChange={(v) => patch('medication', { on: v })} />
            </section>

            <section className="flex flex-col gap-2 border-t border-line pt-3">
              <Switch id="rem-glucose" label={t('reminders.cat.glucose')} description={t('reminders.cat.glucoseBody')} checked={s.glucose.on} onChange={(v) => patch('glucose', { on: v })} />
              {s.glucose.on && (
                <>
                  {s.glucose.times.map((gm, i) => (
                    <div key={i} className="flex items-end gap-2">
                      <div className="min-w-0 flex-1">
                        <TimeField label={t('reminders.timeN', { n: i + 1 })} minutes={gm} onChange={(time) => patch('glucose', { times: s.glucose.times.map((x, j) => (j === i ? time : x)) })} />
                      </div>
                      {s.glucose.times.length > 1 && (
                        <Button size="sm" variant="ghost" onClick={() => patch('glucose', { times: s.glucose.times.filter((_, j) => j !== i) })}>
                          {t('common.delete')}
                        </Button>
                      )}
                    </div>
                  ))}
                  {s.glucose.times.length < 6 && (
                    <Button id="rem-glucose-add" size="sm" variant="ghost" className="self-start" onClick={() => patch('glucose', { times: [...s.glucose.times, Math.min(1439, (s.glucose.times[s.glucose.times.length - 1] ?? 420) + 180)] })}>
                      {t('reminders.addTime')}
                    </Button>
                  )}
                </>
              )}
            </section>

            <section className="flex flex-col gap-2 border-t border-line pt-3">
              <Switch id="rem-walk" label={t('reminders.cat.walk')} description={t('reminders.cat.walkBody')} checked={s.walk.on} onChange={(v) => patch('walk', { on: v })} />
              {s.walk.on && <TimeField label={t('reminders.time')} minutes={s.walk.time} onChange={(time) => patch('walk', { time })} />}
            </section>

            <section className="flex flex-col gap-2 border-t border-line pt-3">
              <Switch id="rem-summary" label={t('reminders.cat.summary')} description={t('reminders.cat.summaryBody')} checked={s.summary.on} onChange={(v) => patch('summary', { on: v })} />
              {s.summary.on && <TimeField label={t('reminders.time')} minutes={s.summary.time} onChange={(time) => patch('summary', { time })} />}
            </section>

            <section className="flex flex-col gap-2 border-t border-line pt-3">
              <p className="text-body font-medium text-ink">{t('reminders.quiet')}</p>
              <p className="text-small text-muted">{t('reminders.quietBody')}</p>
              <div className="grid grid-cols-2 gap-3">
                <TimeField label={t('reminders.from')} minutes={s.quietStart} onChange={(m) => set('quietStart', m)} />
                <TimeField label={t('reminders.to')} minutes={s.quietEnd} onChange={(m) => set('quietEnd', m)} />
              </div>
            </section>
          </fieldset>

          {hasNativeNotify() && (
            <Switch id="live-daily" className="border-t border-line pt-3" label={t('live.dailySetting')} description={t('live.dailySettingBody')} checked={s.liveDaily} onChange={(v) => set('liveDaily', v)} />
          )}

          <Button
            variant="ghost"
            size="sm"
            className="self-start"
            icon={<RotateCcw className="h-4 w-4" strokeWidth={1.75} />}
            onClick={() => void save({ ...defaultReminderSettings(profile as ReminderProfile), liveDaily: s.liveDaily }).then(() => toast(t('reminders.resetDone'), 'success'))}
          >
            {t('reminders.reset')}
          </Button>
        </>
      )}
    </Card>
  );
}

/**
 * The moment to ask for notifications: once, on Home, after onboarding. Explains what reminders do, then the system
 * prompt (through the shared explanation sheet). "Not now" is remembered on the account, and Settings always has it.
 */
export function ReminderPrimerCard() {
  const { t } = useTranslation();
  const uid = useSession((s) => s.user?.uid);
  const allowed = useCanUse('reminders');
  const ask = useAskPermission();
  const [perm, setPerm] = useState<PermissionState | null>(null);
  const [dismissed, setDismissed] = useState<boolean | null>(null);
  useEffect(() => {
    void import('../../data/permissions').then((m) => m.permissionState('notifications')).then(setPerm);
    if (!uid) return;
    void import('firebase/firestore').then(async ({ doc, getDoc }) => {
      const { db } = await import('../../lib/firebase');
      const s = await getDoc(doc(db(), `users/${uid}/settings/notifications`)).catch(() => null);
      setDismissed(!!s?.get('primerDismissed'));
    });
  }, [uid]);
  if (!allowed || perm !== 'prompt' || dismissed !== false) return null;
  const remember = async () => {
    setDismissed(true);
    const [{ doc, setDoc }, { db }] = await Promise.all([import('firebase/firestore'), import('../../lib/firebase')]);
    await setDoc(doc(db(), `users/${uid}/settings/notifications`), { primerDismissed: true }, { merge: true }).catch(() => undefined);
  };
  return (
    <Card className="flex items-start gap-3 md:col-span-12" id="reminder-primer">
      <Bell className="mt-0.5 h-5 w-5 shrink-0 text-primary-text" strokeWidth={1.75} />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <p className="text-body font-semibold text-ink">{t('reminders.primerTitle')}</p>
        <p className="text-small text-muted">{t('reminders.primerBody')}</p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" id="primer-allow" onClick={() => void ask('notifications').then((r) => (setPerm(r), void remember()))}>
            {t('reminders.allow')}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => void remember()}>
            {t('permissions.notNow')}
          </Button>
        </div>
      </div>
    </Card>
  );
}
