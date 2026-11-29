import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, CircleAlert, Loader2, LogIn, X } from 'lucide-react';
import { cn } from '../../components/ui/cn';
import { quote, type PaidPlan, type Period, type PricingConfig } from '../../domain/billing';
import { formatPrice } from '../../domain/pricing';

type AuthState = { status: 'loading' } | { status: 'out' } | { status: 'in'; email: string | null; phone: string | null };
type Stage = 'summary' | 'paying' | 'verifying' | 'paid' | 'failed' | 'pending' | 'unavailable';

/** Firebase Auth for the website, loaded only when a checkout opens. Same account and session as the app on this site. */
async function auth() {
  const [{ auth: a }, fa] = await Promise.all([import('../../lib/firebase'), import('firebase/auth')]);
  return { a: a(), fa };
}

function useWebsiteAuth(): { state: AuthState; linkFailed: boolean } {
  const [state, setState] = useState<AuthState>({ status: 'loading' });
  const [linkFailed, setLinkFailed] = useState(false);
  useEffect(() => {
    let unsub: (() => void) | undefined;
    let alive = true;
    void (async () => {
      const { redeemLinkFromHash } = await import('../../data/webLink');
      const r = await redeemLinkFromHash();
      if (r === 'failed') setLinkFailed(true);
      const { a, fa } = await auth();
      if (!alive) return;
      unsub = fa.onAuthStateChanged(a, (u) => setState(u ? { status: 'in', email: u.email, phone: u.phoneNumber } : { status: 'out' }));
    })();
    return () => {
      alive = false;
      unsub?.();
    };
  }, []);
  return { state, linkFailed };
}

/**
 * Website checkout (owner decision: plans are sold only on the website). Sign in with the same FitMe account, check
 * the summary (plan, period, price in INR, tax, end date, how to cancel), apply a coupon, pay with Cashfree. After
 * Cashfree sends the user back, the server confirms the order before the plan is granted; the app and the web app
 * unlock by themselves as soon as that happens.
 */
