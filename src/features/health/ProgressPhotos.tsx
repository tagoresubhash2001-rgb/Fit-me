import React, { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Camera, Columns2, EyeOff, ImagePlus, Lock, Trash2 } from 'lucide-react';
import { Button, Card, CardHeader, EmptyState, IconButton, Select, Sheet, Skeleton, Switch, Tabs, cn, toast } from '../../components/ui';
import { isNative } from '../../lib/platform';
import { ImageInputError, pickNativePhoto, validateImageFile } from '../../lib/image';
import { useFormat, useToday } from '../../lib/hooks';
import { useSession } from '../../data/session';
import { POSES, deleteProgressPhoto, saveProgressPhoto, usePhotoPrivacy, usePhotoUrl, useProgressPhotos, useSecureScreen, type Pose, type ProgressPhoto } from '../../data/progressPhotos';
import { useUnits } from '../common/useUnits';

/** One private photo: loaded with the user's sign-in, blurred until tapped when the user wants that. */
function Photo({ p, blur, className }: { p: ProgressPhoto; blur: boolean; className?: string }) {
  const { t } = useTranslation();
  const { url, error } = usePhotoUrl(p.path);
  const [shown, setShown] = useState(false);
  const hidden = blur && !shown;
  return (
    <button type="button" onClick={() => setShown((s) => !s)} aria-label={hidden ? t('photos.reveal') : t('photos.hide')} className={cn('relative block aspect-[3/4] w-full overflow-hidden rounded-input bg-raised', className)}>
      {url ? (
        <img src={url} alt={t(`photos.pose.${p.pose}`)} loading="lazy" decoding="async" className={cn('h-full w-full object-cover transition-[filter] duration-200', hidden && 'scale-110 blur-2xl')} />
      ) : error ? (
        <span className="flex h-full items-center justify-center p-2 text-caption text-muted">{t('photos.loadError')}</span>
      ) : (
        <Skeleton className="h-full w-full" />
      )}
      {hidden && url && (
        <span className="absolute inset-0 flex items-center justify-center">
          <EyeOff className="h-6 w-6 text-on-primary drop-shadow" strokeWidth={1.75} aria-hidden />
        </span>
      )}
    </button>
  );
}

/**
 * Progress photos (PRD module 9): front, side and back photos that only the user can see. Timeline by date, side-by-side
 * comparison with dates and weight, delete with undo. Blurred until tapped by default; Android blocks screenshots
 * while this card is on screen.
 */
