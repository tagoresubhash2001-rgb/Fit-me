import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Check, Loader2, Minus, ShieldCheck } from 'lucide-react';
import { WebsiteLayout } from '../WebsiteLayout';
import { Container, Reveal, SectionHeading } from '../ui';
import { siteDb } from '../data';
import { cn } from '../../../components/ui/cn';
import { PERIODS, PricingConfig, quote, type PaidPlan, type Period } from '../../../domain/billing';
import { PLAN_FEATURES, formatPrice } from '../../../domain/pricing';
import { Checkout } from '../Checkout';

const PLANS = ['free', 'premium', 'pro'] as const;

/** The price list the build embedded in the prerendered page (same appConfig/pricing), so prices show on the first frame. */
function embedded(): PricingConfig | null {
  try {
    // The prerendered markup is kept in window.__FITME_STATIC__ at start-up (src/main.tsx), before React replaces it.
    const html = (window as Window & { __FITME_STATIC__?: string }).__FITME_STATIC__ ?? '';
    const raw = /<script type="application\/json" id="pricing-data">([\s\S]*?)<\/script>/.exec(html)?.[1];
    const parsed = raw ? PricingConfig.safeParse(JSON.parse(raw)) : null;
    return parsed?.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** Live price list (appConfig/pricing, public read). No price is written in code. */
function usePriceList() {
  const [s, setS] = useState<{ config: PricingConfig | null; error: boolean }>(() => ({ config: embedded(), error: false }));
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    setS((prev) => (prev.config ? prev : { config: null, error: false }));
    siteDb()
      .then(({ db, fs }) => fs.getDoc(fs.doc(db, 'appConfig', 'pricing')))
      .then((snap) => {
        const parsed = PricingConfig.safeParse(snap.data());
        if (alive) setS((prev) => (parsed.success ? { config: parsed.data, error: false } : prev.config ? prev : { config: null, error: true }));
      })
      .catch(() => alive && setS((prev) => (prev.config ? prev : { config: null, error: true })));
    return () => {
      alive = false;
    };
  }, [attempt]);
  return { ...s, retry: () => setAttempt((a) => a + 1) };
}

/**
 * Pricing (website only; the app never shows prices). Free, Premium and Pro with the price for every billing period,
 * tax, renewal terms and the full comparison. India (INR) is always listed first; other markets appear when the
 * price list has them. "Choose" opens the checkout on this page (sign in with the same FitMe account, pay with
 * Cashfree); the plan unlocks in the app and the web app as soon as the payment is verified on the server.
 */
