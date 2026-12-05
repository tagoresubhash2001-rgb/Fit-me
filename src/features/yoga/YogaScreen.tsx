import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { ArrowDown, ArrowUp, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  Choice,
  EmptyState,
  IconButton,
  Input,
  PageHeader,
  ProvenanceTag,
  ResponsiveGrid,
  Sheet,
  Skeleton,
  Stepper,
  SwipeRow,
  Tabs,
  toast,
} from '../../components/ui';
import { db } from '../../lib/firebase';
import { currentUid, useSession } from '../../data/session';
import { useAllRecords } from '../../data/useRecords';
import { createRecord, restore, softDelete, updateRecord } from '../../data/records';
import { useFormat } from '../../lib/hooks';
import { normalize } from '../../domain/nutrition';
import {
  SAFETY_FLAGS,
  YOGA_CATEGORIES,
  YOGA_ITEMS,
  YOGA_SEQUENCES,
  cleanRoutine,
  matchingFlags,
  needsCaution,
  recommendedSequences,
  sequenceLengthSec,
  yogaItem,
  yogaSequence,
  type SafetyFlag,
  type YogaCategory,
  type YogaItem,
  type YogaKind,
  type YogaSequence,
  type YogaStep,
} from '../../domain/yoga';
import type { WorkoutLog } from '../../domain/models';
import { useTimer } from '../workouts/timerStore';
import { YogaPlayer } from './YogaPlayer';

interface Routine {
  id: string;
  name: string;
  restSec: number;
  steps: YogaStep[];
}
type Runnable = { kind: 'sequence' | 'routine'; id: string; name: string; restSec: number; steps: YogaStep[]; level?: YogaSequence['level'] };

/** The user's yoga safety check (owner-only settings/yogaSafety). */
function useSafety() {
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

const minutes = (r: Pick<Runnable, 'steps' | 'restSec'>) => Math.max(1, Math.round(sequenceLengthSec(r) / 60));

export default function YogaScreen() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<'sessions' | 'poses' | 'mine' | 'history'>('sessions');
  const running = useTimer((s) => !!s.active?.meta.yoga);
  const [playerOpen, setPlayerOpen] = useState(running);
  // ?session=<sequence id> (from a fitness plan) opens that session's start sheet with its safety notes.
  const [params] = useSearchParams();
  const [pending, setPending] = useState<Runnable | null>(() => {
    const seq = yogaSequence(params.get('session') ?? '');
    return seq ? { kind: 'sequence', id: seq.id, name: t(`yoga.sequences.${seq.id}.name`), restSec: seq.restSec, steps: seq.steps, level: seq.level } : null;
  });
  const safety = useSafety();
  const start = useTimer((s) => s.start);
  const otherTimer = useTimer((s) => !!s.active && !s.active.meta.yoga);

  const begin = (r: Runnable) => {
    if (otherTimer) {
      toast(t('yoga.timerBusy'), 'error');
      return;
    }
    start(
      { mode: 'sequence', steps: r.steps.map((s) => s.sec), restSec: r.restSec, prepSec: 10 },
      { presetId: `yoga:${r.id}`, name: r.name, category: 'yoga', yoga: { kind: r.kind, id: r.id, steps: r.steps } },
    );
    setPending(null);
    setPlayerOpen(true);
  };

  return (
    <div className="stagger flex flex-col gap-4">
      <PageHeader
        title={t('yoga.title')}
        subtitle={t('yoga.subtitle')}
        actions={
          running ? (
            <Button id="yoga-open-player" onClick={() => setPlayerOpen(true)}>
              {t('workouts.inProgress')}
            </Button>
          ) : undefined
        }
      />
      <Tabs
        ariaLabel={t('yoga.title')}
        value={tab}
        onChange={setTab}
        items={[
          { id: 'sessions', label: t('yoga.tabs.sessions') },
          { id: 'poses', label: t('yoga.tabs.poses') },
          { id: 'mine', label: t('yoga.tabs.mine') },
          { id: 'history', label: t('yoga.tabs.history') },
        ]}
        className="lg:max-w-2xl"
      />
      {tab === 'sessions' && <Sessions flags={safety.flags} loading={safety.loading} onPick={setPending} />}
      {tab === 'poses' && <Poses />}
      {tab === 'mine' && <Routines onPick={setPending} />}
      {tab === 'history' && <History />}
      <p className="text-caption text-muted">{t('yoga.disclaimer')}</p>

      <Sheet open={!!pending} onClose={() => setPending(null)} closeLabel={t('common.close')} title={pending?.name ?? ''}>
        {pending && <StartSheet r={pending} flags={safety.flags} onStart={() => begin(pending)} />}
      </Sheet>
      <Sheet open={playerOpen && running} onClose={() => setPlayerOpen(false)} closeLabel={t('common.close')} title={t('yoga.title')}>
        {playerOpen && running && <YogaPlayer onDone={() => setPlayerOpen(false)} />}
      </Sheet>
    </div>
  );
}

