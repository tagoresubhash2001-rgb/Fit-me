import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { AlertTriangle, Download, FileText, Plus, Target } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  Choice,
  EmptyState,
  Input,
  LineChart,
  PageHeader,
  ProvenanceTag,
  ResponsiveGrid,
  Sheet,
  Skeleton,
  SwipeRow,
  Tabs,
  toast,
} from '../../components/ui';
import { useRecords } from '../../data/useRecords';
import { createRecord, restore, softDelete, updateRecord, userTz } from '../../data/records';
import { saveGlucoseSettings, useGlucoseSettings } from '../../data/care';
import { useSession } from '../../data/session';
import { useFormat, useToday } from '../../lib/hooks';
import { addDays, localMinutes } from '../../domain/dates';
import { provenanceOf } from '../../domain/provenance';
import {
  GLUCOSE_CONTEXTS,
  dailyAverages,
  displayGlucose,
  emergencyNumber,
  glucoseBand,
  glucoseCsv,
  glucoseStats,
  isUrgent,
  toMgdl,
  validMgdl,
  type GlucoseBand,
  type GlucoseContext,
  type GlucoseTargets,
  type GlucoseUnit,
} from '../../domain/glucose';
import { saveOrShare } from '../../lib/saveFile';
import { tableReportPdf } from './carePdf';
import { TimeField } from '../onboarding/BodyFields';

export interface GlucoseLog {
  id: string;
  date: string;
  minutes: number;
  mgdl: number;
  context: GlucoseContext;
  notes?: string;
  source?: string;
  deviceName?: string;
}

const RANGES = ['7', '30', '90'] as const;
const BAND_TONE: Record<GlucoseBand, 'neutral' | 'primary' | 'accent' | 'danger'> = {
  veryLow: 'danger',
  low: 'accent',
  inRange: 'primary',
  high: 'accent',
  veryHigh: 'danger',
  noTarget: 'neutral',
};
const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/**
 * Blood glucose log (phase 6): manual readings in mg/dL or mmol/L with context, readings from Health Connect /
 * Apple Health labelled as device values, personal target ranges from the user's doctor, charts, CSV and PDF
 * export, and urgent-care guidance for very low or very high readings. No diagnosis and no dose advice anywhere.
 */
