import { useTranslation } from 'react-i18next';
import { Badge } from '../../components/ui';
import { WEARABLE_BRANDS, routeFor } from '../../domain/wearables';
import { isNative, platform } from '../../lib/platform';
import { healthAppName } from '../../data/healthSync';

/**
 * Which watches and rings work with FitMe and how (phase 5). Honest by design: a brand whose app is not documented
 * to share with Health Connect / Apple Health says "Not confirmed yet", and every brand shows "Awaiting hardware
 * check" until FitMe has tested it on a real device (docs/FITME_DEVICE_TEST_REPORT.md).
 */
export function SupportedWatches() {
  const { t } = useTranslation();
  const os = isNative() ? (platform() === 'ios' ? 'ios' : 'android') : 'web';
  const hub = t(`devices.${healthAppName()}`);
  return (
    <details id="supported-watches" className="rounded-input border border-line p-3">
      <summary className="cursor-pointer text-small font-semibold text-ink">{t('watches.title')}</summary>
      <p className="mt-2 text-small text-muted">{t('watches.intro')}</p>
      <ul className="mt-2 flex flex-col divide-y divide-line">
        {WEARABLE_BRANDS.map((b) => {
          const android = routeFor(b, 'android');
          const ios = routeFor(b, 'ios');
          const here = os === 'web' ? null : routeFor(b, os);
          return (
            <li key={b.id} data-brand={b.id} className="flex flex-col gap-1 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-small font-semibold text-ink">{b.name}</span>
                <Badge tone="neutral">{t(`watches.verification.${b.verification}`)}</Badge>
              </div>
              <span className="text-caption text-muted">
                {t('watches.android')}: {t(`watches.route.${android}`)} · {t('watches.ios')}: {t(`watches.route.${ios}`)}
              </span>
              {here === 'platform' && <span className="text-caption text-ink">{t('watches.howTo', { app: b.app, hub })}</span>}
              {here === 'unconfirmed' && <span className="text-caption text-ink">{t('watches.tryIt', { app: b.app, hub })}</span>}
              {b.cloud && <span className="text-caption text-muted">{t('watches.cloudPending')}</span>}
            </li>
          );
        })}
      </ul>
    </details>
  );
}
