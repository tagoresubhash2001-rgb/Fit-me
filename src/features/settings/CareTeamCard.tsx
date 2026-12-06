import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HeartHandshake } from 'lucide-react';
import { doc, onSnapshot, serverTimestamp, setDoc, Timestamp } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useSession } from '../../data/session';
import { Card, CardHeader, Switch, toast } from '../../components/ui';
import { CARE_SCOPES, type CareAssignment, type CareConsent, type CareRoleKey } from '../../domain/careTeam';

/**
 * Settings -> Care team (Phase 9). Shows whether an admin assigned a nutritionist or fitness coach, and lets the
 * person decide, per role, whether that person may see their records. Nothing is shared until they switch it on;
 * switching it off stops access at once (the server checks this on every view and logs each view).
 */
export function CareTeamCard() {
  const { t } = useTranslation();
  const uid = useSession((s) => s.user?.uid);
  const [assignment, setAssignment] = useState<CareAssignment | null>(null);
  const [consent, setConsent] = useState<CareConsent | null>(null);
  const [saving, setSaving] = useState<CareRoleKey | null>(null);

  useEffect(() => {
    if (!uid) return;
    const a = onSnapshot(doc(db(), `careAssignments/${uid}`), (s) => setAssignment((s.data() as CareAssignment) ?? null), () => setAssignment(null));
    const c = onSnapshot(doc(db(), `users/${uid}/settings/careConsent`), (s) => setConsent((s.data() as CareConsent) ?? null), () => setConsent(null));
    return () => {
      a();
      c();
    };
  }, [uid]);

  const roles = (['nutritionist', 'coach'] as const).filter((r) => (r === 'nutritionist' ? assignment?.nutritionistUid : assignment?.coachUid));

  const save = async (role: CareRoleKey, allowed: boolean) => {
    if (!uid) return;
    setSaving(role);
    try {
      await setDoc(doc(db(), `users/${uid}/settings/careConsent`), { [role]: { allowed, at: Timestamp.now() }, updatedAt: serverTimestamp() }, { merge: true });
      toast(t(allowed ? 'settings.care.shared' : 'settings.care.stopped'), 'success');
    } catch {
      toast(t('common.error'), 'error');
    } finally {
      setSaving(null);
    }
  };

  return (
    <Card id="care-team" className="flex scroll-mt-24 flex-col gap-3">
      <CardHeader title={t('settings.care.title')} icon={<HeartHandshake className="h-5 w-5" strokeWidth={1.75} />} />
      {roles.length === 0 ? (
        <p className="text-small text-muted">{t('settings.care.none')}</p>
      ) : (
        <>
          <p className="text-small text-muted">{t('settings.care.hint')}</p>
          {roles.map((r) => (
            <Switch
              key={r}
              id={`care-${r}`}
              label={t(`settings.care.${r}`)}
              description={t('settings.care.sees', { items: CARE_SCOPES[r].map((s) => t(`settings.care.scope.${s}`)).join(', ') })}
              checked={consent?.[r]?.allowed === true}
              disabled={saving === r}
              onChange={(v) => void save(r, v)}
            />
          ))}
          <p className="text-caption text-muted">{t('settings.care.never')}</p>
        </>
      )}
    </Card>
  );
}