export default function GlucoseScreen() {
  const { t, i18n } = useTranslation();
  const { n, date } = useFormat();
  const today = useToday();
  const country = useSession((s) => s.profile?.country);
  const settings = useGlucoseSettings();
  const [range, setRange] = useState<(typeof RANGES)[number]>('30');
  const from = addDays(today, -(Number(range) - 1));
  const logs = useRecords<GlucoseLog>('glucoseLogs', from, today);
  const [editing, setEditing] = useState<GlucoseLog | 'new' | null>(null);
  const [targetsOpen, setTargetsOpen] = useState(false);
  const [urgent, setUrgent] = useState<GlucoseBand | null>(null);
  const unit = settings.unit;
  const unitLabel = t(`glucose.unit.${unit}`);
  const fmt = (mgdl: number) => n(displayGlucose(mgdl, unit), unit === 'mmol' ? 1 : 0);

  const rows = useMemo(() => [...logs.rows].sort((a, b) => b.date.localeCompare(a.date) || b.minutes - a.minutes), [logs.rows]);
  const stats = glucoseStats(rows, settings.targets);
  const latest = rows[0];
  const latestBand = latest ? glucoseBand(latest.mgdl, latest.context, settings.targets) : null;
  const daily = dailyAverages(rows);

  const exportCsv = async () => {
    const csv = glucoseCsv(rows, unit, {
      header: [t('common.date'), t('glucose.time'), t('glucose.value'), t('glucose.unitLabel'), t('glucose.context'), t('glucose.source'), t('glucose.notes')],
      context: (c) => t(`glucose.contexts.${c}`),
      source: (s) => t(`provenance.${provenanceOf({ source: s })}`),
    });
    await saveOrShare(new Blob([csv], { type: 'text/csv' }), `fitme-glucose-${today}.csv`).catch(() => toast(t('common.error'), 'error'));
  };
  const exportPdf = async () => {
    try {
      const blob = await tableReportPdf({
        title: t('glucose.title'),
        lines: [
          t('glucose.pdfRange', { from: date(from), to: date(today) }),
          `${t('glucose.average')}: ${stats.average !== null ? `${fmt(stats.average)} ${unitLabel}` : '—'} · ${t('glucose.readings')}: ${n(stats.count)}`,
          stats.inRangePct !== null ? `${t('glucose.inRange')}: ${n(stats.inRangePct)}%` : t('glucose.noTargetsShort'),
        ],
        header: [t('common.date'), t('glucose.time'), `${t('glucose.value')} (${unitLabel})`, t('glucose.context'), t('glucose.source')],
        rows: [...rows].reverse().map((r) => [date(r.date), clock(r.minutes), String(fmt(r.mgdl)), t(`glucose.contexts.${r.context}`), t(`provenance.${provenanceOf(r)}`)]),
        footer: t('glucose.disclaimer'),
        rtl: i18n.dir() === 'rtl',
      });
      await saveOrShare(blob, `fitme-glucose-${today}.pdf`);
    } catch {
      toast(t('common.error'), 'error');
    }
  };

  return (
    <div className="stagger flex flex-col gap-4">
      <PageHeader
        title={t('glucose.title')}
        subtitle={t('glucose.subtitle')}
        actions={
          <Button id="glucose-add" icon={<Plus className="h-[18px] w-[18px]" strokeWidth={1.75} />} onClick={() => setEditing('new')}>
            {t('glucose.add')}
          </Button>
        }
      />
      <p id="glucose-disclaimer" role="note" className="card-enter rounded-input bg-raised p-3 text-small text-muted">
        {t('glucose.disclaimer')}
      </p>
      {latest && latestBand && isUrgent(latestBand) && latest.date >= addDays(today, -1) && <UrgentCard band={latestBand} country={country} />}
      <Tabs ariaLabel={t('glucose.range')} value={range} onChange={(v) => setRange(v as typeof range)} items={RANGES.map((id) => ({ id, label: t(`health.range.${id}`) }))} />
      {logs.loading || settings.loading ? (
        <Skeleton className="h-40" />
      ) : (
        <ResponsiveGrid>
          <Card id="glucose-summary">
            <CardHeader title={t('glucose.summary')} />
            {latest ? (
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <span className="text-display text-ink tabular-nums">{fmt(latest.mgdl)}</span>
                <span className="text-small text-muted">{unitLabel}</span>
                <Badge tone={BAND_TONE[latestBand!]}>{t(`glucose.band.${latestBand}`)}</Badge>
                <span className="w-full text-caption text-muted">
                  {date(latest.date)} · {clock(latest.minutes)} · {t(`glucose.contexts.${latest.context}`)}
                </span>
              </div>
            ) : (
              <EmptyState title={t('glucose.emptyTitle')} description={t('glucose.emptyBody')} />
            )}
            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {(
                [
                  ['average', stats.average !== null ? fmt(stats.average) : '—'],
                  ['lowest', stats.min !== null ? fmt(stats.min) : '—'],
                  ['highest', stats.max !== null ? fmt(stats.max) : '—'],
                  ['inRange', stats.inRangePct !== null ? `${n(stats.inRangePct)}%` : '—'],
                  ['lows', n(stats.lowCount)],
                  ['highs', n(stats.highCount)],
                ] as const
              ).map(([k, v]) => (
                <div key={k} data-stat={k} className="rounded-input bg-raised p-3">
                  <dt className="text-caption text-muted">{t(`glucose.${k}`)}</dt>
                  <dd className="text-body font-bold text-ink tabular-nums">{v}</dd>
                </div>
              ))}
            </dl>
            {stats.inRangePct === null && rows.length > 0 && <p className="mt-2 text-caption text-muted">{t('glucose.noTargets')}</p>}
            {daily.length > 1 && (
              <div className="mt-3">
                <LineChart ariaLabel={t('glucose.trend')} points={daily.map((d) => ({ label: date(d.date), value: displayGlucose(d.avg, unit) }))} />
                <p className="text-caption text-muted">{t('glucose.trend')}</p>
              </div>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <Button id="glucose-csv" size="sm" variant="secondary" disabled={!rows.length} icon={<Download className="h-4 w-4" strokeWidth={1.75} />} onClick={() => void exportCsv()}>
                {t('glucose.csv')}
              </Button>
              <Button id="glucose-pdf" size="sm" variant="secondary" disabled={!rows.length} icon={<FileText className="h-4 w-4" strokeWidth={1.75} />} onClick={() => void exportPdf()}>
                {t('glucose.pdf')}
              </Button>
              <Button id="glucose-targets" size="sm" variant="ghost" icon={<Target className="h-4 w-4" strokeWidth={1.75} />} onClick={() => setTargetsOpen(true)}>
                {t('glucose.targets')}
              </Button>
            </div>
            <p className="mt-2 text-caption text-muted">
              {t('glucose.reminderHint')}{' '}
              <Link to="/settings#reminders" className="font-semibold text-primary-text hover:underline">
                {t('settings.notifications')}
              </Link>
            </p>
          </Card>
          <Card id="glucose-history">
            <CardHeader title={t('glucose.history')} />
            {!rows.length ? (
              <p className="text-small text-muted">{t('glucose.emptyBody')}</p>
            ) : (
              <ul className="list-lazy -mx-2 flex flex-col divide-y divide-line">
                {rows.map((r) => {
                  const b = glucoseBand(r.mgdl, r.context, settings.targets);
                  return (
                    <SwipeRow
                      key={r.id}
                      className="px-2"
                      onEdit={r.source === 'device' ? undefined : () => setEditing(r)}
                      onDelete={() => {
                        void softDelete('glucoseLogs', r.id);
                        toast(t('common.deleted'), 'info', { label: t('common.undo'), onClick: () => void restore('glucoseLogs', r.id) });
                      }}
                      editLabel={t('common.edit')}
                      deleteLabel={t('common.delete')}
                      menuLabel={t('common.moreActions')}
                    >
                      <div className="flex items-center justify-between gap-2 py-2.5" data-glucose-row>
                        <span className="min-w-0">
                          <span className="block text-small text-ink">
                            {date(r.date, { weekday: 'short', day: 'numeric', month: 'short' })} · {clock(r.minutes)} · {t(`glucose.contexts.${r.context}`)}
                          </span>
                          <ProvenanceTag kind={provenanceOf(r)} from={r.deviceName} />
                          {r.notes && <span className="block truncate text-caption text-muted">{r.notes}</span>}
                        </span>
                        <span className="flex flex-col items-end gap-1">
                          <span className="text-body font-semibold text-ink tabular-nums">
                            {fmt(r.mgdl)} <span className="text-caption font-normal text-muted">{unitLabel}</span>
                          </span>
                          {b !== 'noTarget' && <Badge tone={BAND_TONE[b]}>{t(`glucose.band.${b}`)}</Badge>}
                        </span>
                      </div>
                    </SwipeRow>
                  );
                })}
              </ul>
            )}
          </Card>
        </ResponsiveGrid>
      )}
      <ReadingSheet
        key={editing === 'new' ? 'new' : (editing?.id ?? 'none')}
        entry={editing}
        unit={unit}
        today={today}
        onClose={() => setEditing(null)}
        onSaved={(mgdl, context) => {
          const b = glucoseBand(mgdl, context, settings.targets);
          if (isUrgent(b)) setUrgent(b);
        }}
      />
      <TargetsSheet key={String(targetsOpen)} open={targetsOpen} unit={unit} targets={settings.targets} onClose={() => setTargetsOpen(false)} />
      <Sheet open={!!urgent} onClose={() => setUrgent(null)} title={t('glucose.urgentTitle')} closeLabel={t('common.close')}>
        {urgent && <UrgentCard band={urgent} country={country} />}
      </Sheet>
    </div>
  );
}

function UrgentCard({ band, country }: { band: GlucoseBand; country?: string }) {
  const { t } = useTranslation();
  return (
    <div id="glucose-urgent" role="alert" className="card-enter flex gap-3 rounded-input border border-danger bg-danger-subtle p-4">
      <AlertTriangle className="h-6 w-6 shrink-0 text-danger-text" strokeWidth={1.75} aria-hidden />
      <div className="flex flex-col gap-1">
        <p className="text-body font-semibold text-danger-text">{t(band === 'veryLow' ? 'glucose.urgent.lowTitle' : 'glucose.urgent.highTitle')}</p>
        <p className="text-small text-ink">{t(band === 'veryLow' ? 'glucose.urgent.lowBody' : 'glucose.urgent.highBody')}</p>
        <p className="text-small font-semibold text-ink">{t('glucose.urgent.call', { number: emergencyNumber(country) })}</p>
      </div>
    </div>
  );
}

function ReadingSheet({
  entry,
  unit: defaultUnit,
  today,
  onClose,
  onSaved,
}: {
  entry: GlucoseLog | 'new' | null;
  unit: GlucoseUnit;
  today: string;
  onClose: () => void;
  onSaved: (mgdl: number, context: GlucoseContext) => void;
}) {
  const { t } = useTranslation();
  const existing = entry && entry !== 'new' ? entry : null;
  const [unit, setUnit] = useState<GlucoseUnit>(defaultUnit);
  const [value, setValue] = useState(existing ? String(displayGlucose(existing.mgdl, defaultUnit)) : '');
  const [context, setContext] = useState<GlucoseContext>(existing?.context ?? 'random');
  const [day, setDay] = useState(existing?.date ?? today);
  const [mins, setMins] = useState(existing?.minutes ?? Math.floor(localMinutes(Date.now(), userTz())));
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [busy, setBusy] = useState(false);
  const num = Number(value.replace(',', '.'));
  const mgdl = toMgdl(num, unit);
  const valid = value.trim() !== '' && validMgdl(mgdl);
  const save = async () => {
    if (!valid) return;
    setBusy(true);
    try {
      const data = { mgdl: Math.round(mgdl * 10) / 10, context, minutes: mins, notes: notes.trim().slice(0, 300) };
      if (existing) await updateRecord('glucoseLogs', existing.id, { ...data, date: day });
      else await createRecord('glucoseLogs', data, { date: day });
      toast(t('common.saved'), 'success');
      onSaved(data.mgdl, context);
      onClose();
    } catch {
      toast(t('errors.writeRejected'), 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet
      open={!!entry}
      onClose={onClose}
      title={existing ? t('glucose.edit') : t('glucose.add')}
      closeLabel={t('common.close')}
      footer={
        <Button id="glucose-save" className="w-full" loading={busy} disabled={!valid} onClick={() => void save()}>
          {t('common.save')}
        </Button>
      }
    >
      <div className="flex flex-col gap-3">
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1">
          <Input
            id="glucose-value"
            label={t('glucose.value')}
            inputMode="decimal"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            error={value.trim() && !valid ? t('glucose.invalid') : undefined}
          />
          </div>
          <Tabs ariaLabel={t('glucose.unitLabel')} value={unit} onChange={(v) => setUnit(v as GlucoseUnit)} items={(['mgdl', 'mmol'] as const).map((id) => ({ id, label: t(`glucose.unit.${id}`) }))} />
        </div>
        <fieldset className="flex flex-col gap-2" id="glucose-context">
          <legend className="mb-1 text-small font-semibold text-ink">{t('glucose.context')}</legend>
          {GLUCOSE_CONTEXTS.map((c) => (
            <Choice key={c} selected={context === c} onSelect={() => setContext(c)} title={t(`glucose.contexts.${c}`)} />
          ))}
        </fieldset>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input label={t('common.date')} type="date" value={day} max={today} onChange={(e) => e.target.value && setDay(e.target.value)} />
          <TimeField label={t('glucose.time')} minutes={mins} onChange={setMins} />
        </div>
        <Input label={t('glucose.notes')} value={notes} maxLength={300} onChange={(e) => setNotes(e.target.value)} />
      </div>
    </Sheet>
  );
}

function TargetsSheet({ open, unit, targets, onClose }: { open: boolean; unit: GlucoseUnit; targets: GlucoseTargets; onClose: () => void }) {
  const { t } = useTranslation();
  const [u, setU] = useState<GlucoseUnit>(unit);
  const [draft, setDraft] = useState<Record<string, { low: string; high: string }>>(() =>
    Object.fromEntries(GLUCOSE_CONTEXTS.map((c) => [c, { low: targets[c] ? String(displayGlucose(targets[c]!.low, unit)) : '', high: targets[c] ? String(displayGlucose(targets[c]!.high, unit)) : '' }])),
  );
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    const out: GlucoseTargets = {};
    for (const c of GLUCOSE_CONTEXTS) {
      const lo = Number(draft[c].low.replace(',', '.'));
      const hi = Number(draft[c].high.replace(',', '.'));
      if (draft[c].low && draft[c].high && lo > 0 && hi > 0) out[c] = { low: toMgdl(lo, unit), high: toMgdl(hi, unit) };
    }
    try {
      await saveGlucoseSettings({ unit: u, targets: out });
      toast(t('common.saved'), 'success');
      onClose();
    } catch {
      toast(t('errors.writeRejected'), 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('glucose.targets')}
      closeLabel={t('common.close')}
      footer={
        <Button id="glucose-targets-save" className="w-full" loading={busy} onClick={() => void save()}>
          {t('common.save')}
        </Button>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-small text-muted">{t('glucose.targetsIntro')}</p>
        <div>
          <p className="mb-1 text-small font-semibold text-ink">{t('glucose.displayUnit')}</p>
          <Tabs ariaLabel={t('glucose.displayUnit')} value={u} onChange={(v) => setU(v as GlucoseUnit)} items={(['mgdl', 'mmol'] as const).map((id) => ({ id, label: t(`glucose.unit.${id}`) }))} />
        </div>
        {GLUCOSE_CONTEXTS.map((c) => (
          <div key={c} className="grid grid-cols-2 gap-2" data-target={c}>
            <p className="col-span-2 text-small font-semibold text-ink">
              {t(`glucose.contexts.${c}`)} ({t(`glucose.unit.${unit}`)})
            </p>
            <Input label={t('glucose.from')} inputMode="decimal" value={draft[c].low} onChange={(e) => setDraft({ ...draft, [c]: { ...draft[c], low: e.target.value } })} />
            <Input label={t('glucose.to')} inputMode="decimal" value={draft[c].high} onChange={(e) => setDraft({ ...draft, [c]: { ...draft[c], high: e.target.value } })} />
          </div>
        ))}
        <div className="rounded-input bg-raised p-3">
          <p className="text-small font-semibold text-ink">{t('glucose.referenceTitle')}</p>
          <p className="text-small text-muted">{t(unit === 'mmol' ? 'glucose.referenceMmol' : 'glucose.referenceMgdl')}</p>
        </div>
      </div>
    </Sheet>
  );
}
