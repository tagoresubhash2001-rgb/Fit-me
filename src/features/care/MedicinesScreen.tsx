import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BellRing, Check, Clock, FileText, Pill, Plus, SkipForward, Trash2 } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  Choice,
  EmptyState,
  IconButton,
  Input,
  PageHeader,
  ResponsiveGrid,
  Sheet,
  Skeleton,
  Switch,
  toast,
} from '../../components/ui';
import { useAllRecords, useRecords } from '../../data/useRecords';
import { createRecord, restore, softDelete, updateRecord, upsertRecord, userTz } from '../../data/records';
import { useFormat, useToday } from '../../lib/hooks';
import { addDays, localMinutes } from '../../domain/dates';
import {
  FOOD_TIMING,
  SNOOZE_MIN,
  adherence,
  cleanMedication,
  daysLeft,
  doseId,
  doseState,
  dosesForDay,
  needsRefill,
  type DoseEvent,
  type DoseOutcome,
  type DoseState,
  type FoodTiming,
  type Frequency,
  type Medication,
} from '../../domain/medication';
import { useAskPermission } from '../permissions/PermissionPrimer';
import { permissionState } from '../../data/permissions';
import { saveOrShare } from '../../lib/saveFile';
import { tableReportPdf } from './carePdf';
import { TimeField } from '../onboarding/BodyFields';

const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const STATE_TONE: Record<DoseState, 'neutral' | 'primary' | 'accent' | 'danger'> = {
  taken: 'primary',
  skipped: 'neutral',
  snoozed: 'accent',
  missed: 'danger',
  due: 'accent',
  upcoming: 'neutral',
};
const WEEKDAYS = [1, 2, 3, 4, 5, 6, 0];

/** Ticks once a minute so due / missed states move on while the screen is open. */
function useNow() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

/**
 * Medicines (phase 6): the user's own prescriptions, today's doses with Taken / Skip / Snooze, missed doses,
 * adherence, refill warnings and a monthly report. FitMe shows the prescribed dosage exactly as typed and never
 * changes, suggests or calculates a dose.
 */
