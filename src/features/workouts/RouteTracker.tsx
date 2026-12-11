import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pause, Play, Square } from 'lucide-react';
import { Button, Card, Tabs, toast } from '../../components/ui';
import { isNative } from '../../lib/platform';
import { withTimeout } from '../../lib/capabilities';
import { createRecord } from '../../data/records';
import { useSession } from '../../data/session';
import { useAskPermission } from '../permissions/PermissionPrimer';
import { acceptFix, distanceMeters, paceSecPerKm, routeCalories, thin, type Fix, type RouteActivity } from '../../domain/route';
import { useFormat } from '../../lib/hooks';
import { useLive } from '../../data/notify';

type Stop = () => void;

/**
 * The route in progress is saved on this device after every change, so closing the app (or the system stopping
 * it) does not lose it. On the next open it comes back paused, and the user resumes or finishes it.
 */
const ROUTE_KEY = 'fitme_active_route';
interface SavedRoute {
  activity: RouteActivity;
  points: Fix[];
  movingMs: number;
  savedAt: number;
}
function readSavedRoute(): SavedRoute | null {
  try {
    const v = JSON.parse(localStorage.getItem(ROUTE_KEY) || 'null') as SavedRoute | null;
    return v && Date.now() - v.savedAt < 12 * 3600 * 1000 ? v : null;
  } catch {
    return null;
  }
}
export const hasSavedRoute = () => readSavedRoute() !== null;
function writeSavedRoute(v: SavedRoute | null) {
  try {
    if (v) localStorage.setItem(ROUTE_KEY, JSON.stringify(v));
    else localStorage.removeItem(ROUTE_KEY);
  } catch {
    /* storage full or blocked */
  }
}
const RouteMap = lazy(() => import('./RouteMap'));

/** Location updates while the app is open: Capacitor Geolocation on phones, the browser API on the web. */
async function watch(onFix: (f: Fix) => void, onError: (code: string) => void, notice: { title: string; message: string }): Promise<Stop> {
  if (isNative()) {
    // Android: a foreground service with a visible notification keeps tracking with the screen off.
    // iOS: background location updates only while this watcher (the active workout) runs.
    const { registerPlugin } = await import('@capacitor/core');
    type Loc = { latitude: number; longitude: number; accuracy: number; time: number | null };
    const BG = registerPlugin<{
      addWatcher(o: Record<string, unknown>, cb: (l?: Loc, e?: { code?: string }) => void): Promise<string>;
      removeWatcher(o: { id: string }): Promise<void>;
    }>('BackgroundGeolocation');
    const id = await withTimeout(
      BG.addWatcher(
        { backgroundTitle: notice.title, backgroundMessage: notice.message, requestPermissions: false, stale: false, distanceFilter: 3 },
        (l, err) => {
          if (err || !l) return onError(err?.code === 'NOT_AUTHORIZED' ? 'denied' : 'unavailable');
          onFix({ lat: l.latitude, lng: l.longitude, accuracy: l.accuracy, t: l.time ?? Date.now() });
        },
      ),
      8000,
      'bg_geo_add_watcher',
    );
    return () => {
      void withTimeout(BG.removeWatcher({ id }), 4000, 'bg_geo_remove_watcher').catch(() => undefined);
    };
  }
  if (!('geolocation' in navigator)) {
    onError('unsupported');
    return () => undefined;
  }
  const id = navigator.geolocation.watchPosition(
    (pos) => onFix({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy, t: pos.timestamp }),
    (e) => onError(e.code === e.PERMISSION_DENIED ? 'denied' : 'unavailable'),
    { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 },
  );
  return () => navigator.geolocation.clearWatch(id);
}

