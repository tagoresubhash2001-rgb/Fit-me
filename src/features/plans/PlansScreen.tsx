import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { httpsCallable } from 'firebase/functions';
import { doc, getDocFromServer } from 'firebase/firestore';
import { Check, ExternalLink, FileText, Minus, RefreshCw } from 'lucide-react';
import { Badge, Button, Card, CardHeader, EmptyState, PageHeader, Skeleton, cn, toast } from '../../components/ui';
import { db, functions } from '../../lib/firebase';
import { isNative } from '../../lib/platform';
import { useFreeLaunch, useSession } from '../../data/session';
import { openOnWebsite } from '../../data/webLink';
import { hasAccess } from '../../domain/billing';
import { PLAN_FEATURES, formatPrice } from '../../domain/pricing';
import type { Plan } from '../../domain/plans';
import { AccessStageCard } from './PlanPrompts';

const PLANS: Plan[] = ['free', 'premium', 'pro'];

type Payment = { id: string; plan: string | null; period: string | null; amount: number; currency: string; status: string; sandbox: boolean; orderId: string | null; at: number | null };
type Receipt = {
  receipt: { id: string; orderId: string | null; plan: string | null; period: string | null; amount: number; currency: string; status: string; sandbox: boolean; at: number | null; email: string | null };
  seller: { name: string; address: string | null; email: string | null; gstin: string | null };
  tax: { name: string; percent: number; inclusive: boolean; net: number; tax: number };
};

/**
 * Plans (owner decision, 29 Nov 2026): the app never shows prices and never sells. It shows the current plan, what
 * each plan includes, and "Upgrade", which opens the website pricing page already signed in. After a verified
 * payment the plan unlocks here by itself (entitlements/{uid} is live). In a browser (/app/plans) this screen is
 * also the account page: payment history, receipts and cancelling.
 */
