import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge, Button, Card, CardHeader, EmptyState, PageHeader, Skeleton, toast } from '../../components/ui';
import { act, errorCode, fmtDate, useAction } from './api';
import { Field, inputCls } from './ui';

type ClientRow = { uid: string; consent: boolean; name: string | null };
type ClientData = { role: 'nutritionist' | 'coach'; profile: Record<string, unknown>; data: Record<string, Array<Record<string, unknown>>>; days: number };
type Note = { id: string; kind: string; text: string; dueDate: string | null; done: boolean; createdAt: number | null };

/** A short label for a client who has not shared yet: never their name or email. */
const anon = (uid: string) => `#${uid.slice(-4)}`;

/** Columns worth showing per record type (no free text the user did not choose to share). */
const COLS: Record<string, string[]> = {
  foodLogs: ['date', 'slot', 'name', 'nutrients.calories', 'nutrients.proteinG', 'nutrients.carbsG', 'nutrients.fatG'],
  waterLogs: ['date', 'ml'],
  weightLogs: ['date', 'kg'],
  glucoseLogs: ['date', 'mgdl', 'context'],
  mealPlans: ['name', 'days', 'createdAt'],
  workoutLogs: ['date', 'name', 'durationMin', 'caloriesEst'],
  stepLogs: ['date', 'steps'],
  sleepLogs: ['date', 'durationMin', 'quality'],
  fitnessPlans: ['name', 'goal', 'days', 'createdAt'],
  yogaRoutines: ['name', 'createdAt'],
};
/** Reads a value by a dotted path (nutrients.calories). */
const pick = (r: Record<string, unknown>, k: string): unknown => k.split('.').reduce<unknown>((o, p) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[p] : undefined), r);
const cell = (v: unknown) => (v == null ? '' : Array.isArray(v) ? String(v.length) : typeof v === 'object' ? '' : String(v));