/** Route drawn as an SVG line in its own bounding box (no map tiles, no third-party map service). */
function RouteShape({ points }: { points: Fix[] }) {
  const path = useMemo(() => {
    if (points.length < 2) return '';
    const lats = points.map((p) => p.lat);
    const lngs = points.map((p) => p.lng);
    const [minLat, maxLat, minLng, maxLng] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)];
    const span = Math.max(maxLat - minLat, (maxLng - minLng) * Math.cos((minLat * Math.PI) / 180), 1e-6);
    return points
      .map((p, i) => {
        const x = 8 + (((p.lng - minLng) * Math.cos((minLat * Math.PI) / 180)) / span) * 184;
        const y = 192 - ((p.lat - minLat) / span) * 184;
        return `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');
  }, [points]);
  return (
    <svg viewBox="0 0 200 200" role="img" aria-label="" className="aspect-square w-full max-h-64 rounded-card bg-raised">
      {path && <path d={path} fill="none" stroke="var(--primary)" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  );
}

export function RouteTracker({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation();
  const { n } = useFormat();
  const ask = useAskPermission();
  const profile = useSession((s) => s.profile);
  const [saved] = useState(readSavedRoute);
  const [activity, setActivity] = useState<RouteActivity>(saved?.activity ?? 'walk');
  const [state, setState] = useState<'idle' | 'tracking' | 'paused' | 'saving'>(saved ? 'paused' : 'idle');
  const [points, setPoints] = useState<Fix[]>(saved?.points ?? []);
  const [recovered, setRecovered] = useState(!!saved);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const stop = useRef<Stop | null>(null);
  const moving = useRef({ ms: saved?.movingMs ?? 0, since: 0 });

  // Save after each new point, each pause / resume, and every 10 s while tracking (so the moving time survives the
  // app being closed even when no new GPS point came in, e.g. while standing at a crossing).
  const saveTick = state === 'tracking' ? Math.floor(now / 10_000) : 0;
  useEffect(() => {
    if (state === 'idle' || state === 'saving') return;
    const ms = moving.current.ms + (state === 'tracking' ? Date.now() - moving.current.since : 0);
    writeSavedRoute({ activity, points, movingMs: ms, savedAt: Date.now() });
  }, [points, state, activity, saveTick]);

  useEffect(() => {
    return () => stop.current?.();
  }, []);
  useEffect(() => {
    if (state !== 'tracking') return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [state]);

  const elapsed = moving.current.ms + (state === 'tracking' ? now - moving.current.since : 0);
  const meters = distanceMeters(points);
  const pace = paceSecPerKm(meters, elapsed);
  const weight = profile?.weightKg;

  const begin = async () => {
    setError(null);
    setRecovered(false);
    const s = await ask('location');
    if (s !== 'granted' && s !== 'limited') return setError(s === 'unsupported' ? 'unsupported' : 'denied');
    try {
      stop.current?.();
      stop.current = await watch(
        (f) => {
          setError(null);
          setAccuracy(Math.round(f.accuracy));
          setPoints((ps) => (acceptFix(ps[ps.length - 1] ?? null, f, activity) ? [...ps, f] : ps));
        },
        (code) => setError(code),
        { title: t('route.noticeTitle'), message: t('route.noticeBody') },
      );
      moving.current.since = Date.now();
      setNow(Date.now());
      setState('tracking');
    } catch (e) {
      const msg = String((e as Error)?.message ?? e).toLowerCase();
      setError(msg.includes('authorized') || msg.includes('denied') || msg.includes('permission') ? 'denied' : 'unavailable');
    }
  };
  const pause = () => {
    stop.current?.();
    stop.current = null;
    if (moving.current.since > 0) moving.current.ms += Date.now() - moving.current.since;
    moving.current.since = 0;
    setState('paused');
  };
  const finish = async () => {
    if (state === 'saving') return;
    if (state === 'tracking') pause();
    setState('saving');
    try {
      const ms = moving.current.ms;
      const route = thin(points, 400).map((p) => ({ lat: Math.round(p.lat * 1e6) / 1e6, lng: Math.round(p.lng * 1e6) / 1e6 }));
      await createRecord('workoutLogs', {
        name: t(`route.activity.${activity}`),
        durationMin: Math.max(1, Math.round(ms / 60000)),
        sets: [],
        caloriesEst: routeCalories(activity, ms, weight),
        activity,
        distanceKm: Math.round(meters) / 1000,
        route,
      });
      writeSavedRoute(null);
      toast(t('route.saved', { km: n(meters / 1000, 2) }), 'success');
      onDone();
    } catch {
      toast(t('errors.saveFailed'), 'error');
      setState('paused');
    }
  };
  // Nova Bar and the Android live notification: timer, distance, and Pause / Resume / Stop that act here.
  const actions = useRef({ pause, begin, finish });
  actions.current = { pause, begin, finish };
  const km = Math.round(meters / 10) / 100;
  useEffect(() => {
    if (state === 'idle' || state === 'saving') {
      useLive.getState().clear('route');
      return;
    }
    const ms = moving.current.ms + (state === 'tracking' ? Date.now() - moving.current.since : 0);
    useLive.getState().publish(
      { kind: 'route', title: t(`route.activity.${activity}`), elapsedMs: ms, at: Date.now(), paused: state === 'paused', distanceKm: km },
      {
        pause: () => state === 'tracking' && actions.current.pause(),
        resume: () => state === 'paused' && void actions.current.begin(),
        stop: () => void actions.current.finish(),
      },
    );
  }, [state, km, activity, t]);
  useEffect(() => {
    return () => useLive.getState().clear('route');
  }, []);

  const fmt = (ms: number) => {
    const s = Math.floor(ms / 1000);
    return `${Math.floor(s / 3600) ? `${Math.floor(s / 3600)}:` : ''}${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  };

  return (
    <div className="flex flex-col gap-4" id="route-tracker">
      {state === 'idle' && (
        <Tabs
          value={activity}
          onChange={setActivity}
          items={(['walk', 'run', 'ride'] as const).map((a) => ({ id: a, label: t(`route.activity.${a}`) }))}
        />
      )}
      <Suspense fallback={<RouteShape points={points} />}>
        <RouteMap points={points} />
      </Suspense>
      <Card tone="subtle" padding="sm" className="grid grid-cols-3 gap-2 text-center tabular-nums">
        <div>
          <p className="text-title text-ink" id="route-time">
            {fmt(elapsed)}
          </p>
          <p className="text-caption text-muted">{t('route.time')}</p>
        </div>
        <div>
          <p className="text-title text-ink" id="route-km">
            {n(meters / 1000, 2)}
          </p>
          <p className="text-caption text-muted">{t('route.km')}</p>
        </div>
        <div>
          <p className="text-title text-ink">
            {activity === 'ride' ? (elapsed > 0 ? n(meters / 1000 / (elapsed / 3600000), 1) : '—') : pace ? fmt(pace * 1000) : '—'}
          </p>
          <p className="text-caption text-muted">{activity === 'ride' ? t('route.kmh') : t('route.pace')}</p>
        </div>
      </Card>
      {recovered && (
        <p id="route-recovered" role="status" className="rounded-input bg-raised px-3 py-2 text-small text-ink">
          {t('route.recovered')}
        </p>
      )}
      {accuracy !== null && state === 'tracking' && (
        <p className="text-caption text-muted">{t(accuracy > 35 ? 'route.weakGps' : 'route.gps', { m: accuracy })}</p>
      )}
      {error && (
        <p role="alert" className="rounded-input bg-raised px-3 py-2 text-small text-ink">
          {t(`route.errors.${error}`)}
        </p>
      )}
      <p className="text-caption text-muted">{t('route.foregroundNote')}</p>
      <div className="flex flex-wrap gap-2">
        {state === 'idle' && (
          <Button id="route-start" icon={<Play className="h-[18px] w-[18px]" strokeWidth={1.75} />} onClick={() => void begin()}>
            {t('route.start')}
          </Button>
        )}
        {state === 'tracking' && (
          <Button variant="secondary" icon={<Pause className="h-[18px] w-[18px]" strokeWidth={1.75} />} onClick={pause}>
            {t('route.pause')}
          </Button>
        )}
        {state === 'paused' && (
          <Button variant="secondary" icon={<Play className="h-[18px] w-[18px]" strokeWidth={1.75} />} onClick={() => void begin()}>
            {t('route.resume')}
          </Button>
        )}
        {state === 'paused' && (
          <Button
            id="route-discard"
            variant="ghost"
            onClick={() => {
              writeSavedRoute(null);
              onDone();
            }}
          >
            {t('route.discard')}
          </Button>
        )}
        {(state === 'tracking' || state === 'paused' || state === 'saving') && (
          <Button
            id="route-finish"
            loading={state === 'saving'}
            disabled={elapsed < 5000}
            icon={<Square className="h-[18px] w-[18px]" strokeWidth={1.75} />}
            onClick={() => void finish()}
          >
            {t('route.finish')}
          </Button>
        )}
      </div>
    </div>
  );
}