function Sessions({ flags, loading, onPick }: { flags: SafetyFlag[]; loading: boolean; onPick: (r: Runnable) => void }) {
  const { t } = useTranslation();
  const profile = useSession((s) => s.profile);
  const [cat, setCat] = useState<YogaCategory | 'all'>('all');
  const [check, setCheck] = useState(false);
  const recommended = useMemo(() => recommendedSequences({ experience: profile?.experience, flags }), [profile?.experience, flags]);
  const recIds = new Set(recommended.map((s) => s.id));
  const list = YOGA_SEQUENCES.filter((s) => cat === 'all' || s.categories.includes(cat));
  const asRun = (s: YogaSequence): Runnable => ({ kind: 'sequence', id: s.id, name: t(`yoga.sequences.${s.id}.name`), restSec: s.restSec, steps: s.steps, level: s.level });
  const card = (s: YogaSequence, rec: boolean) => (
    <Card key={s.id} onPress={() => onPick(asRun(s))} pressLabel={t(`yoga.sequences.${s.id}.name`)} className="flex flex-col gap-1.5" data-sequence={s.id}>
      <p className="text-body font-semibold text-ink">{t(`yoga.sequences.${s.id}.name`)}</p>
      <p className="text-small text-muted">{t(`yoga.sequences.${s.id}.desc`)}</p>
      <div className="flex flex-wrap gap-1.5">
        <Badge>{t('yoga.minutes', { n: minutes(s) })}</Badge>
        <Badge tone={s.level === 'advanced' ? 'accent' : 'neutral'}>{t(`yoga.levels.${s.level}`)}</Badge>
        {!rec && <Badge tone="accent">{t('yoga.notRecommended')}</Badge>}
      </div>
    </Card>
  );
  return (
    <div className="flex flex-col gap-4">
      <Card className="flex items-center gap-3" id="yoga-safety-card">
        <ShieldCheck className="h-5 w-5 shrink-0 text-primary-text" strokeWidth={1.75} />
        <div className="min-w-0 flex-1">
          <p className="text-body font-medium text-ink">{t('yoga.safetyCheck.title')}</p>
          <p className="text-small text-muted">
            {loading ? '…' : flags.length ? flags.map((f) => t(`yoga.flags.${f}`)).join(', ') : t('yoga.safetyCheck.none')}
          </p>
        </div>
        <Button id="yoga-safety-edit" size="sm" variant="secondary" onClick={() => setCheck(true)}>
          {t('yoga.safetyCheck.edit')}
        </Button>
      </Card>
      <section className="flex flex-col gap-2" id="yoga-recommended">
        <h2 className="text-title text-ink">{t('yoga.recommended')}</h2>
        <ResponsiveGrid>{recommended.slice(0, 6).map((s) => card(s, true))}</ResponsiveGrid>
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="text-title text-ink">{t('yoga.all')}</h2>
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {(['all', ...YOGA_CATEGORIES] as const).map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={cat === c}
              onClick={() => setCat(c)}
              className={`h-9 shrink-0 rounded-full border px-3 text-small ${cat === c ? 'border-primary bg-primary-subtle text-primary-text' : 'border-line text-muted'}`}
            >
              {c === 'all' ? t('yoga.categoryAll') : t(`yoga.categories.${c}`)}
            </button>
          ))}
        </div>
        <ResponsiveGrid>{list.map((s) => card(s, recIds.has(s.id)))}</ResponsiveGrid>
      </section>
      <Sheet open={check} onClose={() => setCheck(false)} closeLabel={t('common.close')} title={t('yoga.safetyCheck.title')}>
        {check && <SafetyCheck flags={flags} onDone={() => setCheck(false)} />}
      </Sheet>
    </div>
  );
}