export function PricingPage() {
  const { t, i18n } = useTranslation();
  const { config, error, retry } = usePriceList();
  const [params, setParams] = useSearchParams();
  const markets = useMemo(() => (config ? Object.entries(config.markets).filter(([, m]) => m.enabled !== false).sort(([a], [b]) => (a === 'IN' ? -1 : b === 'IN' ? 1 : a.localeCompare(b))) : []), [config]);
  const [market, setMarket] = useState('IN');
  const [period, setPeriod] = useState<Period>((PERIODS as readonly string[]).includes(params.get('period') ?? '') ? (params.get('period') as Period) : 'monthly');
  const chosen = params.get('plan') === 'premium' || params.get('plan') === 'pro' ? (params.get('plan') as PaidPlan) : null;
  const m = config?.markets[market] ?? null;
  const lang = i18n.language || 'en';
  const price = (v: number) => (m ? formatPrice(v, m.currency, lang === 'en' && m.currency === 'INR' ? 'en-IN' : lang) : '');
  const choose = (plan: PaidPlan) => setParams({ plan, period, checkout: '1' });

  return (
    <WebsiteLayout metaKey="pricing" path="/pricing">
      <section className="site-mesh -mt-20 pt-32 pb-10 sm:-mt-24 sm:pt-40">
        <Container className="flex flex-col items-center gap-3 text-center">
          <h1 className="max-w-3xl text-balance text-4xl font-extrabold tracking-tight text-ink sm:text-5xl">{t('site.pricing.title')}</h1>
          <p className="max-w-2xl text-lg text-muted">{t('site.pricing.subtitle')}</p>
        </Container>
      </section>

      <Container className="flex flex-col gap-8 py-8">
        {!config && !error && (
          <p className="flex items-center justify-center gap-2 text-body text-muted" role="status">
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
            {t('site.pricing.loading')}
          </p>
        )}
        {error && (
          <div role="alert" className="flex flex-col items-center gap-3 rounded-3xl border border-line bg-surface p-6 text-center">
            <p className="text-body text-ink">{t('site.pricing.error')}</p>
            <button type="button" onClick={retry} className="min-h-11 rounded-full bg-primary px-5 font-semibold text-on-primary">
              {t('site.pricing.retry')}
            </button>
          </div>
        )}
        {config && m && (
          <>
            <div className="flex flex-col items-center gap-4 sm:flex-row sm:justify-between">
              {markets.length > 1 && (
                <label className="flex items-center gap-2 text-small text-muted">
                  {t('site.pricing.market')}
                  <select id="pricing-market" value={market} onChange={(e) => setMarket(e.target.value)} className="min-h-11 rounded-full border border-line bg-surface px-3 text-body text-ink">
                    {markets.map(([k, mk]) => (
                      <option key={k} value={k}>
                        {k} ({mk.currency})
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <div role="radiogroup" aria-label={t('site.pricing.period.monthly')} className="glass-chip inline-flex rounded-full p-1">
                {PERIODS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    role="radio"
                    aria-checked={period === p}
                    id={`period-${p}`}
                    onClick={() => setPeriod(p)}
                    className={cn('min-h-11 rounded-full px-4 text-small font-semibold transition-colors', period === p ? 'bg-primary text-on-primary' : 'text-ink')}
                  >
                    {t(`site.pricing.period.${p}`)}
                    {config.periods[p].discount > 0 && <span className="ms-1 font-normal opacity-90">· {t('site.pricing.save', { pct: Math.round(config.periods[p].discount * 100) })}</span>}
                  </button>
                ))}
              </div>
            </div>

            <ul className="grid items-stretch gap-6 lg:grid-cols-3" id="pricing-plans">
              {PLANS.map((plan, i) => {
                const q = plan === 'free' ? null : quote(config, market, plan, period, Date.now());
                return (
                  <Reveal as="li" key={plan} delay={i * 0.06} className={cn('flex flex-col gap-4 rounded-[2rem] border bg-surface p-6 shadow-soft sm:p-8', plan === 'pro' ? 'border-brand ring-4 ring-[color:var(--mesh-1)]' : 'border-line')}>
                    <h2 className="text-2xl font-bold tracking-tight text-ink">{t(`site.pricing.${plan}`)}</h2>
                    <p className="text-small text-muted">{t(`site.pricing.taglines.${plan}`)}</p>
                    {q ? (
                      <div className="flex flex-col gap-1" data-plan-price={plan}>
                        <p className="flex flex-wrap items-baseline gap-2">
                          <span className="text-4xl font-extrabold tracking-tight text-ink tabular-nums">{price(q.total)}</span>
                          <span className="text-small text-muted">{t(`site.pricing.perPeriod.${period}`)}</span>
                        </p>
                        {q.months > 1 && <p className="text-small text-muted tabular-nums">{t('site.pricing.perMonth', { price: price(q.perMonth) })}</p>}
                        {q.regularMonthly !== null && (
                          <p className="text-small text-muted">
                            <s className="tabular-nums">{t('site.pricing.regular', { price: price(q.regularMonthly) })}</s>
                            {q.offerEndsAt && <> · {t('site.pricing.offerEnds', { date: new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(q.offerEndsAt)) })}</>}
                          </p>
                        )}
                        {q.lowest30d !== null && <p className="text-caption text-muted">{t('site.pricing.lowest30d', { price: price(q.lowest30d) })}</p>}
                      </div>
                    ) : (
                      <p className="text-4xl font-extrabold tracking-tight text-ink">{t('site.pricing.freePrice')}</p>
                    )}
                    <ul className="flex flex-1 flex-col gap-2">
                      {PLAN_FEATURES.filter((f) => f.plans.includes(plan)).map((f) => (
                        <li key={f.id} className="flex items-start gap-2 text-small text-ink">
                          <Check className="mt-0.5 h-4 w-4 shrink-0 text-brand" strokeWidth={2} aria-hidden />
                          {t(`site.pricing.features.${f.id}`)}
                        </li>
                      ))}
                    </ul>
                    {plan === 'free' ? (
                      <a href="/app/" className="site-press inline-flex min-h-12 items-center justify-center rounded-full border border-line px-5 font-semibold text-ink">
                        {t('site.pricing.startFree')}
                      </a>
                    ) : (
                      <button type="button" id={`choose-${plan}`} onClick={() => choose(plan)} disabled={market !== 'IN' && m.methods.cashfreeWeb === false} className="site-press inline-flex min-h-12 items-center justify-center rounded-full bg-primary px-5 font-semibold text-on-primary disabled:opacity-50">
                        {t('site.pricing.choose', { plan: t(`site.pricing.${plan}`) })}
                      </button>
                    )}
                  </Reveal>
                );
              })}
            </ul>

            <p className="text-center text-small text-muted" id="pricing-tax">
              {m.tax.percent > 0 ? t(m.tax.inclusive ? 'site.pricing.tax.inclusive' : 'site.pricing.tax.exclusive', { name: m.tax.name, percent: m.tax.percent }) : t('site.pricing.tax.none')}{' '}
              {t('site.pricing.paymentsBy')}
            </p>

            <Reveal className="glass-card flex flex-col gap-2 rounded-[2rem] p-6 sm:p-8">
              <h2 className="flex items-center gap-2 text-xl font-bold text-ink">
                <ShieldCheck className="h-5 w-5 text-brand" strokeWidth={1.9} aria-hidden />
                {t('site.pricing.renewTitle')}
              </h2>
              <p className="text-body text-muted">
                {t('site.pricing.renewBody')}{' '}
                <Link to="/refund" className="font-semibold text-primary-text underline">
                  {t('site.footer.refund')}
                </Link>
              </p>
            </Reveal>

            <section aria-labelledby="compare-title">
              <SectionHeading id="compare-title" title={t('site.pricing.compareTitle')} />
              <div className="overflow-x-auto rounded-3xl border border-line bg-surface">
                <table className="w-full min-w-[32rem] border-collapse text-start" id="pricing-compare">
                  <thead>
                    <tr className="border-b border-line">
                      <th scope="col" className="p-4 text-start text-small font-medium text-muted">
                        {t('site.pricing.feature')}
                      </th>
                      {PLANS.map((p) => (
                        <th key={p} scope="col" className="p-4 text-center text-body font-semibold text-ink">
                          {t(`site.pricing.${p}`)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {PLAN_FEATURES.map((f) => (
                      <tr key={f.id} className="border-b border-line last:border-0">
                        <th scope="row" className="p-4 text-start text-small font-normal text-ink">
                          {t(`site.pricing.features.${f.id}`)}
                        </th>
                        {PLANS.map((p) => (
                          <td key={p} className="p-4 text-center">
                            {f.plans.includes(p) ? <Check className="mx-auto h-5 w-5 text-brand" strokeWidth={2} aria-label={t('site.pricing.included')} /> : <Minus className="mx-auto h-5 w-5 text-muted" strokeWidth={2} aria-label={t('site.pricing.notIncluded')} />}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </Container>
      {config && <Checkout config={config} plan={chosen} period={(params.get('period') as Period) ?? period} open={params.get('checkout') === '1' || !!params.get('cashfree_order')} onClose={() => setParams({})} />}
    </WebsiteLayout>
  );
}