export function ProgressPhotos() {
  const { t } = useTranslation();
  const { date } = useFormat();
  const { wt } = useUnits();
  const profile = useSession((s) => s.profile)!;
  const today = useToday();
  const photos = useProgressPhotos();
  const { blur, setBlur } = usePhotoPrivacy();
  const [adding, setAdding] = useState(false);
  const [comparing, setComparing] = useState(false);
  useSecureScreen(photos.rows.length > 0 || adding || comparing);

  const byDate = useMemo(() => {
    const m = new Map<string, ProgressPhoto[]>();
    for (const p of photos.rows) m.set(p.date, [...(m.get(p.date) ?? []), p]);
    return [...m.entries()];
  }, [photos.rows]);

  const remove = (p: ProgressPhoto) => {
    const { undo } = deleteProgressPhoto(p);
    toast(t('photos.deleted'), 'success', { label: t('common.undo'), onClick: undo });
  };

  return (
    <Card className="flex flex-col gap-4" id="progress-photos">
      <CardHeader title={t('photos.title')} subtitle={t('photos.subtitle')} icon={<Lock className="h-5 w-5" strokeWidth={1.75} />} />
      <div className="flex flex-wrap gap-2">
        <Button id="photo-add" icon={<ImagePlus className="h-[18px] w-[18px]" strokeWidth={1.75} />} onClick={() => setAdding(true)}>
          {t('photos.add')}
        </Button>
        {byDate.length > 1 && (
          <Button variant="secondary" id="photo-compare" icon={<Columns2 className="h-[18px] w-[18px]" strokeWidth={1.75} />} onClick={() => setComparing(true)}>
            {t('photos.compare')}
          </Button>
        )}
      </div>
      <Switch id="photo-blur" label={t('photos.blur')} description={t('photos.blurBody')} checked={blur} onChange={(v) => void setBlur(v)} />

      {photos.loading ? (
        <Skeleton className="h-40" />
      ) : photos.error ? (
        <p role="alert" className="text-small text-danger-text">
          {t('photos.loadError')}
        </p>
      ) : !byDate.length ? (
        <EmptyState icon={<Camera className="h-6 w-6" strokeWidth={1.75} />} title={t('photos.empty')} description={t('photos.emptyBody')} />
      ) : (
        <ol className="flex flex-col gap-4" id="photo-timeline">
          {byDate.map(([d, list]) => (
            <li key={d} className="flex flex-col gap-2">
              <p className="text-small font-medium text-ink">
                {date(d, { day: 'numeric', month: 'long', year: 'numeric' })}
                {list[0].weightKg ? <span className="text-muted"> · {wt(list[0].weightKg)}</span> : null}
              </p>
              <div className="grid grid-cols-3 gap-2">
                {list.map((p) => (
                  <div key={p.id} className="flex flex-col gap-1">
                    <Photo p={p} blur={blur} />
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate text-caption text-muted">{t(`photos.pose.${p.pose}`)}</span>
                      <IconButton label={t('photos.delete')} onClick={() => remove(p)}>
                        <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                      </IconButton>
                    </div>
                  </div>
                ))}
              </div>
            </li>
          ))}
        </ol>
      )}
      <p className="text-caption text-muted">{t('photos.privacy')}</p>

      <AddPhotoSheet open={adding} onClose={() => setAdding(false)} today={today} weightKg={profile.weightKg} />
      <CompareSheet open={comparing} onClose={() => setComparing(false)} dates={byDate} blur={blur} />
    </Card>
  );
}

function AddPhotoSheet({ open, onClose, today, weightKg }: { open: boolean; onClose: () => void; today: string; weightKg: number }) {
  const { t } = useTranslation();
  const [pose, setPose] = useState<Pose>('front');
  const [file, setFile] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [day, setDay] = useState(today);
  const [saving, setSaving] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const accept = (f: Blob) => {
    try {
      validateImageFile(f);
      setFile(f);
      setPreview((old) => {
        if (old) URL.revokeObjectURL(old);
        return URL.createObjectURL(f);
      });
    } catch (e) {
      toast(t(e instanceof ImageInputError ? `photo.errors.${e.code}` : 'photo.errors.decode_failed'), 'error');
    }
  };
  const fromNative = async (source: 'camera' | 'photos') => {
    try {
      const b = await pickNativePhoto(source);
      if (b) accept(b);
    } catch (e) {
      toast(t(e instanceof ImageInputError ? `photo.errors.${e.code}` : 'photo.errors.decode_failed'), 'error');
    }
  };
  const close = () => {
    if (preview) URL.revokeObjectURL(preview);
    setPreview(null);
    setFile(null);
    onClose();
  };
  const save = async () => {
    if (!file) return;
    setSaving(true);
    try {
      await saveProgressPhoto(file, { pose, date: day, weightKg: day === today ? weightKg : null });
      toast(t('photos.saved'), 'success');
      close();
    } catch (e) {
      toast(t(e instanceof ImageInputError ? `photo.errors.${e.code}` : 'photo.errors.uploadFailed'), 'error');
    } finally {
      setSaving(false);
    }
  };
  return (
    <Sheet open={open} onClose={close} closeLabel={t('common.close')} title={t('photos.add')}>
      <div className="flex flex-col gap-4">
        <Tabs value={pose} onChange={setPose} items={POSES.map((p) => ({ id: p, label: t(`photos.pose.${p}`) }))} />
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" className="hidden" aria-hidden tabIndex={-1} onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) accept(f);
        }} />
        {preview ? (
          <img src={preview} alt="" className="mx-auto max-h-80 rounded-input object-contain" />
        ) : (
          <p className="text-small text-muted">{t('photos.tip')}</p>
        )}
        <div className="flex flex-wrap gap-2">
          {isNative() ? (
            <>
              <Button variant="secondary" icon={<Camera className="h-[18px] w-[18px]" strokeWidth={1.75} />} onClick={() => void fromNative('camera')}>
                {t('photo.takePhoto')}
              </Button>
              <Button variant="secondary" icon={<ImagePlus className="h-[18px] w-[18px]" strokeWidth={1.75} />} onClick={() => void fromNative('photos')}>
                {t('photo.choose')}
              </Button>
            </>
          ) : (
            <Button variant="secondary" id="photo-pick" icon={<ImagePlus className="h-[18px] w-[18px]" strokeWidth={1.75} />} onClick={() => input.current?.click()}>
              {t('photo.choose')}
            </Button>
          )}
        </div>
        <label className="flex flex-col gap-1.5 text-small font-medium text-ink">
          {t('photos.date')}
          <input type="date" value={day} max={today} onChange={(e) => e.target.value && setDay(e.target.value)} className="h-12 rounded-input border border-line bg-surface px-3.5 text-body text-ink" />
        </label>
        <Button id="photo-save" loading={saving} disabled={!file} onClick={() => void save()}>
          {t('photos.save')}
        </Button>
      </div>
    </Sheet>
  );
}

