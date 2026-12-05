import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarClock, Check, Plus, SkipForward, Trash2 } from 'lucide-react';
import { Button, Card, IconButton, Input, Select, Sheet, Tabs, cn, toast } from '../../components/ui';
import { createRecord, newId, restore, softDelete, updateRecord } from '../../data/records';
import { useFormat, useToday } from '../../lib/hooks';
import { addDays, formatMinutes } from '../../domain/dates';
import { occurrences } from '../../domain/planner';
import type { ScheduleItem, ScheduleKind, ScheduleRepeat } from '../../domain/models';
import { TimeField } from '../onboarding/BodyFields';

const KINDS: ScheduleKind[] = ['workout', 'meal', 'water', 'sleep', 'task'];
const REPEATS: ScheduleRepeat[] = ['none', 'daily', 'weekdays', 'weekly'];

/** The day's planned items: done, skip, move (to another day), edit and delete (this day or the rest of a series). */
export function DayPlan({ day, items, onEdit }: { day: string; items: ScheduleItem[]; onEdit: (i: ScheduleItem | null) => void }) {
  const { t } = useTranslation();
  const { lang } = useFormat();
  const list = items.filter((i) => i.date === day).sort((a, b) => (a.timeMinutes ?? 1440) - (b.timeMinutes ?? 1440));
  const set = (i: ScheduleItem, status: 'completed' | 'skipped' | 'planned') => {
    const before = i.status;
    void updateRecord('schedule', i.id, { status });
    toast(t(`planner.items.${status === 'planned' ? 'reopened' : status}`), 'success', status === 'planned' ? undefined : { label: t('common.undo'), onClick: () => void updateRecord('schedule', i.id, { status: before }) });
  };
  return (
    <section className="flex flex-col gap-2" id="day-plan" aria-label={t('planner.items.title')}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-body font-semibold text-ink">{t('planner.items.title')}</h3>
        <Button size="sm" id="plan-add" icon={<Plus className="h-4 w-4" strokeWidth={1.75} />} onClick={() => onEdit(null)}>
          {t('planner.items.add')}
        </Button>
      </div>
      {!list.length ? (
        <p className="text-small text-muted">{t('planner.items.empty')}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {list.map((i) => (
            <li key={i.id} className="flex flex-wrap items-center gap-2 py-2" data-status={i.status}>
              <button type="button" onClick={() => onEdit(i)} className="min-w-0 flex-1 text-start">
                <p className={cn('truncate text-body text-ink', i.status !== 'planned' && 'text-muted line-through')}>{i.title}</p>
                <p className="text-caption text-muted">
                  {i.timeMinutes !== null ? formatMinutes(i.timeMinutes, lang) : t('planner.items.anyTime')} · {t(`planner.items.kind.${i.kind}`)}
                  {i.repeat !== 'none' ? ` · ${t(`planner.items.repeat.${i.repeat}`)}` : ''}
                  {i.movedFrom ? ` · ${t('planner.items.moved')}` : ''}
                </p>
              </button>
              {i.status === 'planned' ? (
                <>
                  <IconButton label={t('planner.items.done')} onClick={() => set(i, 'completed')}>
                    <Check className="h-4 w-4" strokeWidth={1.75} />
                  </IconButton>
                  <IconButton label={t('planner.items.skip')} onClick={() => set(i, 'skipped')}>
                    <SkipForward className="h-4 w-4" strokeWidth={1.75} />
                  </IconButton>
                </>
              ) : (
                <Button size="sm" variant="ghost" onClick={() => set(i, 'planned')}>
                  {t('planner.items.reopen')}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Add or edit a planned item. A new repeating item is created for each day up to the end date (60 at most). */
export function PlanItemSheet({ open, day, item, items, onClose }: { open: boolean; day: string; item: ScheduleItem | null; items: ScheduleItem[]; onClose: () => void }) {
  const { t } = useTranslation();
  const today = useToday();
  const [title, setTitle] = useState(item?.title ?? '');
  const [kind, setKind] = useState<ScheduleKind>(item?.kind ?? 'workout');
  const [time, setTime] = useState<number | null>(item?.timeMinutes ?? 18 * 60);
  const [date, setDate] = useState(item?.date ?? day);
  const [repeat, setRepeat] = useState<ScheduleRepeat>(item?.repeat ?? 'none');
  const [until, setUntil] = useState(addDays(day, 27));
  const valid = title.trim().length > 0;

  const save = () => {
    if (!valid) return;
    if (item) {
      void updateRecord('schedule', item.id, { title: title.trim(), kind, timeMinutes: time, ...(date !== item.date ? { date, movedFrom: item.date } : {}) });
      toast(t('common.saved'), 'success');
    } else {
      const seriesId = repeat === 'none' ? null : newId('schedule');
      for (const d of occurrences(date, repeat, until)) void createRecord('schedule', { title: title.trim(), kind, timeMinutes: time, repeat, seriesId, movedFrom: null }, { date: d, status: 'planned' });
      toast(t('planner.items.added'), 'success');
    }
    onClose();
  };
  const remove = (scope: 'one' | 'future') => {
    if (!item) return;
    const targets = scope === 'one' || !item.seriesId ? [item] : items.filter((x) => x.seriesId === item.seriesId && x.date >= item.date);
    targets.forEach((x) => void softDelete('schedule', x.id));
    toast(t('planner.items.deleted', { count: targets.length }), 'success', { label: t('common.undo'), onClick: () => targets.forEach((x) => void restore('schedule', x.id, x.status)) });
    onClose();
  };

  return (
    <Sheet open={open} onClose={onClose} closeLabel={t('common.close')} title={item ? t('planner.items.edit') : t('planner.items.add')}>
      <div className="flex flex-col gap-4" id="plan-sheet">
        <Input id="plan-title" label={t('planner.items.name')} value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder={t('planner.items.namePlaceholder')} />
        <Tabs value={kind} onChange={setKind} items={KINDS.map((k) => ({ id: k, label: t(`planner.items.kind.${k}`) }))} />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input id="plan-date" type="date" label={t('planner.items.day')} value={date} min={item ? undefined : today} onChange={(e) => e.target.value && setDate(e.target.value)} />
          {time === null ? (
            <Button variant="secondary" className="self-end" onClick={() => setTime(18 * 60)}>
              {t('planner.items.setTime')}
            </Button>
          ) : (
            <TimeField label={t('planner.items.time')} minutes={time} onChange={setTime} />
          )}
        </div>
        {!item && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select id="plan-repeat" label={t('planner.items.repeatLabel')} value={repeat} onChange={(e) => setRepeat(e.target.value as ScheduleRepeat)}>
              {REPEATS.map((r) => (
                <option key={r} value={r}>
                  {t(`planner.items.repeat.${r}`)}
                </option>
              ))}
            </Select>
            {repeat !== 'none' && <Input id="plan-until" type="date" label={t('planner.items.until')} value={until} min={date} max={addDays(date, 365)} onChange={(e) => e.target.value && setUntil(e.target.value)} />}
          </div>
        )}
        <Button id="plan-save" disabled={!valid} onClick={save}>
          {t('common.save')}
        </Button>
        {item && (
          <div className="flex flex-wrap gap-2">
            <Button variant="destructive" size="sm" icon={<Trash2 className="h-4 w-4" strokeWidth={1.75} />} onClick={() => remove('one')}>
              {item.seriesId ? t('planner.items.deleteOne') : t('common.delete')}
            </Button>
            {item.seriesId && (
              <Button variant="destructive" size="sm" onClick={() => remove('future')}>
                {t('planner.items.deleteFuture')}
              </Button>
            )}
          </div>
        )}
      </div>
    </Sheet>
  );
}

/** Missed items: suggested new days, moved only when the user approves (each one or all). */
export function MissedReview({ missed, suggest }: { missed: ScheduleItem[]; suggest: (i: ScheduleItem) => string }) {
  const { t } = useTranslation();
  const { date } = useFormat();
  if (!missed.length) return null;
  const move = (list: ScheduleItem[]) => {
    for (const i of list) void updateRecord('schedule', i.id, { date: suggest(i), movedFrom: i.date });
    toast(t('planner.missed.moved', { count: list.length }), 'success', { label: t('common.undo'), onClick: () => list.forEach((i) => void updateRecord('schedule', i.id, { date: i.date, movedFrom: i.movedFrom ?? null })) });
  };
  const skip = (list: ScheduleItem[]) => list.forEach((i) => void updateRecord('schedule', i.id, { status: 'skipped' }));
  return (
    <Card className="flex flex-col gap-3 border-accent" id="planner-missed">
      <div className="flex items-start gap-3">
        <CalendarClock className="mt-0.5 h-5 w-5 shrink-0 text-accent" strokeWidth={1.75} />
        <div>
          <p className="text-body font-semibold text-ink">{t('planner.missed.title', { count: missed.length })}</p>
          <p className="text-small text-muted">{t('planner.missed.body')}</p>
        </div>
      </div>
      <ul className="flex flex-col divide-y divide-line">
        {missed.slice(0, 8).map((i) => (
          <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span className="min-w-0 truncate text-small text-ink">
              {i.title} · {date(i.date, { day: 'numeric', month: 'short' })} → {date(suggest(i), { weekday: 'short', day: 'numeric', month: 'short' })}
            </span>
            <span className="flex gap-1">
              <Button size="sm" variant="secondary" onClick={() => move([i])}>
                {t('planner.missed.moveOne')}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => skip([i])}>
                {t('planner.items.skip')}
              </Button>
            </span>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button id="missed-move-all" size="sm" onClick={() => move(missed)}>
          {t('planner.missed.moveAll')}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => skip(missed)}>
          {t('planner.missed.skipAll')}
        </Button>
      </div>
    </Card>
  );
}
