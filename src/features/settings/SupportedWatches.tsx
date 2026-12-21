import { useTranslation } from 'react-i18next';
import { Badge } from '../../components/ui';
import { WEARABLE_BRANDS, receivedFrom, routeFor } from '../../domain/wearables';
import { isNative, platform } from '../../lib/platform';
import { healthAppName, type HealthStatus } from '../../data/healthSync';
import { useFormat } from '../../lib/hooks';

/**
 * Which watches and rings work with FitMe and how. Honest by design: a brand whose app is not documented to share
 * with Health Connect / Apple Health says "Not confirmed yet", every brand shows "Awaiting hardware check" until FitMe
 * has tested it on a real device, and "Data received" appears only when that brand's app really sent records.
 */
export function SupportedWatches({ status }: { status: HealthStatus | null }) {
  const { t } = useTranslation();
  const { dateTime } = useFormat();
  const os = isNative() ? (platform() === 'ios' ? 'ios' : 'android') : 'web';
  const hub = t(`devices.${healthAppName()}`);
  const sources = status?.sources ?? [];
  return (
    <details id="supported-watches" className="rounded-input border border-line p-3">
      <summary className="cursor-pointer text-small font-semibold text-ink">{t('watches.title')}</summary>
      <p className="mt-2 text-small text-muted">{t('watches.intro')}</p>
      <ul className="mt-2 flex flex-col divide-y divide-line">
        {WEARABLE_BRANDS.map((b) => {
          const here = os === 'web' ? null : routeFor(b, os);
          const got = receivedFrom(b, sources);
          return (
            <li key={b.id} data-brand={b.id}>
              <details className="py-2.5">
                <summary className="cursor-pointer">
                  <span className="inline-flex w-[calc(100%-1.5rem)] flex-wrap items-center justify-between gap-2 align-middle">
                    <span className="text-small font-semibold text-ink">{b.name}</span>
                    <Badge tone={got ? 'primary' : 'neutral'}>{got ? t('watches.received') : here === 'none' ? t('watches.route.none') : t(`watches.verification.${b.verification}`)}</Badge>
                  </span>
                  <span className="mt-1 block text-caption text-muted">
                    {t('watches.android')}: {t(`watches.route.${b.android}`)} · {t('watches.ios')}: {t(`watches.route.${b.ios}`)}
                  </span>
                </summary>
                <div className="mt-2 flex flex-col gap-1 text-small text-muted">
                  <p>{t('watches.models', { models: b.models })}</p>
                  <p>{t('watches.companion', { app: b.app })}</p>
                  {got && (
                    <p className="text-ink">
                      {t('watches.receivedDetail', { types: got.types.map((x) => t(`devices.types.${x}`)).join(', '), when: dateTime(got.lastAt) })}
                    </p>
                  )}
                  {!got && here === 'platform' && (
                    <ol className="list-decimal ps-5 text-ink">
                      <li>{t('watches.step1', { app: b.app })}</li>
                      <li>{t('watches.step2', { app: b.app, hub })}</li>
                      <li>{t('watches.step3', { hub })}</li>
                    </ol>
                  )}
                  {!got && here === 'unconfirmed' && <p className="text-ink">{t('watches.tryIt', { app: b.app, hub })}</p>}
                  {b.cloud && <p className="text-caption">{t('watches.cloudPending')}</p>}
                </div>
              </details>
            </li>
          );
        })}
      </ul>
    </details>
  );
}
