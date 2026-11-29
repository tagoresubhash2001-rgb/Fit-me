import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { httpsCallable } from 'firebase/functions';
import { Bot, CalendarRange, Camera, Dumbbell, Lock, Salad } from 'lucide-react';
import { Button, Card, Input, PageHeader, Select, Sheet, toast } from '../../components/ui';
import { functions } from '../../lib/firebase';
import { useCanUse, useSession } from '../../data/session';
import { createRecord } from '../../data/records';
import { useFormat, useToday } from '../../lib/hooks';
import { addDays } from '../../domain/dates';
import type { ScheduleKind } from '../../domain/models';
import { TimeField } from '../onboarding/BodyFields';

type Kind = 'mealPlan' | 'workout' | 'weekPlan';
type Meal = { slot: string; time: string; name: string; description: string };
type MealPlan = { days: Array<{ day: number; meals: Meal[] }>; note: string };
type Workout = { name: string; minutes: number; exercises: Array<{ name: string; sets: number; reps?: number; seconds?: number; restSeconds: number; tip: string }>; note: string };
type WeekPlan = { items: Array<{ dayOffset: number; time: string; kind: ScheduleKind; title: string }>; note: string };
type Result = { kind: 'mealPlan'; draft: MealPlan } | { kind: 'workout'; draft: Workout } | { kind: 'weekPlan'; draft: WeekPlan };

const ICON = { mealPlan: Salad, workout: Dumbbell, weekPlan: CalendarRange } as const;
const mins = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return Math.min(1439, Math.max(0, h * 60 + m));
};

/**
 * AI hub (PRD module 12): the food photo scan plus the meal-plan, workout and week-plan generators in one place.
 * Generators run in a Cloud Function (Pro, checked on the server) and return a draft; the user sees a preview and
 * the items are added to the planner only when they tap "Add to my plan" (source "ai"). Nothing is logged as eaten
 * or done.
 */
export default function AiHubScreen() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [kind, setKind] = useState<Kind | null>(null);
  const can = { mealPlan: useCanUse('mealPlanGenerator'), workout: useCanUse('workoutGenerator'), weekPlan: useCanUse('aiPlanner') };
  const canScan = useCanUse('foodPhotoScan');
  return (
    <div className="stagger mx-auto flex w-full max-w-3xl flex-col gap-4" id="ai-hub">
      <PageHeader title={t('ai.title')} subtitle={t('ai.subtitle')} />
      <Card onPress={() => navigate('/food?add=auto')} pressLabel={t('ai.scan')} className="flex items-center gap-3">
        <Camera className="h-6 w-6 shrink-0 text-primary-text" strokeWidth={1.75} />
        <div className="min-w-0 flex-1">
          <p className="text-body font-semibold text-ink">{t('ai.scan')}</p>
          <p className="text-small text-muted">{canScan ? t('ai.scanBody') : t('ai.lockedPremium')}</p>
        </div>
      </Card>
      {(['mealPlan', 'workout', 'weekPlan'] as const).map((k) => {
        const Icon = ICON[k];
        return (
          <Card key={k} onPress={() => (can[k] ? setKind(k) : navigate('/plans?highlight=pro'))} pressLabel={t(`ai.${k}.title`)} className="flex items-center gap-3" id={`ai-${k}`}>
            <Icon className="h-6 w-6 shrink-0 text-primary-text" strokeWidth={1.75} />
            <div className="min-w-0 flex-1">
              <p className="text-body font-semibold text-ink">{t(`ai.${k}.title`)}</p>
              <p className="text-small text-muted">{can[k] ? t(`ai.${k}.body`) : t('ai.lockedPro')}</p>
            </div>
            {!can[k] && <Lock className="h-5 w-5 shrink-0 text-muted" strokeWidth={1.75} />}
          </Card>
        );
      })}
      <p className="text-caption text-muted">{t('ai.note')}</p>
      {kind && <GenerateSheet kind={kind} onClose={() => setKind(null)} />}
    </div>
  );
}

