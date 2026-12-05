import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { collection, getDocs, limit, query } from 'firebase/firestore';
import { Badge, Button, Card, EmptyState, Sheet, Skeleton, toast } from '../../components/ui';
import { db } from '../../lib/firebase';
import { normalize } from '../../domain/nutrition';
import { act, errorCode } from './api';
import { Field, Table, Td, inputCls } from './ui';

const CATS = ['strength', 'bodyweight', 'cardio', 'hiit', 'indian', 'sports', 'walking', 'running', 'cycling', 'yoga', 'stretching'];
const EQUIP = ['none', 'home_basic', 'gym'];
const LEVELS = ['beginner', 'intermediate', 'advanced'];

interface Row {
  id: string;
  name: string;
  aliases?: string[];
  category: string;
  muscles: string[];
  equipment: string;
  level: string;
  trackBy: 'reps' | 'time';
  instructions: string;
  met?: number;
  source?: string;
  status?: string;
}
interface Draft {
  id: string;
  isNew: boolean;
  name: string;
  aliases: string;
  category: string;
  muscles: string;
  equipment: string;
  level: string;
  trackBy: 'reps' | 'time';
  instructions: string;
  met: string;
  status: 'active' | 'hidden';
  reason: string;
}
const list = (v: string) => v.split(',').map((x) => x.trim()).filter(Boolean);
const slug = (v: string) => normalize(v).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
const fromRow = (r: Row): Draft => ({
  id: r.id,
  isNew: false,
  name: r.name,
  aliases: (r.aliases ?? []).join(', '),
  category: r.category,
  muscles: r.muscles.join(', '),
  equipment: r.equipment,
  level: r.level,
  trackBy: r.trackBy,
  instructions: r.instructions,
  met: r.met ? String(r.met) : '',
  status: r.status === 'hidden' ? 'hidden' : 'active',
  reason: '',
});
const blank: Draft = { id: '', isNew: true, name: '', aliases: '', category: 'strength', muscles: '', equipment: 'none', level: 'beginner', trackBy: 'reps', instructions: '', met: '', status: 'active', reason: '' };

/** Content staff edit the exercise library. Saved through the server (role checked, logged); never deleted, only hidden. */
export default function ExercisesEditor() {
  const { t } = useTranslation();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState(false);
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState<Draft | null>(null);
  const load = () =>
    getDocs(query(collection(db(), 'exercises'), limit(1000)))
      .then((s) => setRows(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Row, 'id'>) })).sort((a, b) => a.name.localeCompare(b.name))))
      .catch(() => setError(true));
  useEffect(() => {
    void load();
  }, []);
  const shown = useMemo(() => {
    const nq = normalize(q);
    return (rows ?? []).filter((r) => !nq || normalize([r.name, ...(r.aliases ?? []), r.category].join(' ')).includes(nq));
  }, [rows, q]);
  if (error) return <p className="text-small text-danger-text">{t('admin.loadFailed')}</p>;
  if (!rows) return <Skeleton className="h-40" />;
  return (
    <Card className="flex flex-col gap-3" id="admin-exercises">
      <p className="text-small text-muted">{t('admin.exercises.hint')}</p>
      <div className="flex flex-col gap-2 md:flex-row">
        <input type="search" aria-label={t('common.search')} placeholder={t('admin.exercises.search')} className={inputCls} value={q} onChange={(e) => setQ(e.target.value)} id="admin-exercise-search" />
        <Button variant="secondary" onClick={() => setEdit({ ...blank, name: q })}>
          {t('admin.exercises.add')}
        </Button>
      </div>
      {!shown.length ? (
        <EmptyState title={t('admin.exercises.none')} />
      ) : (
        <Table label={t('admin.exercises.title')} head={[t('admin.exercises.name'), t('admin.exercises.category'), t('admin.exercises.met'), '']}>
          {shown.slice(0, 200).map((r) => (
            <tr key={r.id}>
              <Td>
                <span className="block font-medium">{r.name}</span>
                {!!r.aliases?.length && <span className="block truncate text-caption text-muted">{r.aliases.slice(0, 4).join(', ')}</span>}
              </Td>
              <Td className="text-muted">
                {t(`workoutCategory.${r.category}`, { defaultValue: r.category })}
                {r.source === 'admin' && <Badge className="ms-2">{t('admin.exercises.edited')}</Badge>}
                {r.status === 'hidden' && <Badge className="ms-2">{t('admin.foods.hidden')}</Badge>}
              </Td>
              <Td className="tabular-nums">{r.met ?? '—'}</Td>
              <Td>
                <Button size="sm" variant="secondary" onClick={() => setEdit(fromRow(r))}>
                  {t('admin.edit')}
                </Button>
              </Td>
            </tr>
          ))}
        </Table>
      )}
      {edit && <ExerciseForm draft={edit} onClose={() => setEdit(null)} onSaved={() => void load()} />}
    </Card>
  );
}

