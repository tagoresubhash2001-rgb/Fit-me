import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { CalendarPlus, Minus, NotebookPen, Play, Plus, RefreshCw, Save, ShieldCheck, X } from 'lucide-react';
import { Badge, Button, Card, CardHeader, Choice, EmptyState, IconButton, PageHeader, Skeleton, Switch, Tabs, cn, toast } from '../../components/ui';
import { db } from '../../lib/firebase';
import { currentUid, useCanUse, useSession } from '../../data/session';
import { useAllRecords } from '../../data/useRecords';
import { createRecord, updateRecord } from '../../data/records';
import { useFormat, useToday } from '../../lib/hooks';
import { weekday } from '../../domain/dates';
import {
  PLAN_SLOTS,
  buildMealPlan,
  dayTotals,
  servingStep,
  setServings,
  swapItem,
  type MealPlanPrefs,
  type PlanDay,
  type PlanFood,
  type PlanSlot,
} from '../../domain/mealPlan';
import { FITNESS_GOALS, buildFitnessPlan, weeklyMinutes, type FitnessDay, type FitnessGoal, type FitnessPlanResult, type PlanSession } from '../../domain/fitnessPlan';
import { SAFETY_FLAGS, type SafetyFlag } from '../../domain/yoga';
import type { MealSlot } from '../../domain/models';

/** Cuisines offered as preferences (values are PlanFood.cuisine; labels in planBuilder.cuisine.*). */
const CUISINES: Array<[string, string]> = [
  ['South Indian', 'southIndian'],
  ['Andhra and Telangana', 'andhra'],
  ['Kerala', 'kerala'],
  ['North Indian', 'northIndian'],
  ['Punjabi', 'punjabi'],
  ['Gujarati', 'gujarati'],
  ['Indo-Chinese', 'indoChinese'],
  ['Global', 'global'],
  ['Italian', 'italian'],
  ['American', 'american'],
  ['Middle Eastern', 'middleEastern'],
  ['Indonesian', 'indonesian'],
];
/** "What I have at home" choices (PlanFood.ingredients keys; labels in planBuilder.ing.*). */
const HAVE = ['rice', 'atta', 'ragi', 'oats', 'moongDal', 'toorDal', 'chanaDal', 'rajma', 'chickpeas', 'paneer', 'curd', 'egg', 'chicken', 'fish', 'spinach', 'potato'];
const MEAL_TIME: Record<PlanSlot, number> = { breakfast: 8 * 60, lunch: 13 * 60, snack: 17 * 60, dinner: 20 * 60 };
const DIARY_SLOT: Record<PlanSlot, MealSlot> = { breakfast: 'breakfast', lunch: 'lunch', snack: 'evening_snack', dinner: 'dinner' };
/** Firestore refuses undefined values. */
const plain = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

interface SavedMealPlan {
  id: string;
  date: string;
  days: PlanDay[];
  calories: number;
  proteinG: number;
  prefs: Pick<MealPlanPrefs, 'cuisines' | 'budget' | 'have' | 'diabetes' | 'days'>;
}
interface SavedFitnessPlan extends FitnessPlanResult {
  id: string;
  date: string;
  goal: FitnessGoal;
  weeks: 1 | 4;
  minutes: number;
  trainDays: number[];
  clinicianNote: string;
}

const latest = <T extends { date: string; status?: string }>(rows: T[]) => [...rows].filter((r) => r.status !== 'deleted').sort((a, b) => b.date.localeCompare(a.date))[0];

/**
 * Personal plans (Phase 7 C + D): a rules-based meal plan from FitMe standard recipes and a fitness plan with
 * safety filters, both built on the phone from the user's own profile and choices, editable, saved to Firestore,
 * and addable to the planner. No AI and no invented numbers: food values come from the recipe calculation.
 */