function GenerateSheet({ kind, onClose }: { kind: Kind; onClose: () => void }) {
  const { t } = useTranslation();
  const { date, n } = useFormat();
  const today = useToday();
  const profile = useSession((s) => s.profile)!;
  const [days, setDays] = useState(3);
  const [minutes, setMinutes] = useState(30);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [workoutTime, setWorkoutTime] = useState(18 * 60);

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = (await httpsCallable(functions(), 'aiGenerate', { timeout: 95000 })({ kind, days, minutes, notes })).data as Result;
      setResult(r);
    } catch (e) {
      const code = String((e as { code?: string }).code ?? '');
      setError(code.includes('resource-exhausted') ? t('ai.limit') : code.includes('permission-denied') ? t('ai.lockedPro') : t('ai.error'));
    } finally {
      setBusy(false);
    }
  };

  const add = () => {
    if (!result) return;
    let count = 0;
    const put = (d: string, kindOf: ScheduleKind, title: string, timeMinutes: number, notesText?: string, ref?: string) => {
      count++;
      void createRecord('schedule', { title: title.slice(0, 120), kind: kindOf, timeMinutes, repeat: 'none', seriesId: null, movedFrom: null, notes: notesText?.slice(0, 500), ref: ref ?? null }, { date: d, status: 'planned', source: 'ai' });
    };
    if (result.kind === 'mealPlan') for (const d of result.draft.days) for (const m of d.meals) put(addDays(today, d.day - 1), 'meal', m.name, mins(m.time), m.description, m.slot);
    if (result.kind === 'weekPlan') for (const i of result.draft.items) put(addDays(today, i.dayOffset), i.kind, i.title, mins(i.time));
    if (result.kind === 'workout') put(today, 'workout', result.draft.name, workoutTime, result.draft.exercises.map((e) => `${e.sets} x ${e.reps ? e.reps : `${e.seconds ?? 30} s`} ${e.name}`).join(', '));
    toast(t('ai.added', { count }), 'success');
    onClose();
  };

  return (
    <Sheet open onClose={onClose} closeLabel={t('common.close')} title={t(`ai.${kind}.title`)}>
      <div className="flex flex-col gap-4" id="ai-sheet">
        {!result ? (
          <>
            {kind === 'mealPlan' && (
              <Select label={t('ai.days')} value={String(days)} onChange={(e) => setDays(Number(e.target.value))}>
                {[1, 3, 5, 7].map((d) => (
                  <option key={d} value={d}>
                    {t('ai.daysValue', { count: d })}
                  </option>
                ))}
              </Select>
            )}
            {kind === 'workout' && (
              <Select label={t('ai.minutes')} value={String(minutes)} onChange={(e) => setMinutes(Number(e.target.value))}>
                {[15, 20, 30, 45, 60].map((m) => (
                  <option key={m} value={m}>
                    {t('ai.minutesValue', { m })}
                  </option>
                ))}
              </Select>
            )}
            <p className="text-small text-muted">{t(`ai.${kind}.uses`, { kcal: n(profile.targets.calories) })}</p>
            <Input id="ai-notes" label={t('ai.notes')} value={notes} maxLength={300} onChange={(e) => setNotes(e.target.value)} placeholder={t(`ai.${kind}.notesPlaceholder`)} />
            {error && (
              <p role="alert" className="text-small text-danger-text">
                {error}
              </p>
            )}
            <Button id="ai-generate" loading={busy} icon={<Bot className="h-[18px] w-[18px]" strokeWidth={1.75} />} onClick={() => void run()}>
              {busy ? t('ai.working') : t('ai.generate')}
            </Button>
          </>
        ) : (
          <>
            <div className="flex flex-col gap-3" id="ai-preview">
              {result.kind === 'mealPlan' &&
                result.draft.days.map((d) => (
                  <section key={d.day} className="rounded-input bg-raised p-3">
                    <h3 className="text-body font-semibold text-ink">{date(addDays(today, d.day - 1), { weekday: 'long', day: 'numeric', month: 'short' })}</h3>
                    <ul className="mt-1 flex flex-col gap-1">
                      {d.meals.map((m, i) => (
                        <li key={i} className="text-small text-ink">
                          <span className="font-medium">{m.time} · {m.name}</span>
                          <span className="block text-muted">{m.description}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              {result.kind === 'weekPlan' &&
                [...new Set(result.draft.items.map((i) => i.dayOffset))].sort((a, b) => a - b).map((off) => (
                  <section key={off} className="rounded-input bg-raised p-3">
                    <h3 className="text-body font-semibold text-ink">{date(addDays(today, off), { weekday: 'long', day: 'numeric', month: 'short' })}</h3>
                    <ul className="mt-1 flex flex-col gap-1">
                      {result.draft.items.filter((i) => i.dayOffset === off).sort((a, b) => a.time.localeCompare(b.time)).map((i, k) => (
                        <li key={k} className="text-small text-ink">
                          {i.time} · {i.title}
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              {result.kind === 'workout' && (
                <section className="rounded-input bg-raised p-3">
                  <h3 className="text-body font-semibold text-ink">
                    {result.draft.name} · {t('ai.minutesValue', { m: result.draft.minutes })}
                  </h3>
                  <ol className="mt-1 flex list-decimal flex-col gap-1 ps-5">
                    {result.draft.exercises.map((e, i) => (
                      <li key={i} className="text-small text-ink">
                        {e.sets} x {e.reps ? e.reps : t('ai.seconds', { s: e.seconds ?? 30 })} {e.name}
                        <span className="block text-muted">{e.tip}</span>
                      </li>
                    ))}
                  </ol>
                </section>
              )}
              {result.draft.note && <p className="text-small text-muted">{result.draft.note}</p>}
              {result.kind === 'mealPlan' && <p className="text-small text-muted">{t('ai.mealPlan.target', { kcal: n(profile.targets.calories) })}</p>}
            </div>
            {result.kind === 'workout' && <TimeField label={t('ai.workoutTime')} minutes={workoutTime} onChange={setWorkoutTime} />}
            <p className="text-caption text-muted">{t('ai.review')}</p>
            <div className="flex flex-wrap gap-2">
              <Button id="ai-add" onClick={add}>
                {t('ai.addToPlan')}
              </Button>
              <Button variant="secondary" onClick={() => setResult(null)}>
                {t('ai.again')}
              </Button>
            </div>
          </>
        )}
      </div>
    </Sheet>
  );
}

