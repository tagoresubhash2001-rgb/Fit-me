import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Check, Minus, ShieldCheck } from 'lucide-react';
import { WebsiteLayout } from '../WebsiteLayout';
import { Container, Reveal, SectionHeading } from '../ui';
import { cn } from '../../../components/ui/cn';
import { PLAN_FEATURES } from '../../../domain/pricing';

const PLANS = ['free', 'premium', 'pro'] as const;

/**
 * All current FitMe features are free for every user (no active payment gateway or Cashfree checkout).
 * Shows what is included in FitMe and sends every CTA directly to the free app (/app/) or download page,
 * without asking for payment card/UPI details or redirecting to paid checkout.
 */
export function PricingPage() {
  const { t } = useTranslation();

  return (
    <WebsiteLayout metaKey="pricing" path="/pricing">
      <section className="site-mesh -mt-20 pt-32 pb-10 sm:-mt-24 sm:pt-40">
        <Container className="flex flex-col items-center gap-3 text-center">
          <h1 className="max-w-3xl text-balance text-4xl font-extrabold tracking-tight text-ink sm:text-5xl">{t('site.pricing.title')}</h1>
          <p className="max-w-2xl text-lg text-muted">{t('site.pricing.subtitle')}</p>
        </Container>
      </section>

      <Container className="flex flex-col gap-8 py-8">
        <div id="pricing-free-banner">
          <Reveal className="glass-card flex flex-col gap-2 rounded-[2rem] border border-brand/30 bg-primary-subtle p-6 sm:p-8">
            <h2 className="flex items-center gap-2 text-xl font-bold text-ink">
              <ShieldCheck className="h-5 w-5 text-brand" strokeWidth={1.9} aria-hidden />
              {t('plans.freeLaunch')}
            </h2>
            <p className="text-body text-ink">{t('plans.freeLaunchBody')}</p>
            <div className="mt-2 flex flex-wrap gap-3">
              <a href="/app/" className="site-press inline-flex min-h-12 items-center justify-center rounded-full bg-primary px-6 font-semibold text-on-primary">
                {t('site.pricing.startFree')}
              </a>
              <Link to="/download" className="site-press inline-flex min-h-12 items-center justify-center rounded-full border border-line bg-surface px-6 font-semibold text-ink">
                {t('site.nav.download')}
              </Link>
            </div>
          </Reveal>
        </div>

        <ul className="grid items-stretch gap-6 lg:grid-cols-3" id="pricing-plans">
          {PLANS.map((plan, i) => (
            <Reveal as="li" key={plan} delay={i * 0.06} className={cn('flex flex-col gap-4 rounded-[2rem] border bg-surface p-6 shadow-soft sm:p-8', plan === 'pro' ? 'border-brand ring-4 ring-[color:var(--mesh-1)]' : 'border-line')}>
              <h2 className="text-2xl font-bold tracking-tight text-ink">{t(`site.pricing.${plan}`)}</h2>
              <p className="text-small text-muted">{t(`site.pricing.taglines.${plan}`)}</p>
              <div className="flex flex-col gap-1" data-plan-price={plan}>
                <p className="flex flex-wrap items-baseline gap-2">
                  <span className="text-4xl font-extrabold tracking-tight text-ink tabular-nums">{t('site.pricing.freePrice')}</span>
                  <span className="text-small font-medium text-primary-text">· {t('plans.freeLaunch')}</span>
                </p>
              </div>
              <ul className="flex flex-1 flex-col gap-2">
                {PLAN_FEATURES.filter((f) => f.plans.includes(plan)).map((f) => (
                  <li key={f.id} className="flex items-start gap-2 text-small text-ink">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-brand" strokeWidth={2} aria-hidden />
                    {t(`site.pricing.features.${f.id}`)}
                  </li>
                ))}
              </ul>
              <a href="/app/" className={cn('site-press inline-flex min-h-12 items-center justify-center rounded-full px-5 font-semibold', plan === 'free' ? 'border border-line text-ink' : 'bg-primary text-on-primary')}>
                {t('site.pricing.startFree')}
              </a>
            </Reveal>
          ))}
        </ul>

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
      </Container>
    </WebsiteLayout>
  );
}
