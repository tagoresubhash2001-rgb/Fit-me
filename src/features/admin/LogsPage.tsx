import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { collection, getDocs, limit, orderBy, query, startAfter, where, type QueryDocumentSnapshot } from 'firebase/firestore';
import { Button, Card, EmptyState, PageHeader, Skeleton } from '../../components/ui';
import { db } from '../../lib/firebase';
import { downloadCsv, fmtDate, useAction } from './api';
import { Field, FilterBar, Table, Td, inputCls } from './ui';

interface Log {
  id: string;
  action: string;
  actorEmail: string | null;
  actorRole: string;
  targetType: string;
  targetId: string;
  before: unknown;
  after: unknown;
  note: string | null;
  at: { toMillis(): number } | null;
}
const PAGE = 50;

/** Who opened which client's health data (care team views, written by the server on every view). */
function CareAccessLog() {
  const { t, i18n } = useTranslation();
  const r = useAction<{ rows: Array<{ id: string; staffUid: string; role: string; clientUid: string; scopes: string[]; at: number | null }> }>('care.accessLog', { limit: 100 });
  return (
    <Card id="care-access-log" className="flex flex-col gap-3">
      <div>
        <p className="text-body font-semibold text-ink">{t('admin.care.accessLog')}</p>
        <p className="text-small text-muted">{t('admin.care.accessLogHint')}</p>
      </div>
      {!r.data ? (
        r.error ? <p className="text-small text-danger-text">{r.error}</p> : <Skeleton className="h-16" />
      ) : r.data.rows.length === 0 ? (
        <EmptyState title={t('admin.care.noAccess')} />
      ) : (
        <Table label={t('admin.care.accessLog')} head={[t('admin.logs.when'), t('admin.logs.who'), t('admin.care.client'), t('admin.care.what')]}>
          {r.data.rows.map((x) => (
            <tr key={x.id}>
              <Td>{fmtDate(x.at, i18n.language)}</Td>
              <Td>{`${t(`admin.roles.${x.role}`)} ${x.staffUid.slice(-6)}`}</Td>
              <Td>{x.clientUid.slice(-6)}</Td>
              <Td>{x.scopes.map((s) => t(`settings.care.scope.${s}`)).join(', ')}</Td>
            </tr>
          ))}
        </Table>
      )}
    </Card>
  );
}

/** Immutable activity log (read-only for staff; written only by Cloud Functions). */
export default function LogsPage() {
  const { t, i18n } = useTranslation();
  const [rows, setRows] = useState<Log[] | null>(null);
  const [cursor, setCursor] = useState<QueryDocumentSnapshot | null>(null);
  const [more, setMore] = useState(false);
  const [filter, setFilter] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [text, setText] = useState('');
  const shown = useMemo(() => {
    const n = text.trim().toLowerCase();
    return n
      ? rows?.filter((r) =>
          [r.action, r.actorEmail, r.targetId, r.note].some((v) =>
            String(v ?? '')
              .toLowerCase()
              .includes(n),
          ),
        )
      : rows;
  }, [rows, text]);
  const load = useCallback(
    async (after: QueryDocumentSnapshot | null) => {
      const base = collection(db(), 'adminLogs');
      const q = filter.trim()
        ? query(base, where('targetType', '==', filter.trim()), orderBy('at', 'desc'), ...(after ? [startAfter(after)] : []), limit(PAGE))
        : query(base, orderBy('at', 'desc'), ...(after ? [startAfter(after)] : []), limit(PAGE));
      const snap = await getDocs(q);
      const page = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Log, 'id'>) }));
      setRows((r) => (after ? [...(r ?? []), ...page] : page));
      setCursor(snap.docs[snap.docs.length - 1] ?? null);
      setMore(snap.size === PAGE);
    },
    [filter],
  );
  useEffect(() => {
    setRows(null);
    void load(null).catch(() => setRows([]));
  }, [load]);
  return (
    <div className="flex flex-col gap-4" id="admin-logs">
      <PageHeader title={t('admin.nav.logs')} />
      <Card>
        <div className="mb-3">
          <FilterBar>
            <Field label={t('admin.logs.filter')}>
              <select value={filter} onChange={(e) => setFilter(e.target.value)} className={inputCls}>
                <option value="">{t('admin.logs.all')}</option>
                {[
                  'user',
                  'testimonial',
                  'appConfig',
                  'food',
                  'foodSuggestion',
                  'coupon',
                  'page',
                  'announcement',
                  'notification',
                  'notifyTemplate',
                  'secret',
                  'contactMessage',
                ].map((x) => (
                  <option key={x} value={x}>
                    {t(`admin.logs.types.${x}`)}
                  </option>
                ))}
              </select>
            </Field>
          </FilterBar>
        </div>
        <div className="mb-3 flex flex-wrap gap-2">
          <input
            id="logs-search"
            className={`${inputCls} min-w-0 flex-1`}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t('admin.logs.search')}
          />
          <Button
            variant="secondary"
            disabled={!shown?.length}
            onClick={() =>
              downloadCsv(
                'fitme-admin-log',
                (shown ?? []).map((r) => ({
                  when: r.at?.toMillis?.() ? new Date(r.at.toMillis()).toISOString() : '',
                  who: r.actorEmail,
                  role: r.actorRole,
                  action: r.action,
                  targetType: r.targetType,
                  targetId: r.targetId,
                  note: r.note ?? '',
                  before: r.before,
                  after: r.after,
                })),
              )
            }
          >
            {t('admin.exportCsv')}
          </Button>
        </div>
        {!rows ? (
          <Skeleton className="h-40" />
        ) : !shown?.length ? (
          <EmptyState title={t('admin.logs.empty')} />
        ) : (
          <Table
            label={t('admin.nav.logs')}
            head={[t('admin.logs.when'), t('admin.logs.who'), t('admin.logs.action'), t('admin.logs.target'), '']}
          >
            {shown.map((r) => (
              <React.Fragment key={r.id}>
                <tr>
                  <Td className="whitespace-nowrap text-muted">{fmtDate(r.at?.toMillis?.() ?? null, i18n.language)}</Td>
                  <Td>
                    {r.actorEmail ?? '—'} <span className="text-caption text-muted">({r.actorRole})</span>
                  </Td>
                  <Td>{r.action}</Td>
                  <Td className="max-w-[14rem] truncate">
                    {r.targetType} · {r.targetId}
                  </Td>
                  <Td>
                    <Button size="sm" variant="ghost" aria-expanded={open === r.id} onClick={() => setOpen(open === r.id ? null : r.id)}>
                      {t('admin.logs.details')}
                    </Button>
                  </Td>
                </tr>
                {open === r.id && (
                  <tr>
                    <td colSpan={5} className="bg-raised px-2 py-2">
                      {r.note && <p className="mb-2 text-small text-ink">{r.note}</p>}
                      <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                        {(['before', 'after'] as const).map((k) => (
                          <div key={k}>
                            <p className="text-caption font-semibold text-muted">{t(`admin.logs.${k}`)}</p>
                            <pre className="max-h-64 overflow-auto rounded-input bg-surface p-2 text-caption whitespace-pre-wrap text-ink">
                              {JSON.stringify(r[k], null, 2)}
                            </pre>
                          </div>
                        ))}
                      </div>
                    </td>
                  </tr>
                )}
              </React.Fragment>
            ))}
          </Table>
        )}
        {more && (
          <Button className="mt-3" variant="secondary" onClick={() => void load(cursor)}>
            {t('admin.loadMore')}
          </Button>
        )}
      </Card>
      <CareAccessLog />
    </div>
  );
}