export default function PlansScreen() {
  const { t, i18n } = useTranslation();
  const [params] = useSearchParams();
  const plan = useSession((s) => s.plan);
  // What the user has paid for (free stages and Free Launch give access, but nothing was bought).
  const paid = useSession((s) => s.subscriptionPlan);
  const ent = useSession((s) => s.entitlement);
  const uid = useSession((s) => s.user?.uid);
  const freeLaunch = useFreeLaunch();
  const [refreshing, setRefreshing] = useState(false);
  const [opening, setOpening] = useState(false);
  const web = !isNative();
  const now = Date.now();
  const active = ent && hasAccess(ent, now) ? ent : null;
  const date = (ms: number) => new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(ms));
  const highlight = params.get('highlight');

  const refresh = async () => {
    if (!uid) return;
    setRefreshing(true);
    try {
      await httpsCallable(functions(), 'getAccess')({}).catch(() => undefined);
      await getDocFromServer(doc(db(), `entitlements/${uid}`));
      toast(t('plans.refreshed'), 'success');
    } catch {
      toast(t('common.offline'), 'error');
    } finally {
      setRefreshing(false);
    }
  };
  const upgrade = async (p: 'premium' | 'pro') => {
    setOpening(true);
    try {
      await openOnWebsite(`/pricing?plan=${p}`);
    } finally {
      setOpening(false);
    }
  };

  return (
    <div className="stagger mx-auto flex w-full max-w-5xl flex-col gap-5" id="plans">
      <PageHeader title={t('plans.title')} subtitle={t('plans.subtitleNoPrice')} />

      <Card className="flex flex-col gap-3" id="plan">
        <CardHeader title={t('plans.yourPlan')} />
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-display text-ink" id="current-plan">
            {t(`plans.${plan}`)}
          </p>
          {freeLaunch && <Badge tone="primary">{t('plans.freeLaunch')}</Badge>}
        </div>
        {active && active.expiresAt && (
          <p className="text-small text-muted">
            {active.status === 'cancelled' ? t('plans.endsOn', { date: date(active.expiresAt) }) : active.status === 'trialing' ? t('plans.trialUntil', { date: date(active.expiresAt) }) : t('plans.activeUntil', { date: date(active.expiresAt) })}
          </p>
        )}
        {freeLaunch && <p className="text-small text-muted">{t('plans.freeLaunchBody')}</p>}
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" id="refresh-plan" loading={refreshing} icon={<RefreshCw className="h-4 w-4" strokeWidth={1.75} />} onClick={() => void refresh()}>
            {t('plans.refresh')}
          </Button>
          {!web && (
            <Button variant="ghost" size="sm" icon={<ExternalLink className="h-4 w-4" strokeWidth={1.75} />} onClick={() => void openOnWebsite('/app/plans')}>
              {t('plans.manageOnWebsite')}
            </Button>
          )}
        </div>
      </Card>

      {!freeLaunch && <AccessStageCard compact />}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {PLANS.map((p) => {
          const current = plan === p;
          return (
            <Card key={p} className={cn('flex flex-col gap-3', (highlight === p || (!highlight && p === 'pro')) && 'ring-2 ring-primary')} data-plan={p}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-title text-ink">{t(`plans.${p}`)}</h2>
                {current && <Badge tone="primary">{t('plans.current')}</Badge>}
              </div>
              <p className="text-small text-muted">{t(`plans.tagline.${p}`)}</p>
              <ul className="flex flex-1 flex-col gap-1.5">
                {PLAN_FEATURES.filter((f) => f.plans.includes(p)).map((f) => (
                  <li key={f.id} className="flex items-start gap-2 text-small text-ink">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary-text" strokeWidth={2} aria-hidden />
                    {t(`plans.features.${f.id}`)}
                  </li>
                ))}
              </ul>
              {p !== 'free' && !freeLaunch && paid !== p && paid !== 'pro' && (
                <Button id={`upgrade-${p}`} loading={opening} variant={p === 'pro' ? 'primary' : 'secondary'} onClick={() => void upgrade(p)} icon={<ExternalLink className="h-[18px] w-[18px]" strokeWidth={1.75} />}>
                  {p === 'pro' ? t('plans.upgradePro') : t('plans.getPremium')}
                </Button>
              )}
            </Card>
          );
        })}
      </div>
      <p className="text-center text-small text-muted">{t('plans.websiteOnly')}</p>

      <Card static padding="sm" className="overflow-x-auto">
        <table className="w-full border-collapse text-start" id="plans-compare">
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className="py-2.5 pe-4 text-start text-small font-medium text-muted">
                {t('plans.feature')}
              </th>
              {PLANS.map((p) => (
                <th key={p} scope="col" className={cn('w-[18%] py-2.5 text-center text-body font-semibold', plan === p ? 'text-primary-text' : 'text-ink')}>
                  {t(`plans.${p}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {PLAN_FEATURES.map((f) => (
              <tr key={f.id} className="border-b border-line last:border-0">
                <th scope="row" className="py-2.5 pe-4 text-start text-body font-normal text-ink">
                  {t(`plans.features.${f.id}`)}
                </th>
                {PLANS.map((p) => (
                  <td key={p} className="py-2.5 text-center">
                    {f.plans.includes(p) ? <Check className="mx-auto h-5 w-5 text-primary-text" strokeWidth={2} aria-label={t('plans.included')} /> : <Minus className="mx-auto h-5 w-5 text-muted" strokeWidth={2} aria-label={t('plans.notIncluded')} />}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      {web && <AccountPanel cancellable={!!active && (active.source === 'cashfree' || active.source === 'test')} cancelled={active?.status === 'cancelled'} />}
    </div>
  );
}

/** Browser only (the website account page): payment history, receipts and cancelling. */
function AccountPanel({ cancellable, cancelled }: { cancellable: boolean; cancelled: boolean }) {
  const { t, i18n } = useTranslation();
  const [rows, setRows] = useState<Payment[] | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    httpsCallable(functions(), 'memberAction')({ action: 'billing.history' })
      .then((r) => setRows((r.data as { rows: Payment[] }).rows))
      .catch(() => setRows([]));
  }, []);
  const money = (v: number, c: string) => formatPrice(v, c, i18n.language === 'en' && c === 'INR' ? 'en-IN' : i18n.language);
  const dt = (ms: number | null) => (ms ? new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(ms)) : '');
  const manage = async (action: 'cancel' | 'resume') => {
    setBusy(true);
    try {
      await httpsCallable(functions(), 'manageSubscription')({ action });
      toast(t(action === 'cancel' ? 'plans.cancelled' : 'plans.resumed'), 'success');
    } catch {
      toast(t('common.error'), 'error');
    } finally {
      setBusy(false);
    }
  };
  const receipt = async (id: string) => {
    const w = window.open('', '_blank', 'noopener=no');
    try {
      const r = (await httpsCallable(functions(), 'memberAction')({ action: 'billing.receipt', data: { id } })).data as Receipt;
      if (w) w.document.write(receiptHtml(r, t as unknown as (k: string, o?: Record<string, unknown>) => string, money, dt));
      w?.document.close();
      w?.print();
    } catch {
      w?.close();
      toast(t('common.error'), 'error');
    }
  };
  return (
    <Card className="flex flex-col gap-3" id="account">
      <CardHeader title={t('plans.account.title')} icon={<FileText className="h-5 w-5" strokeWidth={1.75} />} />
      {rows === null ? (
        <Skeleton className="h-16" />
      ) : rows.length === 0 ? (
        <EmptyState title={t('plans.account.empty')} />
      ) : (
        <ul className="flex flex-col divide-y divide-line" id="payment-history">
          {rows.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <div>
                <p className="text-body text-ink">
                  {p.plan ? t(`plans.${p.plan}`) : t('plans.account.payment')} {p.period ? `· ${t(`plans.period.${p.period}`)}` : ''}
                </p>
                <p className="text-small text-muted">
                  {dt(p.at)} · {t(`plans.account.status.${p.status}`, { defaultValue: p.status })}
                  {p.sandbox ? ` · ${t('plans.account.test')}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-body font-semibold text-ink tabular-nums">{money(p.amount, p.currency)}</span>
                <Button size="sm" variant="ghost" onClick={() => void receipt(p.id)}>
                  {t('plans.account.receipt')}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {cancellable && (
        <Button variant={cancelled ? 'secondary' : 'destructive'} size="sm" className="self-start" id={cancelled ? 'resume-plan' : 'cancel-plan'} loading={busy} onClick={() => void manage(cancelled ? 'resume' : 'cancel')}>
          {cancelled ? t('plans.account.resume') : t('plans.account.cancel')}
        </Button>
      )}
      <p className="text-small text-muted">
        {t('plans.account.cancelNote')}{' '}
        <a href="/refund" className="font-semibold text-primary-text underline">
          {t('plans.account.refunds')}
        </a>
      </p>
    </Card>
  );
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

function receiptHtml(r: Receipt, t: (k: string, o?: Record<string, unknown>) => string, money: (v: number, c: string) => string, dt: (ms: number | null) => string): string {
  const x = r.receipt;
  const row = (k: string, v: string) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`;
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(t('plans.account.receiptTitle'))}</title><style>body{font-family:Inter,system-ui,sans-serif;color:#0F1720;max-width:640px;margin:32px auto;padding:0 16px}h1{font-size:22px}table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:8px;border-bottom:1px solid #E6E3D8;font-size:14px}th{color:#5B616B;font-weight:500;width:40%}</style></head><body>
<h1>${esc(t('plans.account.receiptTitle'))}</h1>
<p>${esc(r.seller.name)}${r.seller.address ? `<br>${esc(r.seller.address).replace(/\n/g, '<br>')}` : ''}${r.seller.gstin ? `<br>GSTIN ${esc(r.seller.gstin)}` : ''}${r.seller.email ? `<br>${esc(r.seller.email)}` : ''}</p>
<table>${row(t('plans.account.receiptNo'), x.id)}${x.orderId ? row(t('plans.account.order'), x.orderId) : ''}${row(t('plans.account.date'), dt(x.at))}${x.email ? row(t('plans.account.billedTo'), x.email) : ''}${row(t('plans.account.item'), `FitMe ${x.plan ? t(`plans.${x.plan}`) : ''}${x.period ? ` · ${t(`plans.period.${x.period}`)}` : ''}`)}${r.tax.percent > 0 ? row(t('plans.account.net'), money(r.tax.net, x.currency)) + row(`${r.tax.name} ${r.tax.percent}%`, money(r.tax.tax, x.currency)) : ''}${row(t('plans.account.total'), money(x.amount, x.currency))}${row(t('plans.account.statusLabel'), t(`plans.account.status.${x.status}`, { defaultValue: x.status }))}</table>
${x.sandbox ? `<p>${esc(t('plans.account.testNote'))}</p>` : ''}<p style="color:#5B616B;font-size:12px">${esc(t('plans.account.paidVia'))}</p></body></html>`;
}