function CompareSheet({ open, onClose, dates, blur }: { open: boolean; onClose: () => void; dates: Array<[string, ProgressPhoto[]]>; blur: boolean }) {
  const { t } = useTranslation();
  const { date } = useFormat();
  const { wt } = useUnits();
  const [pose, setPose] = useState<Pose>('front');
  const withPose = dates.filter(([, l]) => l.some((p) => p.pose === pose)).map(([d]) => d);
  const [a, setA] = useState<string | null>(null);
  const [b, setB] = useState<string | null>(null);
  const before = a && withPose.includes(a) ? a : withPose.at(-1) ?? null;
  const after = b && withPose.includes(b) ? b : withPose[0] ?? null;
  const pick = (d: string | null) => (d ? dates.find(([x]) => x === d)?.[1].find((p) => p.pose === pose) ?? null : null);
  const side = (label: string, d: string | null, set: (v: string) => void) => {
    const p = pick(d);
    return (
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <Select label={label} value={d ?? ''} onChange={(e) => set(e.target.value)}>
          {withPose.map((x) => (
            <option key={x} value={x}>
              {date(x, { day: 'numeric', month: 'short', year: 'numeric' })}
            </option>
          ))}
        </Select>
        {p ? <Photo p={p} blur={blur} /> : <div className="aspect-[3/4] rounded-input bg-raised" />}
        {p?.weightKg ? <p className="text-center text-small text-ink tabular-nums">{wt(p.weightKg)}</p> : null}
      </div>
    );
  };
  return (
    <Sheet open={open} onClose={onClose} closeLabel={t('common.close')} title={t('photos.compare')}>
      <div className="flex flex-col gap-4">
        <Tabs value={pose} onChange={setPose} items={POSES.map((p) => ({ id: p, label: t(`photos.pose.${p}`) }))} />
        {withPose.length < 2 ? (
          <p className="text-small text-muted">{t('photos.compareNeedsTwo')}</p>
        ) : (
          <div className="flex gap-3" id="photo-compare-view">
            {side(t('photos.before'), before, setA)}
            {side(t('photos.after'), after, setB)}
          </div>
        )}
      </div>
    </Sheet>
  );
}
