import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { httpsCallable } from 'firebase/functions';
import { Camera, ImagePlus } from 'lucide-react';
import { Button, Skeleton } from '../../components/ui';
import { functions } from '../../lib/firebase';
import { isNative } from '../../lib/platform';
import { ImageInputError, pickNativePhoto, prepareImage, type PreparedImage } from '../../lib/image';
import { useAskPermission } from '../permissions/PermissionPrimer';
import { useSession } from '../../data/session';
import type { FoodItem } from '../../domain/nutrition';
import type { MealTarget } from '../../domain/foodHistory';
import { estimateAsFood, type ReviewRow } from '../../domain/foodReview';
import { FoodReview } from './FoodReview';

type Range = { min: number; max: number };
interface ScanItem {
  name: string;
  localName?: string;
  portion: string;
  grams: Range;
  calories: Range;
  proteinG: Range;
  carbsG: Range;
  fatG: Range;
  fiberG: Range;
  confidence: 'low' | 'medium' | 'high';
  alternatives?: string[];
  match: FoodItem | null;
  /** Database foods it could be, best first (servers before version 2.13 send only `match`). */
  candidates?: FoodItem[];
}
interface ScanResult {
  isFood: boolean;
  quality: 'good' | 'dark' | 'blurry' | 'too_far' | 'partial';
  items: ScanItem[];
}

/** A detected food with everything it could be. Only a clear, high-confidence match is chosen beforehand. */
export function scanRow(item: ScanItem, i: number): ReviewRow {
  const estimate = estimateAsFood(item);
  const matches = item.candidates ?? (item.match ? [item.match] : []);
  return {
    key: `${i}-${item.name}`,
    heard: item.localName || item.name,
    food: matches[0] ?? estimate,
    candidates: [...matches, estimate],
    confirmed: item.confidence === 'high' && matches.length > 0 && !item.alternatives?.length,
    amountKnown: true,
    state: { unitId: 'g', quantity: Math.round((item.grams.min + item.grams.max) / 2) || 100 },
    keep: true,
  };
}

const wantsWebcam = () =>
  !isNative() && typeof window !== 'undefined' && window.matchMedia?.('(pointer: fine)').matches && !!navigator.mediaDevices?.getUserMedia;

/** Desktop webcam preview with a capture button (mobile uses the system camera instead). */
function Webcam({ onShot, onClose }: { onShot: (b: Blob) => void; onClose: (error?: 'permission_denied' | 'no_camera') => void }) {
  const { t } = useTranslation();
  const video = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let stream: MediaStream | null = null;
    let stopped = false;
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } }, audio: false })
      .then((s) => {
        if (stopped) return s.getTracks().forEach((tr) => tr.stop());
        stream = s;
        if (video.current) {
          video.current.srcObject = s;
          void video.current.play().then(() => setReady(true));
        }
      })
      .catch((e: DOMException) => onClose(e?.name === 'NotAllowedError' ? 'permission_denied' : 'no_camera'));
    return () => {
      stopped = true;
      stream?.getTracks().forEach((tr) => tr.stop());
    };
  }, [onClose]);
  const shoot = () => {
    const v = video.current;
    if (!v) return;
    const c = document.createElement('canvas');
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext('2d')?.drawImage(v, 0, 0);
    c.toBlob((b) => b && onShot(b), 'image/jpeg', 0.9);
  };
  return (
    <div className="flex flex-col gap-3">
      <video ref={video} playsInline muted aria-label={t('scan.cameraPreview')} className="aspect-[4/3] w-full rounded-card bg-ink object-cover" />
      <div className="flex gap-2">
        <Button id="scan-capture" disabled={!ready} icon={<Camera className="h-[18px] w-[18px]" strokeWidth={1.75} />} onClick={shoot}>
          {t('scan.capture')}
        </Button>
        <Button variant="ghost" onClick={() => onClose()}>
          {t('common.cancel')}
        </Button>
      </div>
    </div>
  );
}