function SafetyCheck({ flags, onDone }: { flags: SafetyFlag[]; onDone: () => void }) {
  const { t } = useTranslation();
  const [sel, setSel] = useState<SafetyFlag[]>(flags);
  const [busy, setBusy] = useState(false);
  const toggle = (f: SafetyFlag) => setSel((s) => (s.includes(f) ? s.filter((x) => x !== f) : [...s, f]));
  return (
    <div className="flex flex-col gap-3" id="yoga-safety-form">
      <p className="text-small text-muted">{t('yoga.safetyCheck.body')}</p>
      {SAFETY_FLAGS.map((f) => (
        <Choice key={f} multi selected={sel.includes(f)} onSelect={() => toggle(f)} title={t(`yoga.flags.${f}`)} />
      ))}
      <Choice multi selected={sel.length === 0} onSelect={() => setSel([])} title={t('yoga.safetyCheck.none')} />
      <Button
        id="yoga-safety-save"
        loading={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await setDoc(doc(db(), `users/${currentUid()}/settings/yogaSafety`), { flags: sel, updatedAt: serverTimestamp() });
            toast(t('yoga.safetyCheck.saved'), 'success');
            onDone();
          } catch {
            toast(t('errors.writeRejected'), 'error');
          } finally {
            setBusy(false);
          }
        }}
      >
        {t('common.save')}
      </Button>
    </div>
  );
}

function StartSheet({ r, flags, onStart }: { r: Runnable; flags: SafetyFlag[]; onStart: () => void }) {
  const { t } = useTranslation();
  const caution = needsCaution(r);
  const matches = matchingFlags(r, flags);
  const warn = caution || matches.length > 0;
  return (
    <div className="flex flex-col gap-3" id="yoga-start-sheet">
      <p className="text-small text-muted">
        {t('yoga.minutes', { n: minutes(r) })} · {t('yoga.poseCount', { n: r.steps.length })}
      </p>
      <ol className="flex max-h-72 flex-col divide-y divide-line overflow-y-auto">
        {r.steps.map((s, i) => (
          <li key={i} className="flex items-center justify-between gap-2 py-1.5 text-small">
            <span className="min-w-0 truncate text-ink">
              {t(`yoga.items.${s.item}.name`)}
              {s.side ? ` · ${t(`yoga.side.${s.side}`)}` : ''}
            </span>
            <span className="shrink-0 text-muted tabular-nums">{s.sec} s</span>
          </li>
        ))}
      </ol>
      {warn && (
        <div id="yoga-caution" role="alert" className="flex flex-col gap-1 rounded-input border border-line bg-raised px-3 py-2">
          <p className="text-small font-semibold text-danger-text">{t('yoga.cautionTitle')}</p>
          {caution && <p className="text-small text-ink">{t('yoga.cautionBody')}</p>}
          {matches.length > 0 && <p className="text-small text-ink">{t('yoga.flagsBody', { list: matches.map((f) => t(`yoga.flags.${f}`)).join(', ') })}</p>}
        </div>
      )}
      <Button id="yoga-start" onClick={onStart}>
        {warn ? t('yoga.accept') : t('yoga.start')}
      </Button>
    </div>
  );
}