export default function PlanBuilderScreen() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'fitness' ? 'fitness' : 'meals';
  return (
    <div className="stagger flex flex-col gap-4">
      <PageHeader title={t('planBuilder.title')} subtitle={t('planBuilder.subtitle')} />
      <Tabs
        ariaLabel={t('planBuilder.title')}
        value={tab}
        onChange={(v) => setParams({ tab: v }, { replace: true })}
        items={[
          { id: 'meals', label: t('planBuilder.tabs.meals') },
          { id: 'fitness', label: t('planBuilder.tabs.fitness') },
        ]}
      />
      {tab === 'meals' ? <MealPlanner /> : <FitnessPlanner />}
    </div>
  );
}

// ------------------------------------------------------------------ meals

function usePlanFoods(): PlanFood[] | null {
  const [foods, setFoods] = useState<PlanFood[] | null>(null);
  useEffect(() => {
    let live = true;
    void import('../../data/planFoods.json').then((m) => live && setFoods(m.default as PlanFood[]));
    return () => {
      live = false;
    };
  }, []);
  return foods;
}

function MealPlanner() {
  const { t } = useTranslation();
  const { n, date } = useFormat();
  const today = useToday();
  const profile = useSession((s) => s.profile);
  const canPlan = useCanUse('planner');
  const foods = usePlanFoods();
  const saved = useAllRecords<SavedMealPlan & { status?: string }>('mealPlans', 20);
  const current = latest(saved.rows);
  const [days, setDays] = useState<1 | 7>(7);
  const [cuisines, setCuisines] = useState<string[]>([]);
  const [budget, setBudget] = useState(false);
  const [diabetes, setDiabetes] = useState(false);
  const [have, setHave] = useState<string[]>([]);
  const [plan, setPlan] = useState<{ id: string | null; days: PlanDay[] } | null>(null);
  const [dayIdx, setDayIdx] = useState(0);
  const [seed, setSeed] = useState(() => Date.now() % 100000);
  const [busy, setBusy] = useState(false);

  // Open the last saved plan once it loads.
  useEffect(() => {
    if (plan || !current) return;
    setPlan({ id: current.id, days: current.days });
    setCuisines(current.prefs?.cuisines ?? []);
    setBudget(!!current.prefs?.budget);
    setDiabetes(!!current.prefs?.diabetes);
    setHave(current.prefs?.have ?? []);
    setDays(current.days.length > 1 ? 7 : 1);
  }, [current, plan]);

  if (!profile || !foods || saved.loading) return <Skeleton className="h-64" />;
  const targets = profile.targets;
  const prefs: MealPlanPrefs = {
    diet: profile.dietType,
    allergies: profile.allergies ?? [],
    restrictions: profile.restrictions ?? [],
    cuisines,
    country: profile.country,
    budget,
    have,
    diabetes,
    calories: Math.round(targets.calories),
    proteinG: Math.round(targets.proteinG),
    days,
    start: today,
    seed,
  };
  const create = () => {
    const next = seed + 1;
    setSeed(next);
    const d = buildMealPlan(foods, { ...prefs, seed: next });
    if (!d.some((x) => x.meals.some((m) => m.items.length))) {
      toast(t('planBuilder.meals.empty'), 'error');
      return;
    }
    setPlan({ id: null, days: d });
    setDayIdx(0);
  };
  const day = plan?.days[Math.min(dayIdx, (plan?.days.length ?? 1) - 1)];
  const editDay = (d: PlanDay) => setPlan((p) => (p ? { ...p, days: p.days.map((x, i) => (i === dayIdx ? d : x)) } : p));
  const save = async () => {
    if (!plan) return;
    setBusy(true);
    const data = plain({ days: plan.days, calories: prefs.calories, proteinG: prefs.proteinG, prefs: { cuisines, budget, have, diabetes, days } });
    try {
      if (plan.id) await updateRecord('mealPlans', plan.id, { ...data, date: plan.days[0].date });
      else setPlan({ ...plan, id: await createRecord('mealPlans', data, { date: plan.days[0].date }) });
      toast(t('planBuilder.saved'), 'success');
    } finally {
      setBusy(false);
    }
  };
  const logMeal = (slot: PlanSlot) => {
    if (!day) return;
    const meal = day.meals.find((m) => m.slot === slot);
    for (const it of meal?.items ?? [])
      void createRecord(
        'foodLogs',
        {
          slot: DIARY_SLOT[slot],
          foodId: it.foodId,
          name: it.name,
          servingLabel: it.servingLabel,
          servings: it.servings,
          grams: it.grams,
          foodSource: 'curated',
          nutrients: { calories: it.calories, proteinG: it.proteinG, carbsG: it.carbsG, fatG: it.fatG, fiberG: it.fiberG },
        },
        { date: day.date },
      );
    toast(t('planBuilder.meals.logged'), 'success');
  };
  const addToPlanner = () => {
    if (!plan) return;
    let count = 0;
    for (const d of plan.days)
      for (const m of d.meals) {
        if (!m.items.length) continue;
        count++;
        void createRecord(
          'schedule',
          { title: m.items.map((i) => i.name).join(' + ').slice(0, 120), kind: 'meal', timeMinutes: MEAL_TIME[m.slot], repeat: 'none', seriesId: null, movedFrom: null, ref: DIARY_SLOT[m.slot] },
          { date: d.date, status: 'planned' },
        );
      }
    toast(t('planBuilder.addedToPlanner', { count }), 'success');
  };
  const listOr = (xs: string[], key: string) => (xs.length ? xs.map((x) => t(`${key}.${x}`, { defaultValue: x })).join(', ') : t('planBuilder.none'));

  return (
    <>
      <p id="mp-disclaimer" role="note" className="card-enter rounded-input bg-raised p-3 text-small text-muted">
        {t('planBuilder.meals.disclaimer')}
      </p>
      <Card id="mp-form" className="flex flex-col gap-4">
        <CardHeader title={t('planBuilder.meals.formTitle')} subtitle={t('planBuilder.meals.target', { kcal: n(prefs.calories), protein: n(prefs.proteinG) })} />
        <p className="text-small text-muted">
          {t('planBuilder.meals.profileLine', {
            diet: t(`diet.${profile.dietType}`),
            allergies: listOr(profile.allergies ?? [], 'allergen'),
            restrictions: listOr(profile.restrictions ?? [], 'restriction'),
          })}{' '}
          <Link to="/settings#profile" className="font-semibold text-primary-text hover:underline">
            {t('planBuilder.changeInSettings')}
          </Link>
        </p>
        <Tabs
          ariaLabel={t('planBuilder.meals.length')}
          value={String(days)}
          onChange={(v) => setDays(v === '1' ? 1 : 7)}
          items={[
            { id: '1', label: t('planBuilder.meals.days1') },
            { id: '7', label: t('planBuilder.meals.days7') },
          ]}
        />
        <fieldset>
          <legend className="mb-2 text-small font-semibold text-ink">{t('planBuilder.meals.cuisines')}</legend>
          <div className="flex flex-wrap gap-2" id="mp-cuisines">
            {CUISINES.map(([value, key]) => (
              <Chip key={key} on={cuisines.includes(value)} onClick={() => setCuisines((c) => (c.includes(value) ? c.filter((x) => x !== value) : [...c, value]))}>
                {t(`planBuilder.cuisine.${key}`)}
              </Chip>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-2 text-small font-semibold text-ink">{t('planBuilder.meals.have')}</legend>
          <div className="flex flex-wrap gap-2" id="mp-have">
            {HAVE.map((k) => (
              <Chip key={k} on={have.includes(k)} onClick={() => setHave((h) => (h.includes(k) ? h.filter((x) => x !== k) : [...h, k]))}>
                {t(`planBuilder.ing.${k}`)}
              </Chip>
            ))}
          </div>
        </fieldset>
        <Switch id="mp-budget" label={t('planBuilder.meals.budget')} description={t('planBuilder.meals.budgetHint')} checked={budget} onChange={setBudget} />
        <Switch id="mp-diabetes" label={t('planBuilder.meals.diabetes')} description={t('planBuilder.meals.diabetesHint')} checked={diabetes} onChange={setDiabetes} />
        <Button id="mp-create" icon={<RefreshCw className="h-4 w-4" strokeWidth={1.75} />} onClick={create}>
          {plan ? t('planBuilder.remake') : t('planBuilder.meals.create')}
        </Button>
      </Card>

      {!plan ? (
        <EmptyState title={t('planBuilder.meals.noneTitle')} description={t('planBuilder.meals.noneBody')} />
      ) : (
        <Card id="mp-plan" className="flex flex-col gap-3">
          <CardHeader title={plan.id ? t('planBuilder.savedPlan') : t('planBuilder.newPlan')} subtitle={t('planBuilder.meals.source')} />
          {plan.days.length > 1 && (
            <div role="tablist" aria-label={t('planBuilder.meals.length')} className="flex gap-2 overflow-x-auto pb-1">
              {plan.days.map((d, i) => (
                <Chip key={d.date} on={i === dayIdx} onClick={() => setDayIdx(i)} role="tab">
                  {date(d.date, { weekday: 'short', day: 'numeric' })}
                </Chip>
              ))}
            </div>
          )}
          {day && (
            <>
              <DayTotalsLine day={day} target={prefs.calories} protein={prefs.proteinG} />
              {PLAN_SLOTS.map((slot) => {
                const meal = day.meals.find((m) => m.slot === slot);
                return (
                  <section key={slot} data-meal={slot} className="rounded-input border border-line p-3">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <h3 className="text-body font-semibold text-ink">{t(slot === 'snack' ? 'planBuilder.snack' : `slots.${slot}`)}</h3>
                      {!!meal?.items.length && (
                        <Button size="sm" variant="ghost" data-action="log" icon={<NotebookPen className="h-4 w-4" strokeWidth={1.75} />} onClick={() => logMeal(slot)}>
                          {t('planBuilder.meals.log')}
                        </Button>
                      )}
                    </div>
                    {!meal?.items.length ? (
                      <p className="text-small text-muted">{t('planBuilder.meals.emptyMeal')}</p>
                    ) : (
                      <ul className="flex flex-col gap-2">
                        {meal.items.map((it, i) => {
                          const f = foods.find((x) => x.id === it.foodId);
                          const step = f ? servingStep(f) : 1;
                          return (
                            <li key={`${it.foodId}-${i}`} data-item={it.foodId} className="flex flex-col gap-1">
                              <div className="min-w-0">
                                <p className="text-body text-ink">{f?.names?.[profile.language] ?? it.name}</p>
                                <p className="text-caption text-muted tabular-nums">
                                  {n(it.servings, 1)} × {it.servingLabel} · {n(it.calories)} kcal · {t('planBuilder.proteinShort', { g: n(it.proteinG, 1) })}
                                </p>
                              </div>
                              <div className="flex items-center justify-end gap-1">
                                <IconButton label={t('planBuilder.less')} data-action="less" onClick={() => editDay(setServings(foods, day, slot, i, it.servings - step))}>
                                  <Minus className="h-4 w-4" strokeWidth={1.75} />
                                </IconButton>
                                <IconButton label={t('planBuilder.more')} data-action="more" onClick={() => editDay(setServings(foods, day, slot, i, it.servings + step))}>
                                  <Plus className="h-4 w-4" strokeWidth={1.75} />
                                </IconButton>
                                <IconButton label={t('planBuilder.swap')} data-action="swap" onClick={() => editDay(swapItem(foods, prefs, day, slot, i, seed + i + dayIdx * 7 + (Date.now() % 97)))}>
                                  <RefreshCw className="h-4 w-4" strokeWidth={1.75} />
                                </IconButton>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </section>
                );
              })}
            </>
          )}
          <div className="flex flex-wrap gap-2">
            <Button id="mp-save" loading={busy} icon={<Save className="h-4 w-4" strokeWidth={1.75} />} onClick={() => void save()}>
              {t('planBuilder.save')}
            </Button>
            {canPlan && (
              <Button id="mp-planner" variant="secondary" icon={<CalendarPlus className="h-4 w-4" strokeWidth={1.75} />} onClick={addToPlanner}>
                {t('planBuilder.addToPlanner')}
              </Button>
            )}
          </div>
        </Card>
      )}
    </>
  );
}

function DayTotalsLine({ day, target, protein }: { day: PlanDay; target: number; protein: number }) {
  const { t } = useTranslation();
  const { n } = useFormat();
  const tot = dayTotals(day);
  return (
    <dl id="mp-totals" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {(
        [
          ['calories', `${n(tot.calories)} / ${n(target)} kcal`],
          ['protein', `${n(tot.proteinG, 0)} / ${n(protein)} g`],
          ['carbs', `${n(tot.carbsG, 0)} g`],
          ['fiber', `${n(tot.fiberG, 0)} g`],
        ] as const
      ).map(([k, v]) => (
        <div key={k} data-total={k} className="rounded-input bg-raised p-3">
          <dt className="text-caption text-muted">{t(`planBuilder.totals.${k}`)}</dt>
          <dd className="text-body font-bold text-ink tabular-nums">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function Chip({ on, onClick, children, role }: { on: boolean; onClick: () => void; children: React.ReactNode; role?: string }) {
  return (
    <button
      type="button"
      role={role ?? 'checkbox'}
      aria-checked={role ? undefined : on}
      aria-selected={role ? on : undefined}
      onClick={onClick}
      className={cn(
        'min-h-10 shrink-0 rounded-full border px-3 text-small font-medium transition-colors duration-150',
        on ? 'border-primary bg-primary-subtle text-primary-text' : 'border-line bg-surface text-ink hover:bg-raised',
      )}
    >
      {children}
    </button>
  );
}

// ------------------------------------------------------------------ fitness

function useSafetyFlags(): { flags: SafetyFlag[]; loading: boolean } {
  const uid = useSession((s) => s.user?.uid);
  const [state, setState] = useState<{ flags: SafetyFlag[]; loading: boolean }>({ flags: [], loading: true });
  useEffect(() => {
    if (!uid) return;
    return onSnapshot(
      doc(db(), `users/${uid}/settings/yogaSafety`),
      (s) => setState({ flags: ((s.data()?.flags as SafetyFlag[] | undefined) ?? []).filter((f) => SAFETY_FLAGS.includes(f)), loading: false }),
      () => setState({ flags: [], loading: false }),
    );
  }, [uid]);
  return state;
}

const ageOf = (birthDate?: string, birthYear?: number) => {
  const y = birthDate ? Number(birthDate.slice(0, 4)) : birthYear;
  return y ? new Date().getFullYear() - y : null;
};

function FitnessPlanner() {
  const { t, i18n } = useTranslation();
  const { n, date } = useFormat();
  const today = useToday();
  const navigate = useNavigate();
  const profile = useSession((s) => s.profile);
  const canPlan = useCanUse('planner');
  const safety = useSafetyFlags();
  const saved = useAllRecords<SavedFitnessPlan & { status?: string }>('fitnessPlans', 20);
  const current = latest(saved.rows);
  const [goal, setGoal] = useState<FitnessGoal>('healthy');
  const [weeks, setWeeks] = useState<1 | 4>(1);
  const [trainDays, setTrainDays] = useState<number[]>([1, 2, 3, 4, 5, 6]);
  const [minutes, setMinutes] = useState(30);
  const [flags, setFlags] = useState<SafetyFlag[] | null>(null);
  const [note, setNote] = useState('');
  const [plan, setPlan] = useState<(FitnessPlanResult & { id: string | null; clinicianNote: string }) | null>(null);
  const [week, setWeek] = useState(0);
  const [busy, setBusy] = useState(false);
  const shownFlags = flags ?? safety.flags;

  useEffect(() => {
    if (plan || !current) return;
    setPlan({ id: current.id, days: current.days, removed: current.removed ?? [], notices: current.notices ?? [], clinicianNote: current.clinicianNote ?? '' });
    setGoal(current.goal);
    setWeeks(current.weeks);
    setTrainDays(current.trainDays ?? [1, 2, 3, 4, 5, 6]);
    setMinutes(current.minutes ?? 30);
    setNote(current.clinicianNote ?? '');
  }, [current, plan]);

  const weekdayName = useMemo(() => (d: number) => new Intl.DateTimeFormat(i18n.language, { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, 10, 1 + d))), [i18n.language]);
  if (!profile || saved.loading || safety.loading) return <Skeleton className="h-64" />;
  const age = ageOf(profile.birthDate, profile.birthYear);

  const create = async () => {
    // Health limits are the same answers as the yoga safety check: one place, used by both.
    if (flags) await setDoc(doc(db(), `users/${currentUid()}/settings/yogaSafety`), { flags, updatedAt: serverTimestamp() }).catch(() => undefined);
    const r = buildFitnessPlan({ goal, experience: profile.experience, age, equipment: profile.equipment, days: trainDays, minutes, flags: shownFlags, clinicianNote: note, weeks, start: today });
    setPlan({ id: null, ...r, clinicianNote: note.trim() });
    setWeek(0);
  };
  const editSession = (dayDate: string, idx: number, change: (s: PlanSession) => PlanSession | null) =>
    setPlan((p) =>
      p
        ? {
            ...p,
            days: p.days.map((d) =>
              d.date !== dayDate ? d : { ...d, sessions: d.sessions.flatMap((s, i) => (i !== idx ? [s] : [change(s)].filter((x): x is PlanSession => !!x))) },
            ),
          }
        : p,
    );
  const save = async () => {
    if (!plan) return;
    setBusy(true);
    const data = plain({ days: plan.days, removed: plan.removed, notices: plan.notices, goal, weeks, minutes, trainDays, clinicianNote: plan.clinicianNote });
    try {
      if (plan.id) await updateRecord('fitnessPlans', plan.id, { ...data, date: plan.days[0].date });
      else setPlan({ ...plan, id: await createRecord('fitnessPlans', data, { date: plan.days[0].date }) });
      toast(t('planBuilder.saved'), 'success');
    } finally {
      setBusy(false);
    }
  };
  const addToPlanner = () => {
    if (!plan) return;
    let count = 0;
    const time = profile.workEndMinutes != null ? Math.min(21 * 60, profile.workEndMinutes + 60) : 7 * 60;
    for (const d of plan.days)
      for (const s of d.sessions) {
        if (s.focus === 'afterMeals') continue;
        count++;
        void createRecord(
          'schedule',
          { title: `${t(`planBuilder.kinds.${s.kind}`)} · ${t('planBuilder.minutes', { count: s.minutes })}`.slice(0, 120), kind: 'workout', timeMinutes: time, durationMin: s.minutes, repeat: 'none', seriesId: null, movedFrom: null, ref: s.ref ?? null },
          { date: d.date, status: 'planned' },
        );
      }
    toast(t('planBuilder.addedToPlanner', { count }), 'success');
  };
  const open = (s: PlanSession) => {
    if (s.kind === 'yoga' && s.ref) navigate(`/yoga?session=${encodeURIComponent(s.ref)}`);
    else if (s.ref) navigate(`/workouts?timer=${encodeURIComponent(s.ref)}`);
  };
  const shownDays: FitnessDay[] = plan ? plan.days.slice(week * 7, week * 7 + 7) : [];
  const wm = plan ? weeklyMinutes(plan.days) : [];

  return (
    <>
      <p id="fp-disclaimer" role="note" className="card-enter rounded-input bg-raised p-3 text-small text-muted">
        {t('planBuilder.fitness.disclaimer')}
      </p>
      <Card id="fp-form" className="flex flex-col gap-4">
        <CardHeader
          title={t('planBuilder.fitness.formTitle')}
          subtitle={t('planBuilder.fitness.profileLine', {
            level: t(`experience.${profile.experience}`),
            age: age ?? t('planBuilder.notGiven'),
            equipment: t(`equipment.${profile.equipment}`),
          })}
        />
        <fieldset>
          <legend className="mb-2 text-small font-semibold text-ink">{t('planBuilder.fitness.goal')}</legend>
          <div role="radiogroup" className="grid grid-cols-1 gap-2 sm:grid-cols-2" id="fp-goal">
            {FITNESS_GOALS.map((g) => (
              <Choice key={g} selected={goal === g} onSelect={() => setGoal(g)} title={t(`planBuilder.goals.${g}`)} />
            ))}
          </div>
        </fieldset>
        <Tabs
          ariaLabel={t('planBuilder.fitness.length')}
          value={String(weeks)}
          onChange={(v) => setWeeks(v === '4' ? 4 : 1)}
          items={[
            { id: '1', label: t('planBuilder.fitness.week1') },
            { id: '4', label: t('planBuilder.fitness.week4') },
          ]}
        />
        <fieldset>
          <legend className="mb-2 text-small font-semibold text-ink">{t('planBuilder.fitness.days')}</legend>
          <div className="flex flex-wrap gap-2" id="fp-days">
            {[1, 2, 3, 4, 5, 6, 0].map((d) => (
              <Chip key={d} on={trainDays.includes(d)} onClick={() => setTrainDays((x) => (x.includes(d) ? x.filter((y) => y !== d) : [...x, d]))}>
                {weekdayName(d)}
              </Chip>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-2 text-small font-semibold text-ink">{t('planBuilder.fitness.sessionLength')}</legend>
          <div className="flex flex-wrap gap-2" id="fp-minutes">
            {[20, 30, 45, 60].map((m) => (
              <Chip key={m} on={minutes === m} onClick={() => setMinutes(m)} role="radio">
                {t('planBuilder.minutes', { count: m })}
              </Chip>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-1 text-small font-semibold text-ink">{t('planBuilder.fitness.limits')}</legend>
          <p className="mb-2 text-caption text-muted">{t('planBuilder.fitness.limitsHint')}</p>
          <div className="flex flex-wrap gap-2" id="fp-limits">
            {SAFETY_FLAGS.map((f) => (
              <Chip key={f} on={shownFlags.includes(f)} onClick={() => setFlags(shownFlags.includes(f) ? shownFlags.filter((x) => x !== f) : [...shownFlags, f])}>
                {t(`yoga.flags.${f}`)}
              </Chip>
            ))}
          </div>
        </fieldset>
        <label className="flex flex-col gap-1">
          <span className="text-small font-semibold text-ink">{t('planBuilder.fitness.note')}</span>
          <span className="text-caption text-muted">{t('planBuilder.fitness.noteHint')}</span>
          <textarea
            id="fp-note"
            rows={2}
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="w-full rounded-input border border-line bg-surface px-3 py-2 text-body text-ink"
          />
        </label>
        <Button id="fp-create" disabled={!trainDays.length} icon={<RefreshCw className="h-4 w-4" strokeWidth={1.75} />} onClick={() => void create()}>
          {plan ? t('planBuilder.remake') : t('planBuilder.fitness.create')}
        </Button>
      </Card>

      {!plan ? (
        <EmptyState title={t('planBuilder.fitness.noneTitle')} description={t('planBuilder.fitness.noneBody')} />
      ) : (
        <Card id="fp-plan" className="flex flex-col gap-3">
          <CardHeader title={plan.id ? t('planBuilder.savedPlan') : t('planBuilder.newPlan')} subtitle={t('planBuilder.fitness.nutrition', { kcal: n(Math.round(profile.targets.calories)), protein: n(Math.round(profile.targets.proteinG)) })} />
          {plan.clinicianNote && (
            <div id="fp-clinician" role="note" className="flex gap-2 rounded-input border border-primary bg-primary-subtle p-3">
              <ShieldCheck className="h-5 w-5 shrink-0 text-primary-text" strokeWidth={1.75} />
              <div className="min-w-0">
                <p className="text-small font-semibold text-ink">{t('planBuilder.fitness.notices.clinician')}</p>
                <p className="whitespace-pre-wrap break-words text-small text-ink">{plan.clinicianNote}</p>
              </div>
            </div>
          )}
          {plan.notices
            .filter((x) => x !== 'clinician')
            .map((x) => (
              <p key={x} data-notice={x} role="note" className="rounded-input bg-raised p-3 text-small text-ink">
                {t(`planBuilder.fitness.notices.${x}`)}
              </p>
            ))}
          {plan.removed.length > 0 && (
            <p id="fp-removed" className="text-small text-muted">
              {t('planBuilder.fitness.removed', { list: plan.removed.map((k) => t(`planBuilder.kinds.${k}`)).join(', ') })}
            </p>
          )}
          {plan.days.length > 7 && (
            <div role="tablist" aria-label={t('planBuilder.fitness.length')} className="flex gap-2 overflow-x-auto pb-1">
              {[0, 1, 2, 3].map((w) => (
                <Chip key={w} on={w === week} onClick={() => setWeek(w)} role="tab">
                  {t('planBuilder.fitness.weekN', { n: w + 1 })}
                </Chip>
              ))}
            </div>
          )}
          <p className="text-small text-muted" data-week-minutes={wm[week] ?? 0}>
            {t('planBuilder.fitness.weekMinutes', { min: n(wm[week] ?? 0) })}
          </p>
          <ul className="flex flex-col gap-2" id="fp-days-list">
            {shownDays.map((d) => (
              <li key={d.date} data-day={d.date} data-weekday={weekday(d.date)} className="rounded-input border border-line p-3">
                <p className="mb-1 text-small font-semibold text-ink">{date(d.date, { weekday: 'long', day: 'numeric', month: 'short' })}</p>
                {!d.sessions.length ? (
                  <p className="text-small text-muted">{t('planBuilder.fitness.rest')}</p>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {d.sessions.map((s, i) => (
                      <li key={i} data-session={s.kind} data-intensity={s.intensity} className="flex flex-col gap-1">
                        <div className="min-w-0">
                          <p className="text-body text-ink">
                            {t(`planBuilder.kinds.${s.kind}`)}
                            {s.focus ? ` · ${t(`planBuilder.focus.${s.focus}`)}` : ''}
                          </p>
                          {s.kind === 'yoga' && s.ref && <p className="text-caption text-muted">{t(`yoga.sequences.${s.ref}.name`)}</p>}
                        </div>
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="text-small text-ink tabular-nums">{t('planBuilder.minutes', { count: s.minutes })}</span>
                          <Badge tone={s.intensity === 'easy' ? 'primary' : s.intensity === 'moderate' ? 'accent' : 'danger'}>{t(`planBuilder.intensity.${s.intensity}`)}</Badge>
                          <span className="flex-1" />
                          <IconButton label={t('planBuilder.less')} data-action="less" onClick={() => editSession(d.date, i, (x) => ({ ...x, minutes: Math.max(5, x.minutes - 5) }))}>
                            <Minus className="h-4 w-4" strokeWidth={1.75} />
                          </IconButton>
                          <IconButton label={t('planBuilder.more')} data-action="more" onClick={() => editSession(d.date, i, (x) => ({ ...x, minutes: Math.min(120, x.minutes + 5) }))}>
                            <Plus className="h-4 w-4" strokeWidth={1.75} />
                          </IconButton>
                          <IconButton label={t('planBuilder.remove')} data-action="remove" onClick={() => editSession(d.date, i, () => null)}>
                            <X className="h-4 w-4" strokeWidth={1.75} />
                          </IconButton>
                          {s.ref && d.date === today && (
                            <Button size="sm" variant="secondary" data-action="start" icon={<Play className="h-4 w-4" strokeWidth={1.75} />} onClick={() => open(s)}>
                              {t('planBuilder.start')}
                            </Button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <Button id="fp-save" loading={busy} icon={<Save className="h-4 w-4" strokeWidth={1.75} />} onClick={() => void save()}>
              {t('planBuilder.save')}
            </Button>
            {canPlan && (
              <Button id="fp-planner" variant="secondary" icon={<CalendarPlus className="h-4 w-4" strokeWidth={1.75} />} onClick={addToPlanner}>
                {t('planBuilder.addToPlanner')}
              </Button>
            )}
          </div>
          <p className="text-caption text-muted">{t('planBuilder.fitness.estimateNote')}</p>
        </Card>
      )}
    </>
  );
}
