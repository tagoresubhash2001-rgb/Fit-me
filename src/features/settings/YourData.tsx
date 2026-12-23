import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { collection, doc, getCountFromServer, onSnapshot } from 'firebase/firestore';
import { Database, Eye, Lock } from 'lucide-react';
import { Card, CardHeader, Skeleton } from '../../components/ui';
import { db } from '../../lib/firebase';
import { useSession } from '../../data/session';
import { useFormat, useOnline } from '../../lib/hooks';

/** What FitMe keeps, in the groups a person thinks in. Counts come from the database, not from the screen. */
const GROUPS = [
  ['food', ['foodLogs', 'savedMeals', 'recipes', 'customFoods', 'favoriteFoods', 'mealPlans']],
  ['body', ['weightLogs', 'waterLogs', 'sleepLogs', 'progressPhotos']],
  ['activity', ['stepLogs', 'workoutLogs', 'yogaRoutines', 'fitnessPlans']],
  ['device', ['healthDaily']],
  ['care', ['glucoseLogs', 'medications', 'medicationDoses']],
  ['other', ['plans', 'schedule', 'habits', 'reports', 'inbox', 'points']],
] as const;

/**
 * Settings > Your data: what is stored, where it comes from and who can see it, in plain words, with the real number
 * of records in each group. It only reads counts; exporting and deleting stay in the Privacy card below it.
 */
export function YourData() {
  const { t } = useTranslation();
  const { n } = useFormat();
  const uid = useSession((s) => s.user?.uid);
  const online = useOnline();
  // Sharing with a nutritionist or coach is the only way anyone else sees records, and only when switched on.
  const [shared, setShared] = useState(false);
  useEffect(() => {
    if (!uid) return;
    return onSnapshot(
      doc(db(), `users/${uid}/settings/careConsent`),
      (s) => setShared(Object.values((s.data() ?? {}) as Record<string, { allowed?: boolean } | unknown>).some((v) => !!v && typeof v === 'object' && (v as { allowed?: boolean }).allowed === true)),
      () => setShared(false),
    );
  }, [uid]);
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!uid || !online) return;
    let alive = true;
    setFailed(false);
    void Promise.all(
      GROUPS.map(async ([id, cols]) => {
        const sizes = await Promise.all(cols.map((c) => getCountFromServer(collection(db(), `users/${uid}/${c}`)).then((s) => s.data().count)));
        return [id, sizes.reduce((a, b) => a + b, 0)] as const;
      }),
    )
      .then((e) => alive && setCounts(Object.fromEntries(e)))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [uid, online]);
  return (
    <Card id="your-data" className="flex scroll-mt-24 flex-col gap-3">
      <CardHeader title={t('yourData.title')} icon={<Database className="h-5 w-5" strokeWidth={1.75} />} />
      <p className="text-small text-muted">{t('yourData.intro')}</p>
      <ul className="flex flex-col divide-y divide-line">
        {GROUPS.map(([id]) => (
          <li key={id} className="flex items-center justify-between gap-3 py-2.5" data-group={id}>
            <span className="min-w-0">
              <span className="block text-body text-ink">{t(`yourData.group.${id}`)}</span>
              <span className="block text-caption text-muted">{t(`yourData.from.${id}`)}</span>
            </span>
            {counts ? (
              <span className="shrink-0 text-body font-semibold text-ink tabular-nums">{t('yourData.records', { count: counts[id] ?? 0, formatted: n(counts[id] ?? 0) })}</span>
            ) : !online || failed ? (
              <span className="shrink-0 text-caption text-muted">{t('yourData.offline')}</span>
            ) : (
              <Skeleton className="h-5 w-16" />
            )}
          </li>
        ))}
      </ul>
      <div className="flex flex-col gap-2 rounded-2xl bg-raised p-3">
        <p className="flex items-start gap-2 text-small text-ink">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-primary-text" strokeWidth={1.75} aria-hidden />
          <span>{t('yourData.onlyYou')}</span>
        </p>
        <p id="your-data-sharing" className="flex items-start gap-2 text-small text-ink">
          <Eye className="mt-0.5 h-4 w-4 shrink-0 text-primary-text" strokeWidth={1.75} aria-hidden />
          <span>{shared ? t('yourData.sharedOn') : t('yourData.sharedOff')}</span>
        </p>
        <p className="text-caption text-muted">{t('yourData.notSold')}</p>
      </div>
      <p className="text-caption text-muted">
        {t('yourData.control')}{' '}
        <a href="#privacy" className="font-semibold text-primary-text hover:underline">
          {t('yourData.controlLink')}
        </a>
      </p>
    </Card>
  );
}
