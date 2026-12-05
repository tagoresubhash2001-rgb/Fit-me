import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { RefreshCw } from 'lucide-react';
import { Button } from '../components/ui';
import { isNative } from '../lib/platform';

/**
 * Web only (website pages and the web app): "A new version of FitMe is available" with Update now and Later.
 * Later hides it for an hour in this visit (a new visit asks again). Update now reloads, but first warns when the page
 * has text the user typed and has not saved. New releases are looked for on open, when the tab becomes visible
 * again and every 30 minutes.
 */
const LATER_KEY = 'fitme_update_later';
const LATER_MS = 60 * 60 * 1000;
const snoozed = () => {
  try {
    return Date.now() - Number(sessionStorage.getItem(LATER_KEY) ?? 0) < LATER_MS;
  } catch {
    return false;
  }
};
/** Text fields on the page whose value differs from what the page loaded with. */
const hasUnsavedInput = () =>
  [...document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=range]), textarea')].some((el) => el.value !== el.defaultValue && el.value.trim() !== '');

export function UpdatePrompt() {
  if (!import.meta.env.PROD || isNative()) return null;
  return <Prompt />;
}

function Prompt() {
  const { t } = useTranslation();
  // The service worker activates new releases at once and tells open tabs (FITME_UPDATED); a tab that was
  // running an older release offers a reload. A first install (no previous worker) shows nothing.
  const [activated, setActivated] = useState(false);
  const [, setTick] = useState(0);
  const [confirm, setConfirm] = useState(false);
  // Re-show after the Later hour has passed.
  useEffect(() => {
    const id = setInterval(() => setTick((x) => x + 1), 5 * 60 * 1000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const hadController = !!navigator.serviceWorker.controller;
    const onMessage = (e: MessageEvent) => {
      if (e.data?.type !== 'FITME_UPDATED') return;
      (e.source as ServiceWorker | null)?.postMessage({ type: 'FITME_ACK' });
      if (hadController) setActivated(true);
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, []);
  const {
    needRefresh: [waiting, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    // React mounts after the window load event, so register right away instead of waiting for it.
    immediate: true,
    onRegisterError(e) {
      console.warn('Service worker registration failed', e);
    },
    onRegisteredSW(_url, reg) {
      if (!reg) return;
      // Look for a new release on every app open (and when it comes back to the foreground), then hourly.
      void reg.update();
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') void reg.update().catch(() => undefined);
      });
      setInterval(() => void reg.update().catch(() => undefined), 30 * 60 * 1000);
    },
  });
  const needRefresh = waiting || activated;
  if (!needRefresh || snoozed()) return null;
  const update = () => {
    if (!confirm && hasUnsavedInput()) return setConfirm(true);
    if (activated) window.location.reload();
    else void updateServiceWorker(true);
  };
  return (
    <div
      role="status"
      aria-live="polite"
      id="update-prompt"
      className="glass fixed inset-x-3 top-[max(12px,env(safe-area-inset-top))] z-[110] mx-auto flex max-w-md items-center gap-3 rounded-card border p-3 shadow-float animate-[pop-in_200ms_ease-out]"
    >
      <RefreshCw className="h-5 w-5 shrink-0 text-primary-text" strokeWidth={1.75} />
      <div className="min-w-0 flex-1">
        <p className="text-small font-medium text-ink">{t('pwa.updateAvailable')}</p>
        {confirm && <p className="text-caption text-accent">{t('pwa.unsaved')}</p>}
      </div>
      <Button size="sm" id="update-now" onClick={update}>
        {confirm ? t('pwa.updateAnyway') : t('pwa.updateNow')}
      </Button>
      <Button
        size="sm"
        variant="ghost"
        id="update-later"
        onClick={() => {
          try {
            sessionStorage.setItem(LATER_KEY, String(Date.now()));
          } catch {
            /* storage blocked: hide for now only */
            setNeedRefresh(false);
            setActivated(false);
          }
          setConfirm(false);
          setTick((x) => x + 1);
        }}
      >
        {t('pwa.later')}
      </Button>
    </div>
  );
}