function ClientDetail({ uid, onBack }: { uid: string; onBack: () => void }) {
  const { t, i18n } = useTranslation();
  const d = useAction<ClientData>('care.client', { uid, days: 30 }, [uid]);
  const notes = useAction<{ rows: Note[] }>('care.notes', { uid }, [uid]);
  const [kind, setKind] = useState<'consultation' | 'followUp' | 'coaching' | 'session'>('consultation');
  const [text, setText] = useState('');
  const [due, setDue] = useState('');
  const [busy, setBusy] = useState(false);

  const addNote = async () => {
    setBusy(true);
    try {
      await act('care.addNote', { uid, kind, text: text.trim(), dueDate: due || null });
      setText('');
      setDue('');
      toast(t('admin.saved'), 'success');
      notes.reload();
    } catch (e) {
      toast(errorCode(e), 'error');
    } finally {
      setBusy(false);
    }
  };
  const toggle = async (n: Note) => {
    try {
      await act('care.noteDone', { uid, id: n.id, done: !n.done });
      notes.reload();
    } catch (e) {
      toast(errorCode(e), 'error');
    }
  };

  if (d.error) {
    return (
      <Card className="flex flex-col gap-3" id="client-detail">
        <p className="text-small text-danger-text">{d.error === 'no_consent' ? t('admin.care.noConsent') : d.error}</p>
        <Button variant="secondary" onClick={onBack}>{t('admin.care.back')}</Button>
      </Card>
    );
  }
  if (!d.data) return <Skeleton className="h-40" />;
  const { profile, data } = d.data;
  return (
    <div className="flex flex-col gap-4" id="client-detail">
      <Card className="flex flex-col gap-2">
        <CardHeader title={String(profile.name ?? anon(uid))} subtitle={t('admin.care.logged', { days: d.data.days })} />
        <dl className="grid grid-cols-2 gap-2 text-small sm:grid-cols-4">
          {(['age', 'sex', 'heightCm', 'weightKg', 'targetWeightKg', 'goal', 'activity', 'dietType', 'allergies', 'country'] as const).map((k) =>
            profile[k] == null ? null : (
              <div key={k}>
                <dt className="text-muted">{t(`admin.care.fields.${k}`)}</dt>
                <dd className="truncate text-ink">{cell(profile[k])}</dd>
              </div>
            ),
          )}
        </dl>
        <Button variant="secondary" size="sm" className="self-start" onClick={onBack}>{t('admin.care.back')}</Button>
      </Card>
      {Object.entries(data).map(([c, rows]) => (
        <Card key={c} className="flex flex-col gap-2" id={`client-${c}`}>
          <CardHeader title={t(`settings.care.scope.${c}`)} subtitle={t('admin.care.records', { count: rows.length })} />
          {rows.length === 0 ? (
            <p className="text-small text-muted">{t('admin.empty')}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-small">
                <thead>
                  <tr>{(COLS[c] ?? ['date']).map((k) => <th key={k} className="px-2 py-1 text-start font-semibold text-muted">{t(`admin.care.cols.${k.replace('nutrients.', '')}`)}</th>)}</tr>
                </thead>
                <tbody>
                  {rows.slice(0, 100).map((r) => (
                    <tr key={String(r.id)} className="border-t border-line">
                      {(COLS[c] ?? ['date']).map((k) => <td key={k} className="px-2 py-1 tabular-nums text-ink">{k === 'createdAt' ? fmtDate(pick(r, k) as number, i18n.language) : cell(pick(r, k))}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ))}
      <Card className="flex flex-col gap-3" id="client-notes">
        <CardHeader title={t('admin.care.notes')} subtitle={t('admin.care.notesHint')} />
        <div className="grid gap-2 sm:grid-cols-2">
          <Field label={t('admin.care.kind')}>
            <select id="note-kind" className={inputCls} value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
              {(['consultation', 'followUp', 'coaching', 'session'] as const).map((k) => <option key={k} value={k}>{t(`admin.care.kinds.${k}`)}</option>)}
            </select>
          </Field>
          <Field label={t('admin.care.due')}>
            <input id="note-due" type="date" className={inputCls} value={due} onChange={(e) => setDue(e.target.value)} />
          </Field>
        </div>
        <textarea id="note-text" rows={3} className="w-full rounded-input border border-line bg-surface px-3 py-2 text-body text-ink" value={text} onChange={(e) => setText(e.target.value)} aria-label={t('admin.care.noteText')} />
        <Button id="note-add" className="self-start" loading={busy} disabled={!text.trim() || busy} onClick={() => void addNote()}>{t('admin.care.addNote')}</Button>
        {!notes.data ? (
          notes.error ? <p className="text-small text-danger-text">{notes.error}</p> : <Skeleton className="h-16" />
        ) : notes.data.rows.length === 0 ? (
          <p className="text-small text-muted">{t('admin.care.noNotes')}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {notes.data.rows.map((n) => (
              <li key={n.id} className="flex flex-col gap-1 rounded-input border border-line p-3">
                <div className="flex flex-wrap items-center gap-2 text-caption text-muted">
                  <Badge>{t(`admin.care.kinds.${n.kind}`)}</Badge>
                  <span>{fmtDate(n.createdAt, i18n.language)}</span>
                  {n.dueDate && <span>{t('admin.care.dueOn', { date: n.dueDate })}</span>}
                  {n.done && <Badge tone="primary">{t('admin.care.done')}</Badge>}
                </div>
                <p className="whitespace-pre-wrap text-small text-ink">{n.text}</p>
                {n.dueDate && (
                  <Button size="sm" variant="secondary" className="self-start" onClick={() => void toggle(n)}>
                    {n.done ? t('admin.care.reopen') : t('admin.care.markDone')}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

/** Nutritionists and fitness coaches: their assigned clients (only those who said yes can be opened). */
export default function ClientsPage() {
  const { t } = useTranslation();
  const r = useAction<{ role: string; rows: ClientRow[] }>('care.clients', {});
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={t('admin.nav.clients')} subtitle={t('admin.care.subtitle')} />
      {open ? (
        <ClientDetail uid={open} onBack={() => setOpen(null)} />
      ) : !r.data ? (
        r.error ? <p className="text-small text-danger-text">{r.error}</p> : <Skeleton className="h-24" />
      ) : r.data.rows.length === 0 ? (
        <EmptyState title={t('admin.care.noClients')} />
      ) : (
        <Card id="clients-list" className="flex flex-col gap-2">
          <ul className="flex flex-col divide-y divide-line">
            {r.data.rows.map((c) => (
              <li key={c.uid} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="min-w-0 truncate text-body text-ink">{c.name ?? anon(c.uid)}</span>
                {c.consent ? (
                  <Button size="sm" onClick={() => setOpen(c.uid)}>{t('admin.care.open')}</Button>
                ) : (
                  <Badge>{t('admin.care.waiting')}</Badge>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
