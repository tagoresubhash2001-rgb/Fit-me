import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Download, FileText, Lock, Share2 } from 'lucide-react';
import { Button, Card, CardHeader, Sheet, Tabs, toast } from '../../components/ui';
import { useCanUse, useSession } from '../../data/session';
import { fetchRange } from '../../data/records';
import { isNative } from '../../lib/platform';
import { useFormat, useToday } from '../../lib/hooks';
import { isRtl } from '../../domain/locale';
import { buildReport, periodFor, type ReportKind } from '../../domain/report';
import { addDays } from '../../domain/dates';
import type { FoodLog, SleepLog, StepLog, WaterLog, WeightLog, WorkoutLog } from '../../domain/models';
import { useUnits } from '../common/useUnits';
import { pagesToPdf, renderReportPages } from './reportPdf';

/**
 * Daily, weekly, monthly and yearly reports (PRD module 13, Pro): calories and macros against targets, water, steps, heart
 * rate, sleep, weight trend, workouts and streak, from the user's own logs, in their language and units. Preview, then
 * download or share as a PDF. Made on the device, so it works offline with the data already synced.
 */
export function ReportsCard() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { n, date } = useFormat();
  const { wt, vol } = useUnits();
  const profile = useSession((s) => s.profile)!;
  const allowed = useCanUse('advancedReports');
  const today = useToday();
  const [kind, setKind] = useState<ReportKind>('week');
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<{ pages: string[]; pdf: Blob; name: string } | null>(null);

  const make = async () => {
    setBusy(true);
    try {
      const { from, to } = periodFor(kind, today);
      const [food, water, steps, sleep, weight, workouts, heart] = await Promise.all([
        fetchRange<FoodLog>('foodLogs', from, to),
        fetchRange<WaterLog>('waterLogs', from, to),
        fetchRange<StepLog>('stepLogs', from, to),
        fetchRange<SleepLog>('sleepLogs', from, to),
        fetchRange<WeightLog>('weightLogs', from, to),
        fetchRange<WorkoutLog>('workoutLogs', from, to),
        // 14 days before the period: the stress estimate compares each day with the person's own usual.
        fetchRange<{ date: string; heartRateAvg?: number; restingHr?: number; activeKcal?: number; hrvMs?: number }>('healthDaily', addDays(from, -14), to),
      ]);
      const report = buildReport({
        from,
        to,
        kind,
        targets: { ...profile.targets, waterMl: profile.waterTargetMl ?? profile.targets.waterMl, steps: profile.stepTarget ?? 8000 },
        food,
        water,
        steps,
        sleep,
        weight,
        workouts,
        heart,
      });
      const long = (iso: string) => date(iso, { day: 'numeric', month: 'short', year: 'numeric' });
      const pages = await renderReportPages(report, {
        t: t as unknown as (k: string, o?: Record<string, unknown>) => string,
        lang: i18n.language,
        rtl: isRtl(i18n.language),
        name: profile.name,
        n,
        wt,
        vol,
        date: long,
        label: (p) => (p.label.length === 7 ? new Intl.DateTimeFormat(i18n.language, { month: 'short', timeZone: 'UTC' }).format(new Date(`${p.label}-01T00:00:00Z`)) : date(p.label, { day: 'numeric', month: 'short' })),
      });
      const pdf = await pagesToPdf(pages);
      setPreview({ pages: pages.map((c) => c.toDataURL('image/jpeg', 0.8)), pdf, name: `FitMe-${kind}-report-${to}.pdf` });
    } catch {
      toast(t('reports.error'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const download = async () => {
    if (!preview) return;
    if (isNative()) return share();
    const url = URL.createObjectURL(preview.pdf);
    const a = document.createElement('a');
    a.href = url;
    a.download = preview.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };
  const share = async () => {
    if (!preview) return;
    try {
      if (isNative()) {
        const [{ Filesystem, Directory }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')]);
        const data = await new Promise<string>((resolve, reject) => {
          const r = new FileReader();
          r.onload = () => resolve(String(r.result).split(',')[1]);
          r.onerror = reject;
          r.readAsDataURL(preview.pdf);
        });
        const file = await Filesystem.writeFile({ path: preview.name, data, directory: Directory.Cache });
        await Share.share({ title: preview.name, files: [file.uri] });
        return;
      }
      const f = new File([preview.pdf], preview.name, { type: 'application/pdf' });
      if (navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f], title: preview.name });
      else await download();
    } catch (e) {
      if (!String((e as Error)?.message ?? '').toLowerCase().includes('cancel')) toast(t('reports.shareError'), 'error');
    }
  };

  return (
    <Card className="flex flex-col gap-3" id="reports">
      <CardHeader title={t('reports.title')} subtitle={t('reports.subtitle')} icon={<FileText className="h-5 w-5" strokeWidth={1.75} />} />
      {!allowed ? (
        <div className="flex flex-col items-start gap-2">
          <p className="flex items-center gap-2 text-small text-muted">
            <Lock className="h-4 w-4" strokeWidth={1.75} aria-hidden />
            {t('reports.locked')}
          </p>
          <Button size="sm" variant="secondary" onClick={() => navigate('/plans?highlight=pro')}>
            {t('plans.seePlans')}
          </Button>
        </div>
      ) : (
        <>
          <Tabs value={kind} onChange={setKind} items={(['day', 'week', 'month', 'year'] as const).map((k) => ({ id: k, label: t(`reports.kind.${k}`) }))} />
          <Button id="report-make" loading={busy} onClick={() => void make()} icon={<FileText className="h-[18px] w-[18px]" strokeWidth={1.75} />}>
            {busy ? t('reports.making') : t('reports.make')}
          </Button>
        </>
      )}
      <Sheet open={!!preview} onClose={() => setPreview(null)} closeLabel={t('common.close')} title={t('reports.preview')}>
        {preview && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-3" id="report-preview">
              {preview.pages.map((src, i) => (
                <img key={i} src={src} alt={t('reports.pageAlt', { n: i + 1 })} className="w-full rounded-input border border-line" />
              ))}
            </div>
            <div className="sticky bottom-0 flex flex-wrap gap-2 bg-surface pt-2">
              <Button id="report-download" icon={<Download className="h-[18px] w-[18px]" strokeWidth={1.75} />} onClick={() => void download()}>
                {t('reports.download')}
              </Button>
              <Button variant="secondary" id="report-share" icon={<Share2 className="h-[18px] w-[18px]" strokeWidth={1.75} />} onClick={() => void share()}>
                {t('reports.share')}
              </Button>
            </div>
          </div>
        )}
      </Sheet>
    </Card>
  );
}