export default function MedicinesScreen() {
  const { t, i18n } = useTranslation();
  const { n, date } = useFormat();
  const today = useToday();
  const now = useNow();
  const nowMin = Math.floor(localMinutes(now, userTz()));
  const meds = useAllRecords<Medication>('medications', 100);
  const monthStart = `${today.slice(0, 8)}01`;
  const from = addDays(today, -29) < monthStart ? addDays(today, -29) : monthStart;
  const events = useRecords<DoseEvent>('medicationDoses', from, today);
  const [editing, setEditing] = useState<Medication | 'new' | null>(null);
  const active = useMemo(() => meds.rows.filter((m) => m.status !== 'deleted' && (!m.endDate || m.endDate >= today)), [meds.rows, today]);
  const slots = dosesForDay(active, today);
  const asNeeded = active.filter((m) => m.frequency === 'asNeeded');
  const week = adherence(meds.rows, events.rows, addDays(today, -6), today, today, nowMin, now);
  const month = adherence(meds.rows, events.rows, monthStart, today, today, nowMin, now);

  const record = async (medId: string, slot: number, outcome: DoseOutcome) => {
    try {
      await upsertRecord(
        'medicationDoses',
        doseId(medId, today, slot),
        { medId, slot, outcome, snoozeUntil: outcome === 'snoozed' ? Date.now() + SNOOZE_MIN * 60_000 : null },
        { date: today, source: 'manual' },
      );
      toast(t(`meds.recorded.${outcome}`), outcome === 'taken' ? 'success' : 'info');
      if (outcome === 'taken') {
        const m = meds.rows.find((x) => x.id === medId);
        if (m && m.stock != null && m.perDose) await updateRecord('medications', m.id, { stock: Math.max(0, m.stock - m.perDose) });
      }
    } catch {
      toast(t('errors.writeRejected'), 'error');
    }
  };

  const undo = async (id: string, m: Medication, st: DoseState) => {
    await softDelete('medicationDoses', id);
    // Put back the stock a "taken" answer used.
    if (st === 'taken' && m.stock != null && m.perDose) await updateRecord('medications', m.id, { stock: m.stock + m.perDose });
  };

  const report = async () => {
    try {
      const rows = active.map((m) => {
        const a = adherence([m], events.rows, monthStart, today, today, nowMin, now);
        return [m.name, m.dosage, n(a.taken), n(a.skipped), n(a.missed), a.pct !== null ? `${n(a.pct)}%` : '—'];
      });
      const blob = await tableReportPdf({
        title: t('meds.reportTitle'),
        lines: [t('meds.reportRange', { from: date(monthStart), to: date(today) }), month.pct !== null ? `${t('meds.adherence')}: ${n(month.pct)}%` : t('meds.noDosesYet')],
        header: [t('meds.name'), t('meds.dosage'), t('meds.state.taken'), t('meds.state.skipped'), t('meds.state.missed'), t('meds.adherence')],
        rows,
        footer: t('meds.disclaimer'),
        rtl: i18n.dir() === 'rtl',
      });
      await saveOrShare(blob, `fitme-medicines-${today.slice(0, 7)}.pdf`);
    } catch {
      toast(t('common.error'), 'error');
    }
  };

  return (
    <div className="stagger flex flex-col gap-4">
      <PageHeader
        title={t('meds.title')}
        subtitle={t('meds.subtitle')}
        actions={
          <Button id="meds-add" icon={<Plus className="h-[18px] w-[18px]" strokeWidth={1.75} />} onClick={() => setEditing('new')}>
            {t('meds.add')}
          </Button>
        }
      />
      <p id="meds-disclaimer" role="note" className="card-enter rounded-input bg-raised p-3 text-small text-muted">
        {t('meds.disclaimer')}
      </p>
      {meds.loading ? (
        <Skeleton className="h-40" />
      ) : !active.length ? (
        <Card>
          <EmptyState icon={<Pill className="h-6 w-6" strokeWidth={1.75} />} title={t('meds.emptyTitle')} description={t('meds.emptyBody')} />
        </Card>
      ) : (
        <ResponsiveGrid>
          <Card id="meds-today">
            <CardHeader title={t('meds.today')} />
            {!slots.length && <p className="text-small text-muted">{t('meds.nothingToday')}</p>}
            <ul className="flex flex-col divide-y divide-line">
              {slots.map((s) => {
                const st = doseState(s, events.rows, today, nowMin, now);
                return (
                  <li key={s.id} data-dose={s.id} data-state={st} className="flex flex-col gap-2 py-3">
                    <div className="flex items-start justify-between gap-2">
                      <span className="min-w-0">
                        <span className="block text-body font-semibold text-ink">
                          {clock(s.slot)} · {s.med.name}
                          {s.med.strength ? ` ${s.med.strength}` : ''}
                        </span>
                        <span className="block text-small text-muted">
                          {s.med.dosage} · {t(`meds.food.${s.med.food}`)}
                        </span>
                      </span>
                      <Badge tone={STATE_TONE[st]}>{t(`meds.state.${st}`)}</Badge>
                    </div>
                    {st !== 'taken' && st !== 'skipped' && (
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" data-action="taken" icon={<Check className="h-4 w-4" strokeWidth={1.75} />} onClick={() => void record(s.med.id, s.slot, 'taken')}>
                          {t('meds.taken')}
                        </Button>
                        <Button size="sm" variant="secondary" data-action="skipped" icon={<SkipForward className="h-4 w-4" strokeWidth={1.75} />} onClick={() => void record(s.med.id, s.slot, 'skipped')}>
                          {t('meds.skip')}
                        </Button>
                        {st !== 'missed' && (
                          <Button size="sm" variant="ghost" data-action="snoozed" icon={<Clock className="h-4 w-4" strokeWidth={1.75} />} onClick={() => void record(s.med.id, s.slot, 'snoozed')}>
                            {t('meds.snooze', { min: SNOOZE_MIN })}
                          </Button>
                        )}
                      </div>
                    )}
                    {(st === 'taken' || st === 'skipped') && (
                      <Button size="sm" variant="ghost" className="self-start" onClick={() => void undo(s.id, s.med, st)}>
                        {t('common.undo')}
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
            {asNeeded.length > 0 && (
              <div className="mt-3 flex flex-col gap-2 border-t border-line pt-3">
                <p className="text-small font-semibold text-ink">{t('meds.asNeeded')}</p>
                {asNeeded.map((m) => (
                  <div key={m.id} className="flex items-center justify-between gap-2">
                    <span className="text-small text-ink">
                      {m.name} · {m.dosage}
                    </span>
                    <Button size="sm" variant="secondary" onClick={() => void record(m.id, nowMin, 'taken')}>
                      {t('meds.logDose')}
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </Card>
          <Card id="meds-adherence">
            <CardHeader title={t('meds.adherence')} />
            <dl className="grid grid-cols-2 gap-2">
              {(
                [
                  ['week', week],
                  ['month', month],
                ] as const
              ).map(([k, a]) => (
                <div key={k} data-adherence={k} className="rounded-input bg-raised p-3">
                  <dt className="text-caption text-muted">{t(`meds.${k}`)}</dt>
                  <dd className="text-title font-bold text-ink tabular-nums">{a.pct !== null ? `${n(a.pct)}%` : '—'}</dd>
                  <dd className="text-caption text-muted">{t('meds.counts', { taken: a.taken, skipped: a.skipped, missed: a.missed })}</dd>
                </div>
              ))}
            </dl>
            <Button id="meds-report" className="mt-3" size="sm" variant="secondary" icon={<FileText className="h-4 w-4" strokeWidth={1.75} />} onClick={() => void report()}>
              {t('meds.report')}
            </Button>
          </Card>
          <Card id="meds-list" className="md:col-span-2">
            <CardHeader title={t('meds.list')} />
            <ul className="flex flex-col divide-y divide-line">
              {active.map((m) => {
                const left = daysLeft(m);
                return (
                  <li key={m.id} data-med={m.id} className="flex items-start justify-between gap-2 py-3">
                    <button type="button" className="min-w-0 flex-1 text-start" onClick={() => setEditing(m)}>
                      <span className="block text-body font-semibold text-ink">
                        {m.name}
                        {m.strength ? ` ${m.strength}` : ''}
                      </span>
                      <span className="block text-small text-muted">
                        {m.dosage} ·{' '}
                        {m.frequency === 'asNeeded' ? t('meds.freq.asNeeded') : m.times.map(clock).join(', ')} · {t(`meds.food.${m.food}`)}
                      </span>
                      {left !== null && (
                        <span className={needsRefill(m) ? 'block text-small font-semibold text-danger-text' : 'block text-caption text-muted'} data-refill={needsRefill(m) ? 'soon' : 'ok'}>
                          {needsRefill(m) ? t('meds.refillSoon', { days: left }) : t('meds.daysLeft', { days: left })}
                        </span>
                      )}
                    </button>
                    {m.reminders && <BellRing className="mt-1 h-4 w-4 shrink-0 text-primary-text" strokeWidth={1.75} aria-label={t('meds.remindersOn')} />}
                    <IconButton
                      label={t('common.delete')}
                      onClick={() => {
                        void softDelete('medications', m.id);
                        toast(t('common.deleted'), 'info', { label: t('common.undo'), onClick: () => void restore('medications', m.id) });
                      }}
                    >
                      <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                    </IconButton>
                  </li>
                );
              })}
            </ul>
          </Card>
        </ResponsiveGrid>
      )}
      <MedicineSheet key={editing === 'new' ? 'new' : (editing?.id ?? 'none')} entry={editing} today={today} onClose={() => setEditing(null)} />
    </div>
  );
}

function MedicineSheet({ entry, today, onClose }: { entry: Medication | 'new' | null; today: string; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const ask = useAskPermission();
  const m = entry && entry !== 'new' ? entry : null;
  const [name, setName] = useState(m?.name ?? '');
  const [strength, setStrength] = useState(m?.strength ?? '');
  const [dosage, setDosage] = useState(m?.dosage ?? '');
  const [frequency, setFrequency] = useState<Frequency>(m?.frequency ?? 'daily');
  const [days, setDays] = useState<number[]>(m?.days ?? [1, 2, 3, 4, 5]);
  const [times, setTimes] = useState<number[]>(m?.times?.length ? m.times : [8 * 60]);
  const [startDate, setStart] = useState(m?.startDate ?? today);
  const [endDate, setEnd] = useState(m?.endDate ?? '');
  const [food, setFood] = useState<FoodTiming>(m?.food ?? 'any');
  const [notes, setNotes] = useState(m?.notes ?? '');
  const [reminders, setReminders] = useState(m?.reminders ?? true);
  const [stock, setStock] = useState(m?.stock != null ? String(m.stock) : '');
  const [perDose, setPerDose] = useState(m?.perDose != null ? String(m.perDose) : '');
  const [busy, setBusy] = useState(false);
  const num = (s: string) => (s.trim() === '' ? null : Number(s.replace(',', '.')));
  const clean = cleanMedication({ name, strength, dosage, frequency, days, times, startDate, endDate: endDate || null, food, notes, reminders, stock: num(stock), perDose: num(perDose), refillAtDays: m?.refillAtDays ?? 5 });

  const save = async () => {
    if (!clean) return;
    setBusy(true);
    try {
      if (m) await updateRecord('medications', m.id, { ...clean, date: clean.startDate });
      else await createRecord('medications', clean, { date: clean.startDate });
      toast(t('common.saved'), 'success');
      // Ask for notifications in context (FitMe's explanation first), only when it has not been answered yet.
      if (clean.reminders)
        void permissionState('notifications')
          .then((p) => (p === 'prompt' ? ask('notifications') : p))
          .catch(() => undefined);
      onClose();
    } catch {
      toast(t('errors.writeRejected'), 'error');
    } finally {
      setBusy(false);
    }
  };
  const weekdayName = (d: number) => new Intl.DateTimeFormat(i18n.language, { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, 10, 1 + d)));

  return (
    <Sheet
      open={!!entry}
      onClose={onClose}
      title={m ? t('meds.edit') : t('meds.add')}
      closeLabel={t('common.close')}
      size="lg"
      footer={
        <Button id="meds-save" className="w-full" loading={busy} disabled={!clean} onClick={() => void save()}>
          {t('common.save')}
        </Button>
      }
    >
      <div className="flex flex-col gap-3" id="meds-form">
        <Input id="meds-name" label={t('meds.name')} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input id="meds-strength" label={t('meds.strength')} hint={t('meds.strengthHint')} value={strength} maxLength={40} onChange={(e) => setStrength(e.target.value)} />
          <Input id="meds-dosage" label={t('meds.dosage')} hint={t('meds.dosageHint')} value={dosage} maxLength={80} onChange={(e) => setDosage(e.target.value)} />
        </div>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-small font-semibold text-ink">{t('meds.frequency')}</legend>
          {(['daily', 'days', 'asNeeded'] as const).map((f) => (
            <Choice key={f} selected={frequency === f} onSelect={() => setFrequency(f)} title={t(`meds.freq.${f}`)} />
          ))}
        </fieldset>
        {frequency === 'days' && (
          <div className="flex flex-wrap gap-2" role="group" aria-label={t('meds.days')}>
            {WEEKDAYS.map((d) => (
              <Button key={d} size="sm" variant={days.includes(d) ? 'primary' : 'secondary'} aria-pressed={days.includes(d)} onClick={() => setDays(days.includes(d) ? days.filter((x) => x !== d) : [...days, d])}>
                {weekdayName(d)}
              </Button>
            ))}
          </div>
        )}
        {frequency !== 'asNeeded' && (
          <div className="flex flex-col gap-2">
            <p className="text-small font-semibold text-ink">{t('meds.times')}</p>
            {times.map((tm, i) => (
              <div key={i} className="flex items-end gap-2">
                <div className="min-w-0 flex-1">
                  <TimeField label={t('meds.timeN', { n: i + 1 })} minutes={tm} onChange={(v) => setTimes(times.map((x, j) => (j === i ? v : x)))} />
                </div>
                {times.length > 1 && (
                  <IconButton label={t('common.delete')} onClick={() => setTimes(times.filter((_, j) => j !== i))}>
                    <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                  </IconButton>
                )}
              </div>
            ))}
            {times.length < 12 && (
              <Button id="meds-add-time" size="sm" variant="ghost" className="self-start" icon={<Plus className="h-4 w-4" strokeWidth={1.75} />} onClick={() => setTimes([...times, Math.min(1439, (times[times.length - 1] ?? 480) + 240)])}>
                {t('meds.addTime')}
              </Button>
            )}
          </div>
        )}
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-small font-semibold text-ink">{t('meds.foodLabel')}</legend>
          <div className="grid grid-cols-2 gap-2">
            {FOOD_TIMING.map((f) => (
              <Choice key={f} selected={food === f} onSelect={() => setFood(f)} title={t(`meds.food.${f}`)} />
            ))}
          </div>
        </fieldset>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input label={t('meds.start')} type="date" value={startDate} onChange={(e) => e.target.value && setStart(e.target.value)} />
          <Input label={t('meds.end')} hint={t('meds.endHint')} type="date" value={endDate} min={startDate} onChange={(e) => setEnd(e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Input label={t('meds.stock')} hint={t('meds.stockHint')} inputMode="decimal" value={stock} onChange={(e) => setStock(e.target.value)} />
          <Input label={t('meds.perDose')} inputMode="decimal" value={perDose} onChange={(e) => setPerDose(e.target.value)} />
        </div>
        <Input label={t('meds.notes')} hint={t('meds.notesHint')} value={notes} maxLength={500} onChange={(e) => setNotes(e.target.value)} />
        <Switch id="meds-reminders" label={t('meds.reminders')} description={t('meds.remindersBody')} checked={reminders} onChange={setReminders} />
      </div>
    </Sheet>
  );
}
