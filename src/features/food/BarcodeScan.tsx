import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { ScanBarcode } from 'lucide-react';
import { Button, Input } from '../../components/ui';
import { lookupBarcode } from '../../data/foods';
import { useCanUse } from '../../data/session';
import type { FoodItem } from '../../domain/nutrition';
import { useAskPermission } from '../permissions/PermissionPrimer';

type Fail = 'not_found' | 'locked' | 'offline' | 'failed' | 'permission_denied' | 'no_camera' | 'invalid' | 'limit';

interface Detector {
  detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]>;
}
type DetectorCtor = new (o: { formats: string[] }) => Detector;
const Ctor = (): DetectorCtor | undefined => (globalThis as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
/** Live scanning needs the camera and the browser's barcode detector (Chrome, Android WebView); otherwise type the number. */
const canScan = () => !!Ctor() && !!navigator.mediaDevices?.getUserMedia;
const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];

/** Barcode scan (Premium, checked on the server): camera or typed number, looked up in the food database and Open Food Facts. */
export function BarcodeScan({ onFound, onManual }: { onFound: (f: FoodItem) => void; onManual: () => void }) {
  const { t } = useTranslation();
  const allowed = useCanUse('barcodeScan');
  const ask = useAskPermission();
  const [code, setCode] = useState('');
  const [camera, setCamera] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Fail | null>(allowed ? null : 'locked');
  const video = useRef<HTMLVideoElement>(null);

  const find = async (raw: string) => {
    const c = raw.replace(/\D/g, '');
    if (c.length < 8 || c.length > 14) return setError('invalid');
    setCamera(false);
    setBusy(true);
    setError(null);
    try {
      const food = await lookupBarcode(c);
      if (food) onFound(food);
      else setError('not_found');
    } catch (e) {
      const k = (e as { code?: string })?.code ?? '';
      setError(k === 'functions/permission-denied' ? 'locked' : k === 'functions/resource-exhausted' ? 'limit' : !navigator.onLine || k === 'functions/unavailable' ? 'offline' : 'failed');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!camera) return;
    const D = Ctor();
    if (!D) return;
    const detector = new D({ formats: FORMATS });
    let stream: MediaStream | null = null;
    let timer = 0;
    let stopped = false;
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'environment' }, audio: false })
      .then((s) => {
        if (stopped) return s.getTracks().forEach((tr) => tr.stop());
        stream = s;
        if (video.current) {
          video.current.srcObject = s;
          void video.current.play();
        }
        const tick = async () => {
          if (stopped || !video.current) return;
          const hit = video.current.readyState >= 2 ? (await detector.detect(video.current).catch(() => []))[0] : undefined;
          if (hit?.rawValue && /^\d{8,14}$/.test(hit.rawValue)) {
            setCode(hit.rawValue);
            void find(hit.rawValue);
          } else timer = window.setTimeout(() => void tick(), 300);
        };
        void tick();
      })
      .catch((e: DOMException) => {
        setCamera(false);
        setError(e?.name === 'NotAllowedError' ? 'permission_denied' : 'no_camera');
      });
    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((tr) => tr.stop());
    };
    // find() only reads state setters and the callback props.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera]);

  const start = async () => {
    setError(null);
    const p = await ask('camera');
    if (p === 'blocked' || p === 'denied') return setError('permission_denied');
    setCamera(true);
  };

  return (
    <div id="barcode-scan" className="flex flex-col gap-4">
      {error && (
        <p role="alert" id="barcode-error" className="rounded-input bg-raised px-3 py-2 text-small text-ink">
          {t(`barcode.errors.${error}`)}{' '}
          {error === 'locked' && (
            <Link to="/plans" className="font-semibold text-primary-text hover:underline">
              {t('food.seePlans')}
            </Link>
          )}
          {error === 'not_found' && (
            <button type="button" onClick={onManual} className="font-semibold text-primary-text hover:underline">
              {t('barcode.addYourself')}
            </button>
          )}
        </p>
      )}
      {allowed && (
        <>
          {camera ? (
            <div className="flex flex-col gap-2">
              <video
                ref={video}
                muted
                playsInline
                aria-label={t('barcode.preview')}
                className="aspect-[4/3] w-full rounded-card bg-raised object-cover"
              />
              <p className="text-small text-muted">{t('barcode.aim')}</p>
              <Button variant="secondary" onClick={() => setCamera(false)}>
                {t('common.cancel')}
              </Button>
            </div>
          ) : (
            canScan() && (
              <Button
                id="barcode-camera"
                icon={<ScanBarcode className="h-[18px] w-[18px]" strokeWidth={1.75} />}
                onClick={() => void start()}
                disabled={busy}
              >
                {t('barcode.scan')}
              </Button>
            )
          )}
          <form
            className="flex flex-col gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void find(code);
            }}
          >
            <Input
              id="barcode-number"
              label={t('barcode.number')}
              inputMode="numeric"
              autoComplete="off"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/[^\d]/g, '').slice(0, 14))}
            />
            <Button
              id="barcode-find"
              type="submit"
              variant={canScan() ? 'secondary' : 'primary'}
              loading={busy}
              disabled={busy || code.length < 8}
            >
              {t('barcode.find')}
            </Button>
          </form>
          <p className="text-caption text-muted">{t('barcode.source')}</p>
        </>
      )}
    </div>
  );
}
