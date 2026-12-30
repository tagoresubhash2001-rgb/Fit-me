import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshCw, Smartphone, Watch } from 'lucide-react';
import { Badge, Button, Card, CardHeader, Skeleton, toast } from '../../components/ui';
import { OnDeviceSteps } from './OnDeviceSteps';
import { useAskPermission } from '../permissions/PermissionPrimer';
import { disconnectHealth, healthAppName, healthStatus, HEALTH_TYPES, openHealthSettings, SyncCancelledError, syncHealth, type HealthStatus } from '../../data/healthSync';
import { useAppSettings } from '../../data/appConfig';
import { useFormat } from '../../lib/hooks';

/**
 * Connected Health Data (Settings): customer-friendly connection status.
 * Shows only verified connection states (Connected, Not connected, Last synchronized, Connection needs attention)
 * without exposing internal SDK names, wearable brand catalogues, or technical sync internals.
 */
export function ConnectedDevices() {
  const { t } = useTranslation();
  const { dateTime } = useFormat();
  const app = useAppSettings();
  const [status, setStatus] = useState<HealthStatus | null>(null);
  const [busy, setBusy] = useState<'connect' | 'sync' | 'disconnect' | null>(null);
  const [refused, setRefused] = useState(false);
  const name = t(`devices.${healthAppName()}`);
  const ask = useAskPermission();

  const refresh = useCallback(() => {
    void healthStatus()
      .then(setStatus)
      .catch(() => setStatus({ availability: 'missing', connected: false, granted: [], denied: [], lastSyncAt: null }));
  }, []);
  useEffect(refresh, [refresh]);

  const syncedToast = (c: Record<string, number>) => {
    const days = c.days ?? 0;
    if (c.pending) toast(t('devices.syncedPartly', { count: days, days, pending: c.pending }), 'info');
    else toast(t('devices.synced', { count: days, days }), 'success');
  };

  const run = async (kind: 'connect' | 'sync' | 'disconnect') => {
    setBusy(kind);
    try {
      if (kind === 'connect') {
        const p = await ask('health');
        const r = p === 'granted' || p === 'limited' ? 'granted' : p === 'unsupported' ? 'unavailable' : 'denied';
        if (r === 'denied') setRefused(true);
        if (r !== 'granted') toast(t(r === 'denied' ? 'devices.denied' : 'devices.unavailable', { app: name }), 'error');
        else syncedToast(await syncHealth(7));
      } else if (kind === 'sync') {
        syncedToast(await syncHealth(7));
      } else {
        await disconnectHealth();
        toast(t('devices.disconnected', { app: name }));
      }
    } catch (e) {
      if (!(e instanceof SyncCancelledError)) toast(t((e as { code?: string })?.code === 'health/no-access' ? 'devices.noAccess' : 'devices.failed', { app: name }), 'error');
    } finally {
      setBusy(null);
      refresh();
    }
  };

  const lastSyncOk = status?.history?.[0]?.ok !== false;
  const needsAttention = Boolean(
    status &&
      status.availability === 'ready' &&
      ((status.connected && (!lastSyncOk || (healthAppName() === 'healthConnect' && status.granted.length < HEALTH_TYPES.length))) ||
        (!status.connected && refused)),
  );

  const badgeTone = !status?.connected ? 'neutral' : needsAttention ? 'accent' : 'primary';
  const badgeText = !status?.connected
    ? needsAttention
      ? t('devices.needsAttention')
      : t('devices.notConnected')
    : needsAttention
      ? t('devices.needsAttention')
      : t('devices.connected');

  return (
    <Card id="devices" className="flex scroll-mt-24 flex-col gap-4">
      <CardHeader title={t('devices.sectionTitle')} icon={<Watch className="h-5 w-5" strokeWidth={1.75} />} />
      <OnDeviceSteps />
      {!status ? (
        <Skeleton className="h-24" />
      ) : status.availability === 'web' ? (
        <div className="flex flex-col gap-3" id="devices-web">
          <p className="text-body text-ink">{t('devices.webTitle')}</p>
          <p className="text-small text-muted">{t('devices.webBody')}</p>
          {(app.androidUrl || app.iosUrl) && (
            <div className="flex flex-wrap gap-2">
              {app.androidUrl && (
                <a className="inline-flex min-h-11 items-center rounded-button border border-line px-4 text-small font-semibold text-ink hover:bg-raised" href={app.androidUrl} target="_blank" rel="noopener noreferrer">
                  {t('devices.getAndroid')}
                </a>
              )}
              {app.iosUrl && (
                <a className="inline-flex min-h-11 items-center rounded-button border border-line px-4 text-small font-semibold text-ink hover:bg-raised" href={app.iosUrl} target="_blank" rel="noopener noreferrer">
                  {t('devices.getIos')}
                </a>
              )}
            </div>
          )}
        </div>
      ) : status.availability === 'missing' ? (
        <div className="flex flex-col gap-2" id="devices-missing">
          <p className="text-body text-ink">{t(healthAppName() === 'healthConnect' ? 'devices.installHealthConnect' : 'devices.healthKitMissing')}</p>
          {healthAppName() === 'healthConnect' && (
            <Button variant="secondary" onClick={() => void openHealthSettings().catch(() => undefined)}>
              {t('devices.openHealthConnect')}
            </Button>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-4" id="devices-native">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary-subtle text-primary-text">
              <Smartphone className="h-5 w-5" strokeWidth={1.75} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-body font-semibold text-ink">{name}</p>
              <p className="text-small text-muted">
                {status.connected
                  ? status.lastSyncAt
                    ? t('devices.lastSync', { when: dateTime(status.lastSyncAt) })
                    : t('devices.notSyncedYet')
                  : t('devices.notConnected')}
              </p>
            </div>
            <Badge tone={badgeTone}>{badgeText}</Badge>
          </div>
          {needsAttention && <p className="text-small text-accent">{t('devices.attentionHint')}</p>}
          <div className="flex flex-wrap gap-2">
            {status.connected ? (
              <>
                <Button id="devices-sync" loading={busy === 'sync'} icon={<RefreshCw className="h-[18px] w-[18px]" strokeWidth={1.75} />} onClick={() => void run('sync')}>
                  {t('devices.syncNow')}
                </Button>
                <Button variant="secondary" onClick={() => void openHealthSettings().catch(() => undefined)}>
                  {t('devices.managePermissions')}
                </Button>
                <Button id="devices-disconnect" variant="ghost" loading={busy === 'disconnect'} onClick={() => void run('disconnect')}>
                  {t('devices.disconnect')}
                </Button>
              </>
            ) : (
              <>
                <Button id="devices-connect" loading={busy === 'connect'} onClick={() => void run('connect')}>
                  {t('devices.connect', { app: name })}
                </Button>
                {healthAppName() === 'healthConnect' && (
                  <Button id="devices-open-settings" variant="secondary" onClick={() => void openHealthSettings().catch(() => undefined)}>
                    {t('devices.openHealthConnect')}
                  </Button>
                )}
              </>
            )}
          </div>
          <p className="text-caption text-muted">{t('devices.keepData')}</p>
        </div>
      )}
    </Card>
  );
}