export function Checkout({ config, plan, period, open, onClose }: { config: PricingConfig; plan: PaidPlan | null; period: Period; open: boolean; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const { state, linkFailed } = useWebsiteAuth();
  const orderId = new URLSearchParams(window.location.search).get('cashfree_order');
  const [stage, setStage] = useState<Stage>(orderId ? 'verifying' : 'summary');
  const [coupon, setCoupon] = useState('');
  const [error, setError] = useState<string | null>(null);
  const lang = i18n.language === 'en' ? 'en-IN' : i18n.language;
  const q = plan ? quote(config, 'IN', plan, period, Date.now()) : null;
  const m = config.markets.IN;
  const price = (v: number) => formatPrice(v, 'INR', lang);

  // Back from Cashfree: confirm with the server (it checks the order with Cashfree itself).
  useEffect(() => {
    if (!orderId || state.status !== 'in') return;
    let tries = 0;
    let stop = false;
    const check = async () => {
      try {
        const { verifyCashfreeReturn } = await import('../../data/cashfree');
        const r = await verifyCashfreeReturn(orderId);
        if (stop) return;
        if (r.verified) return setStage('paid');
        if (['ACTIVE', 'UNKNOWN'].includes(r.status) && ++tries < 6) return void setTimeout(check, 2500);
        setStage(r.status === 'ACTIVE' ? 'pending' : 'failed');
      } catch {
        if (!stop) setStage('pending');
      }
    };
    void check();
    return () => {
      stop = true;
    };
  }, [orderId, state.status]);

  if (!open) return null;
  const next = `${window.location.pathname}${window.location.search}`;
  const pay = async () => {
    if (!plan) return;
    setError(null);
    setStage('paying');
    try {
      const { startCashfreeCheckout } = await import('../../data/cashfree');
      const r = await startCashfreeCheckout(plan, period, { returnUrl: `${window.location.origin}/pricing`, coupon: coupon.trim() || null });
      if (r === 'not_live') setStage('unavailable');
    } catch (e) {
      const msg = String((e as Error).message);
      const code = /coupon_[a-z_]+/.exec(msg)?.[0];
      setError(code ? t(`site.checkout.coupon.${code.replace('coupon_', '')}`, { defaultValue: t('site.checkout.coupon.not_found') }) : t('site.checkout.error'));
      setStage('summary');
    }
  };
  const endDate = q ? new Date(Date.now() + q.months * 30.44 * 86400000) : null;

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-ink/40 p-0 sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-labelledby="checkout-title" id="checkout">
      <div className="glass max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-[2rem] p-6 shadow-float sm:rounded-[2rem] sm:p-8">
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 id="checkout-title" className="text-2xl font-bold tracking-tight text-ink">
            {stage === 'paid' ? t('site.checkout.paidTitle') : t('site.checkout.title')}
          </h2>
          <button type="button" onClick={onClose} aria-label={t('site.checkout.close')} className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-raised">
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>

        {state.status === 'loading' || stage === 'verifying' ? (
          <p className="flex items-center gap-2 text-body text-muted" role="status">
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
            {stage === 'verifying' ? t('site.checkout.verifying') : t('site.pricing.loading')}
          </p>
        ) : state.status === 'out' ? (
          <div className="flex flex-col gap-4">
            {linkFailed && <p className="rounded-2xl bg-raised p-3 text-small text-ink">{t('site.checkout.linkFailed')}</p>}
            <p className="text-body text-muted">{t('site.checkout.signInBody')}</p>
            <a id="checkout-signin" href={`/app/?next=${encodeURIComponent(next)}`} className="site-press inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-primary px-5 font-semibold text-on-primary">
              <LogIn className="h-5 w-5" aria-hidden />
              {t('site.checkout.signIn')}
            </a>
          </div>
        ) : stage === 'paid' ? (
          <div className="flex flex-col gap-4" id="checkout-paid">
            <p className="flex items-start gap-2 text-body text-ink">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-brand" aria-hidden />
              {t('site.checkout.paidBody')}
            </p>
            <a href="/app/" className="site-press inline-flex min-h-12 items-center justify-center rounded-full bg-primary px-5 font-semibold text-on-primary">
              {t('site.checkout.openApp')}
            </a>
            <a href="/app/settings#plan" className="text-center text-small font-semibold text-primary-text underline">
              {t('site.checkout.receipts')}
            </a>
          </div>
        ) : stage === 'failed' || stage === 'pending' || stage === 'unavailable' ? (
          <div className="flex flex-col gap-4" id={`checkout-${stage}`}>
            <p className="flex items-start gap-2 text-body text-ink">
              <CircleAlert className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden />
              {t(`site.checkout.${stage}Body`)}
            </p>
            {stage !== 'unavailable' && (
              <button type="button" onClick={() => setStage('summary')} className="site-press min-h-12 rounded-full border border-line px-5 font-semibold text-ink">
                {t('site.checkout.tryAgain')}
              </button>
            )}
            <a href="/contact" className="text-center text-small font-semibold text-primary-text underline">
              {t('site.checkout.help')}
            </a>
          </div>
        ) : q && plan ? (
          <div className="flex flex-col gap-4" id="checkout-summary">
            <p className="text-small text-muted">{t('site.checkout.signedInAs', { who: state.email ?? state.phone ?? '' })}</p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-2xl bg-raised p-4 text-small">
              <dt className="text-muted">{t('site.checkout.plan')}</dt>
              <dd className="text-end font-semibold text-ink">{t(`site.pricing.${plan}`)}</dd>
              <dt className="text-muted">{t('site.checkout.period')}</dt>
              <dd className="text-end text-ink">{t(`site.pricing.period.${period}`)}</dd>
              <dt className="text-muted">{t('site.checkout.price')}</dt>
              <dd className="text-end font-semibold text-ink tabular-nums" id="checkout-price">{price(q.total)}</dd>
              <dt className="text-muted">{t('site.checkout.taxes')}</dt>
              <dd className="text-end text-ink">{m.tax.percent > 0 ? t(m.tax.inclusive ? 'site.pricing.tax.inclusive' : 'site.pricing.tax.exclusive', { name: m.tax.name, percent: m.tax.percent }) : t('site.pricing.tax.none')}</dd>
              <dt className="text-muted">{t('site.checkout.until')}</dt>
              <dd className="text-end text-ink">{endDate && new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'long', year: 'numeric' }).format(endDate)}</dd>
            </dl>
            <p className="text-small text-muted">{t('site.checkout.renewal')}</p>
            <label className="flex flex-col gap-1.5 text-small font-medium text-ink">
              {t('site.checkout.couponLabel')}
              <input id="checkout-coupon" value={coupon} maxLength={24} onChange={(e) => setCoupon(e.target.value.toUpperCase())} className="min-h-12 rounded-2xl border border-line bg-surface px-3 uppercase text-ink" autoCapitalize="characters" />
            </label>
            {error && (
              <p role="alert" className="text-small text-danger-text">
                {error}
              </p>
            )}
            <button type="button" id="checkout-pay" onClick={() => void pay()} disabled={stage === 'paying'} className={cn('site-press inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-primary px-5 font-semibold text-on-primary', stage === 'paying' && 'opacity-70')}>
              {stage === 'paying' && <Loader2 className="h-5 w-5 animate-spin" aria-hidden />}
              {t('site.checkout.pay', { price: price(q.total) })}
            </button>
            <p className="text-caption text-muted">
              {t('site.checkout.agree')}{' '}
              <a href="/terms" className="underline">{t('site.footer.terms')}</a>
              {' · '}
              <a href="/refund" className="underline">{t('site.footer.refund')}</a>
            </p>
          </div>
        ) : (
          <p className="text-body text-muted">{t('site.checkout.pickPlan')}</p>
        )}
      </div>
    </div>
  );
}