function Poses() {
  const { t } = useTranslation();
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<YogaKind | 'all'>('all');
  const [detail, setDetail] = useState<YogaItem | null>(null);
  const list = useMemo(() => {
    const nq = normalize(q);
    return YOGA_ITEMS.filter(
      (i) => (kind === 'all' || i.kind === kind) && (!nq || normalize(`${t(`yoga.items.${i.id}.name`)} ${i.sanskrit ?? ''}`).includes(nq)),
    );
  }, [q, kind, t]);
  return (
    <Card className="flex flex-col gap-3">
      <input
        type="search"
        aria-label={t('common.search')}
        placeholder={t('common.search')}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        className="h-12 w-full rounded-input border border-line bg-surface px-3 text-body text-ink placeholder:text-muted focus:border-primary focus:outline-none"
        id="yoga-pose-search"
      />
      <div className="flex flex-wrap gap-1.5">
        {(['all', 'asana', 'breathing', 'meditation'] as const).map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={kind === k}
            onClick={() => setKind(k)}
            className={`h-9 rounded-full border px-3 text-small ${kind === k ? 'border-primary bg-primary-subtle text-primary-text' : 'border-line text-muted'}`}
          >
            {k === 'all' ? t('yoga.categoryAll') : t(`yoga.kinds.${k}`)}
          </button>
        ))}
      </div>
      {!list.length ? (
        <EmptyState title={t('workouts.libraryEmpty')} />
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {list.map((i) => (
            <li key={i.id}>
              <button type="button" className="w-full py-2.5 text-start" onClick={() => setDetail(i)}>
                <span className="block text-body text-ink">{t(`yoga.items.${i.id}.name`)}</span>
                <span className="block text-caption text-muted">
                  {[i.sanskrit, t(`yoga.kinds.${i.kind}`), t(`yoga.levels.${i.level}`)].filter(Boolean).join(' · ')}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <Sheet open={!!detail} onClose={() => setDetail(null)} closeLabel={t('common.close')} title={detail ? t(`yoga.items.${detail.id}.name`) : ''}>
        {detail && <PoseDetail item={detail} />}
      </Sheet>
    </Card>
  );
}

function PoseDetail({ item }: { item: YogaItem }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-2" id="yoga-pose-detail">
      <div className="flex flex-wrap gap-1.5">
        {item.sanskrit && <Badge tone="primary">{item.sanskrit}</Badge>}
        <Badge>{t(`yoga.kinds.${item.kind}`)}</Badge>
        <Badge tone={item.level === 'advanced' ? 'accent' : 'neutral'}>{t(`yoga.levels.${item.level}`)}</Badge>
        <Badge>
          {t('yoga.hold', { s: `${item.holdSec} s` })}
          {item.sides ? ` ${t('yoga.perSide')}` : ''}
        </Badge>
      </div>
      {item.caution && (
        <p role="alert" className="text-small font-semibold text-danger-text">
          {t('yoga.cautionBody')}
        </p>
      )}
      <p className="text-small font-medium text-ink">{t('yoga.steps')}</p>
      <p className="text-body text-ink">{t(`yoga.items.${item.id}.steps`)}</p>
      <p className="text-small font-medium text-ink">{t('yoga.breath')}</p>
      <p className="text-small text-ink">{t(`yoga.items.${item.id}.breath`)}</p>
      <p className="text-small font-medium text-ink">{t('yoga.safety')}</p>
      <p className="text-small text-ink">{t(`yoga.items.${item.id}.safety`)}</p>
      {item.avoidIf.length > 0 && (
        <p className="text-small text-muted">
          {t('yoga.avoidIf')}: {item.avoidIf.map((f) => t(`yoga.flags.${f}`)).join(', ')}
        </p>
      )}
    </div>
  );
}

function Routines({ onPick }: { onPick: (r: Runnable) => void }) {
  const { t } = useTranslation();
  const rows = useAllRecords<Routine>('yogaRoutines', 50);
  const [edit, setEdit] = useState<Routine | null>(null);
  if (rows.loading) return <Skeleton className="h-32" />;
  return (
    <Card className="flex flex-col gap-3">
      <Button id="yoga-routine-new" variant="secondary" icon={<Plus className="h-[18px] w-[18px]" strokeWidth={1.75} />} onClick={() => setEdit({ id: '', name: '', restSec: 10, steps: [] })}>
        {t('yoga.builder.create')}
      </Button>
      {!rows.rows.length ? (
        <EmptyState title={t('yoga.builder.none')} />
      ) : (
        <ul className="-mx-2 flex flex-col divide-y divide-line">
          {rows.rows.map((r) => (
            <SwipeRow
              key={r.id}
              className="px-2"
              onEdit={() => setEdit(r)}
              onDelete={() => {
                void softDelete('yogaRoutines', r.id);
                toast(t('yoga.builder.deleted'), 'info', { label: t('common.undo'), onClick: () => void restore('yogaRoutines', r.id) });
              }}
              editLabel={t('common.edit')}
              deleteLabel={t('common.delete')}
              menuLabel={t('common.moreActions')}
            >
              <div className="flex items-center gap-2 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-body font-medium text-ink">{r.name}</p>
                  <p className="text-caption text-muted">
                    {t('yoga.minutes', { n: minutes(r) })} · {t('yoga.poseCount', { n: r.steps.length })}
                  </p>
                </div>
                <Button size="sm" onClick={() => onPick({ kind: 'routine', id: r.id, name: r.name, restSec: r.restSec, steps: r.steps })}>
                  {t('yoga.builder.start')}
                </Button>
              </div>
            </SwipeRow>
          ))}
        </ul>
      )}
      <Sheet
        open={!!edit}
        onClose={() => setEdit(null)}
        closeLabel={t('common.close')}
        title={edit?.id ? t('yoga.builder.editTitle') : t('yoga.builder.title')}
      >
        {edit && <Builder initial={edit} onDone={() => setEdit(null)} />}
      </Sheet>
    </Card>
  );
}

function Builder({ initial, onDone }: { initial: Routine; onDone: () => void }) {
  const { t } = useTranslation();
  const [name, setName] = useState(initial.name);
  const [restSec, setRest] = useState(initial.restSec);
  const [steps, setSteps] = useState<YogaStep[]>(initial.steps);
  const [pick, setPick] = useState(YOGA_ITEMS[0].id);
  const move = (i: number, d: -1 | 1) =>
    setSteps((s) => {
      const j = i + d;
      if (j < 0 || j >= s.length) return s;
      const c = [...s];
      [c[i], c[j]] = [c[j], c[i]];
      return c;
    });
  const valid = name.trim().length > 0 && steps.length > 0;
  return (
    <div className="flex flex-col gap-3" id="yoga-builder">
      <Input id="yoga-routine-name" label={t('yoga.builder.name')} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
      <Stepper id="yoga-routine-rest" label={t('yoga.builder.restSec')} value={restSec} min={0} max={120} step={5} onChange={(v) => setRest(v === '' ? 0 : v)} decreaseLabel={t('common.decrease')} increaseLabel={t('common.increase')} />
      <div className="flex items-end gap-2">
        <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-small font-medium text-ink">
          {t('yoga.builder.add')}
          <select
            id="yoga-routine-pick"
            className="h-12 rounded-input border border-line bg-surface px-3 text-body text-ink"
            value={pick}
            onChange={(e) => setPick(e.target.value)}
          >
            {YOGA_ITEMS.map((i) => (
              <option key={i.id} value={i.id}>
                {t(`yoga.items.${i.id}.name`)}
              </option>
            ))}
          </select>
        </label>
        <Button
          id="yoga-routine-add"
          variant="secondary"
          onClick={() => {
            const it = yogaItem(pick)!;
            setSteps((s) =>
              it.sides
                ? [...s, { item: it.id, sec: it.holdSec, side: 'right' }, { item: it.id, sec: it.holdSec, side: 'left' }]
                : [...s, { item: it.id, sec: it.holdSec }],
            );
          }}
        >
          {t('yoga.builder.addStep')}
        </Button>
      </div>
      {!steps.length ? (
        <p className="text-small text-muted">{t('yoga.builder.empty')}</p>
      ) : (
        <ol className="flex flex-col divide-y divide-line">
          {steps.map((s, i) => (
            <li key={i} className="flex items-center gap-2 py-2">
              <span className="min-w-0 flex-1 truncate text-small text-ink">
                {t(`yoga.items.${s.item}.name`)}
                {s.side ? ` · ${t(`yoga.side.${s.side}`)}` : ''}
              </span>
              <input
                aria-label={t('yoga.builder.seconds')}
                inputMode="numeric"
                className="h-10 w-16 rounded-input border border-line bg-surface px-2 text-small text-ink tabular-nums"
                value={s.sec}
                onChange={(e) => setSteps((c) => c.map((x, j) => (j === i ? { ...x, sec: Number(e.target.value.replace(/\D/g, '')) || 0 } : x)))}
              />
              <IconButton label={t('yoga.builder.moveUp')} onClick={() => move(i, -1)}>
                <ArrowUp className="h-4 w-4" strokeWidth={1.75} />
              </IconButton>
              <IconButton label={t('yoga.builder.moveDown')} onClick={() => move(i, 1)}>
                <ArrowDown className="h-4 w-4" strokeWidth={1.75} />
              </IconButton>
              <IconButton label={t('yoga.builder.remove')} onClick={() => setSteps((c) => c.filter((_, j) => j !== i))}>
                <Trash2 className="h-4 w-4" strokeWidth={1.75} />
              </IconButton>
            </li>
          ))}
        </ol>
      )}
      <Button
        id="yoga-routine-save"
        disabled={!valid}
        onClick={async () => {
          const clean = cleanRoutine({ name, restSec, steps });
          if (initial.id) await updateRecord('yogaRoutines', initial.id, clean);
          else await createRecord('yogaRoutines', clean);
          toast(t('yoga.builder.saved'), 'success');
          onDone();
        }}
      >
        {t('yoga.builder.save')}
      </Button>
    </div>
  );
}

function History() {
  const { t } = useTranslation();
  const { n, date } = useFormat();
  const logs = useAllRecords<WorkoutLog & { category?: string; yoga?: unknown }>('workoutLogs', 200);
  if (logs.loading) return <Skeleton className="h-32" />;
  const rows = logs.rows.filter((w) => w.category === 'yoga' && w.yoga);
  if (!rows.length) return <EmptyState title={t('yoga.historyEmpty')} description={t('yoga.historyHint')} />;
  return (
    <Card>
      <ul className="flex flex-col divide-y divide-line" id="yoga-history">
        {rows.map((w) => (
          <li key={w.id} className="py-2.5">
            <p className="truncate text-body font-medium text-ink">{w.name}</p>
            <p className="text-caption text-muted">
              {date(w.date, { weekday: 'short', day: 'numeric', month: 'short' })} · {n(w.durationMin)} {t('common.min')} · ~{n(w.caloriesEst)}{' '}
              {t('common.kcal')}
            </p>
            <ProvenanceTag kind="estimated" from={t('provenance.caloriesFromMet')} />
          </li>
        ))}
      </ul>
    </Card>
  );
}