export function ScanFood({ target, date, localFoods, onDone }: { target: MealTarget; date: string; localFoods: FoodItem[]; onDone: () => void }) {
  const { t, i18n } = useTranslation();
  const profile = useSession((s) => s.profile);
  const ask = useAskPermission();
  const [stage, setStage] = useState<'pick' | 'webcam' | 'working' | 'review'>('pick');
  const [preview, setPreview] = useState<string | null>(null);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [rows, setRows] = useState<ReviewRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const galleryInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  const fail = (code: string) => {
    setError(code);
    setStage('pick');
  };

  const analyse = async (file: Blob) => {
    setError(null);
    setStage('working');
    let img: PreparedImage;
    try {
      img = await prepareImage(file, { maxSide: 1280, quality: 0.8 });
    } catch (e) {
      return fail(e instanceof ImageInputError ? e.code : 'decode_failed');
    }
    setPreview(URL.createObjectURL(img.blob));
    try {
      const call = httpsCallable<object, ScanResult>(functions(), 'analyzeFoodPhoto', { timeout: 70000 });
      const r = (
        await call({
          imageBase64: img.base64,
          mimeType: img.mimeType,
          ...(profile?.country && /^[A-Z]{2}$/.test(profile.country) ? { country: profile.country } : {}),
          language: i18n.language,
        })
      ).data;
      setResult(r);
      setRows(r.items.map(scanRow));
      if (!r.isFood || !r.items.length) return fail('not_food');
      setStage('review');
    } catch (e) {
      const code = (e as { code?: string; message?: string })?.code ?? '';
      const msg = (e as { message?: string })?.message ?? '';
      if (code === 'functions/permission-denied') return fail('locked');
      if (code === 'functions/resource-exhausted') return fail('limit');
      if (code === 'functions/invalid-argument') return fail('unsupported_format');
      if (code === 'functions/deadline-exceeded') return fail('timeout');
      if (!navigator.onLine || /network|internal/i.test(code + msg)) return fail('offline');
      return fail('failed');
    }
  };

  const take = async () => {
    setError(null);
    if (isNative() || wantsWebcam()) {
      const cam = await ask('camera');
      if (cam === 'blocked' || cam === 'denied') return fail('permission_denied');
    }
    if (isNative()) {
      try {
        const b = await pickNativePhoto('camera');
        if (b) void analyse(b);
      } catch (e) {
        fail(e instanceof ImageInputError ? e.code : 'failed');
      }
    } else if (wantsWebcam()) setStage('webcam');
    else cameraInput.current?.click();
  };
  const choose = async () => {
    setError(null);
    if (isNative()) {
      const ph = await ask('photos');
      if (ph === 'blocked' || ph === 'denied') return fail('permission_denied');
      try {
        const b = await pickNativePhoto('photos');
        if (b) void analyse(b);
      } catch (e) {
        fail(e instanceof ImageInputError ? e.code : 'failed');
      }
    } else galleryInput.current?.click();
  };
  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (f) void analyse(f);
  };

  return (
    <div id="scan-food" className="flex flex-col gap-4">
      <input ref={cameraInput} type="file" accept="image/*" capture="environment" className="hidden" onChange={onFile} aria-hidden tabIndex={-1} />
      <input ref={galleryInput} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" className="hidden" onChange={onFile} aria-hidden tabIndex={-1} />

      {error && (
        <p role="alert" id="scan-error" className="rounded-input bg-raised px-3 py-2 text-small text-ink">
          {t(`scan.errors.${error}`, { defaultValue: t('scan.errors.failed') })}{' '}
          {error === 'locked' && (
            <Link to="/plans" className="font-semibold text-primary-text hover:underline">
              {t('food.seePlans')}
            </Link>
          )}
        </p>
      )}

      {stage === 'pick' && (
        <>
          <p className="text-small text-muted">{t('scan.hint')}</p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Button id="scan-take" icon={<Camera className="h-[18px] w-[18px]" strokeWidth={1.75} />} onClick={() => void take()}>
              {t('scan.takePhoto')}
            </Button>
            <Button id="scan-choose" variant="secondary" icon={<ImagePlus className="h-[18px] w-[18px]" strokeWidth={1.75} />} onClick={() => void choose()}>
              {t('scan.choosePhoto')}
            </Button>
          </div>
          <p className="text-caption text-muted">{t('scan.privacy')}</p>
        </>
      )}

      {stage === 'webcam' && (
        <Webcam
          onShot={(b) => void analyse(b)}
          onClose={(err) => {
            if (err) fail(err);
            else setStage('pick');
          }}
        />
      )}

      {stage === 'working' && (
        <div className="flex flex-col gap-3" aria-busy="true">
          {preview ? <img src={preview} alt="" className="max-h-56 w-full rounded-card object-cover" /> : <Skeleton className="h-40" />}
          <p className="text-small text-muted">{t('scan.analysing')}</p>
          <Skeleton className="h-14" />
          <Skeleton className="h-14" />
        </div>
      )}

      {stage === 'review' && result && (
        <>
          {preview && <img src={preview} alt={t('scan.yourPhoto')} className="max-h-48 w-full rounded-card object-cover" />}
          {result.quality !== 'good' && <p className="text-small text-accent">{t(`scan.quality.${result.quality}`)}</p>}
          <p className="text-small text-muted">{t('scan.reviewHint')}</p>
          {result.items.some((x) => x.confidence === 'low') && (
            <p id="scan-low-confidence" role="note" className="rounded-input bg-accent-subtle px-3 py-2 text-small text-ink">
              {t('scan.lowConfidence')}
            </p>
          )}
          <p className="text-caption text-muted">{t('scan.estimateNote')}</p>
          <FoodReview
            rows={rows}
            setRows={setRows}
            details={Object.fromEntries(
              result.items.map((x, i) => [scanRow(x, i).key, `${t(`scan.confidence.${x.confidence}`)} · ${t('scan.portionGuess', { portion: x.portion, min: Math.round(x.grams.min), max: Math.round(x.grams.max) })}`]),
            )}
            amountFor={(row) => row.state}
            target={target}
            date={date}
            localFoods={localFoods}
            source="ai"
            onDone={onDone}
          >
            <Button
              variant="secondary"
              onClick={() => {
                setStage('pick');
                setResult(null);
                setRows([]);
              }}
            >
              {t('scan.retake')}
            </Button>
          </FoodReview>
        </>
      )}
    </div>
  );
}