function ExerciseForm({ draft, onClose, onSaved }: { draft: Draft; onClose: () => void; onSaved: () => void }) {
  const { t } = useTranslation();
  const [d, setD] = useState(draft);
  const [busy, setBusy] = useState(false);
  const up = (k: keyof Draft) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setD({ ...d, [k]: e.target.value });
  const id = d.isNew ? slug(d.name) : d.id;
  const met = Number(d.met);
  const valid =
    id.length >= 2 && d.name.trim().length >= 2 && list(d.muscles).length > 0 && d.instructions.trim().length >= 20 && met >= 1 && met <= 23 && d.reason.trim().length >= 3;
  return (
    <Sheet mobileFull size="lg" className="admin-touch" open onClose={onClose} closeLabel={t('common.close')} title={d.isNew ? t('admin.exercises.add') : t('admin.exercises.editTitle')}>
      <div className="flex flex-col gap-3" id="admin-exercise-form">
        <Field label={t('admin.exercises.name')} hint={d.isNew ? t('admin.exercises.idHint', { id: id || '—' }) : undefined}>
          <input className={inputCls} value={d.name} maxLength={80} onChange={up('name')} />
        </Field>
        <Field label={t('admin.exercises.aliases')} hint={t('admin.foods.commaHint')}>
          <input className={inputCls} value={d.aliases} onChange={up('aliases')} />
        </Field>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <Field label={t('admin.exercises.category')}>
            <select className={inputCls} value={d.category} onChange={up('category')}>
              {CATS.map((c) => (
                <option key={c} value={c}>
                  {t(`workoutCategory.${c}`)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('admin.exercises.equipment')}>
            <select className={inputCls} value={d.equipment} onChange={up('equipment')}>
              {EQUIP.map((c) => (
                <option key={c} value={c}>
                  {t(`equipment.${c}`, { defaultValue: c })}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('admin.exercises.level')}>
            <select className={inputCls} value={d.level} onChange={up('level')}>
              {LEVELS.map((c) => (
                <option key={c} value={c}>
                  {t(`experience.${c}`, { defaultValue: c })}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <Field label={t('admin.exercises.muscles')} hint={t('admin.foods.commaHint')}>
            <input className={inputCls} value={d.muscles} onChange={up('muscles')} />
          </Field>
          <Field label={t('admin.exercises.trackBy')}>
            <select className={inputCls} value={d.trackBy} onChange={up('trackBy')}>
              <option value="reps">{t('workouts.reps')}</option>
              <option value="time">{t('workouts.seconds')}</option>
            </select>
          </Field>
          <Field label={t('admin.exercises.met')} hint={t('admin.exercises.metHint')}>
            <input className={inputCls} inputMode="decimal" value={d.met} onChange={up('met')} />
          </Field>
        </div>
        <Field label={t('admin.exercises.instructions')}>
          <textarea className={`${inputCls} min-h-28 py-2`} value={d.instructions} maxLength={2000} onChange={up('instructions')} />
        </Field>
        <Field label={t('admin.foods.visibility')}>
          <select className={inputCls} value={d.status} onChange={up('status')}>
            <option value="active">{t('admin.foods.shown')}</option>
            <option value="hidden">{t('admin.foods.hidden')}</option>
          </select>
        </Field>
        <Field label={t('admin.exercises.reason')}>
          <input className={inputCls} value={d.reason} maxLength={500} onChange={up('reason')} />
        </Field>
        <Button
          id="admin-exercise-save"
          loading={busy}
          disabled={!valid}
          onClick={async () => {
            setBusy(true);
            try {
              await act('exercises.save', {
                id,
                name: d.name.trim(),
                aliases: list(d.aliases),
                category: d.category,
                muscles: list(d.muscles),
                equipment: d.equipment,
                level: d.level,
                trackBy: d.trackBy,
                instructions: d.instructions.trim(),
                met,
                status: d.status,
                reason: d.reason.trim(),
              });
              toast(t('admin.exercises.saved'), 'success');
              onSaved();
              onClose();
            } catch (e) {
              toast(errorCode(e), 'error');
            } finally {
              setBusy(false);
            }
          }}
        >
          {t('admin.save')}
        </Button>
      </div>
    </Sheet>
  );
}
