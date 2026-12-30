import { SITE_ORIGIN } from '../website/meta';
import { isNative } from '../../lib/platform';
import React, { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { PROFILE_ITEMS, profileStatus } from '../../domain/profileStatus';
import { useTranslation } from 'react-i18next';
import { Download, Eye, FileSpreadsheet, Lock, LogOut, Palette, ShieldCheck, Trash2, User } from 'lucide-react';
import { ConnectedDevices } from './ConnectedDevices';
import { SupportCards } from './SupportCards';
import { ProfilePhoto } from './ProfilePhoto';
import { AccessStageCard } from '../plans/PlanPrompts';
import { useFeatures } from '../../data/appConfig';
import { openSystemSettings } from '../../data/permissions';
import { Badge, Button, Card, CardHeader, Choice, Input, ProgressBar, Select, Sheet, Tabs, cn, toast } from '../../components/ui';
import { db } from '../../lib/firebase';
import { useFreeLaunch, useSession } from '../../data/session';
import { ReminderSettingsCard } from './ReminderSettings';
import { CareTeamCard } from './CareTeamCard';
import { VerifyEmailBanner } from '../auth/VerifyEmailBanner';
import GuestCreateAccount from '../auth/GuestCreateAccount';
import LinkNumberCard from '../auth/LinkNumberCard';
import { deleteAccount, exportDataObject, updateProfileFields, authErrorKey, isServerUnavailable, isGuestUser, hasPhone } from '../../data/auth';
import { requestSignOut } from '../auth/GuestSignOut';
import { useThemeStore, type VisualTheme } from '../../stores/theme.store';
import { LanguagePicker } from './LanguagePicker';
import { DobPicker, MeasureInput, dobError, dobFromIso, dobToIso } from '../common/fields';
import { CountryField, RegionField } from '../common/location';
import { GoalPicker } from '../common/goals';
import { AllergyField, RestrictionField } from '../common/diet';
import { unitPrefsOf } from '../../domain/prefs';
import { defaultUnitPrefs, type HeightUnit, type WeightUnit } from '../../domain/units';
import { calorieGoalFor, type GoalId } from '../../domain/goals';
import { ageOn } from '../../domain/dob';
import { localDate } from '../../domain/dates';
import { useLocation, useNavigate } from 'react-router-dom';
import { currencyForCountry, weekStartForCountry } from '../../domain/locale';
import { calculateTargets, bmi as bmiOf, type ActivityLevel } from '../../domain/calculators';
import type { UserProfile } from '../../domain/models';

const ACTIVITIES: ActivityLevel[] = ['sedentary', 'light', 'moderate', 'very', 'extra'];

export default function SettingsScreen() {
  const { t } = useTranslation();
  const user = useSession((s) => s.user)!;
  useSession((s) => s.authRev); // a guest account that becomes a real one changes the same user object
  const profile = useSession((s) => s.profile)!;
  const plan = useSession((s) => s.plan);
  const policyLoaded = useSession((s) => s.policyLoaded);
  const freeLaunch = useFreeLaunch();
  const navigate = useNavigate();
  const features = useFeatures();
  const { hash } = useLocation();
  const prefs = unitPrefsOf(profile);
  const theme = useThemeStore((s) => s.theme);
  const setTheme = useThemeStore((s) => s.setTheme);
  const [editing, setEditing] = useState(() => new URLSearchParams(window.location.search).get('edit') === 'profile');
  const status = profileStatus(profile);
  const [exporting, setExporting] = useState<false | 'json' | 'csv'>(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [sharedCare, setSharedCare] = useState(false);

  useEffect(() => {
    if (!user?.uid) return;
    return onSnapshot(
      doc(db(), `users/${user.uid}/settings/careConsent`),
      (s) =>
        setSharedCare(
          Object.values((s.data() ?? {}) as Record<string, { allowed?: boolean } | unknown>).some(
            (v) => !!v && typeof v === 'object' && (v as { allowed?: boolean }).allowed === true,
          ),
        ),
      () => setSharedCare(false),
    );
  }, [user?.uid]);

  const download = (blob: Blob, ext: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fitme-data-${new Date().toISOString().slice(0, 10)}.${ext}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const doExport = async (format: 'json' | 'csv') => {
    setExporting(format);
    try {
      const data = await exportDataObject();
      if (format === 'json') download(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), 'json');
      else {
        const { exportToCsv } = await import('../../data/offboarding');
        download(new Blob(['\uFEFF' + exportToCsv(data)], { type: 'text/csv;charset=utf-8' }), 'csv');
      }
      toast(t('settings.exported'));
    } catch (e) {
      toast(t(isServerUnavailable(e) ? 'common.serverUnavailable' : 'common.error'), 'error');
    } finally {
      setExporting(false);
    }
  };

  const doDelete = async () => {
    setDeleting(true);
    setDeleteError(null);
    try {
      const r = await deleteAccount();
      toast(t(r.authDeleted ? 'settings.deleted' : 'settings.deletedDataOnly'));
    } catch (e) {
      setDeleteError(t(authErrorKey(e)));
      setDeleting(false);
    }
  };

  const sections = [
    ['account', t('settings.account')],
    ['profile', t('settings.profile')],
    ['preferences', t('settings.preferences')],
    ['reminders', t('settings.notifications')],
    ['privacy', t('settings.privacy')],
    ...(features.deviceSync ? ([['devices', t('devices.sectionTitle')]] as const) : []),
    ['help-entry', t('help.title')],
    ['theme', t('settings.theme')],
  ] as const;

  React.useEffect(() => {
    if (!hash) return;
    document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [hash]);

  return (
    <div className="xl:grid xl:grid-cols-[minmax(180px,240px)_minmax(0,1fr)] xl:items-start xl:gap-8">
      {/* Desktop: clean customer section menu */}
      <nav aria-label={t('settings.title')} className="sticky top-24 hidden flex-col gap-1 xl:flex">
        <h1 className="mb-3 text-display text-ink">{t('settings.title')}</h1>
        {sections.map(([id, label]) => (
          <a
            key={id}
            href={`#${id}`}
            className={cn(
              'flex min-h-11 items-center rounded-button px-3 text-body transition-colors hover:bg-raised',
              hash === `#${id}` ? 'bg-primary-subtle font-semibold text-primary-text' : 'text-ink',
            )}
          >
            {label}
          </a>
        ))}
      </nav>
      <div className="stagger flex max-w-3xl flex-col gap-4 scroll-mt-24">
        <h1 className="text-display text-ink xl:hidden">{t('settings.title')}</h1>

        {/* 1. Account */}
        <Card id="account" className="flex scroll-mt-24 flex-col gap-3">
          <CardHeader title={t('settings.account')} icon={<User className="h-5 w-5" strokeWidth={1.75} />} />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-body font-semibold text-ink">
                {isGuestUser(user) ? t('settings.guestAccount') : t('settings.signedInAs', { who: user.email ?? user.phoneNumber ?? '' })}
              </p>
              {isGuestUser(user) && (
                <p id="settings-contact-email" className="truncate text-caption text-muted">
                  {profile.contactEmail ? `${t('settings.contactEmail')}: ${profile.contactEmail}` : t('settings.contactEmailNone')}
                </p>
              )}
              {!freeLaunch && policyLoaded && (
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <Badge tone={plan === 'free' ? 'neutral' : 'primary'}>{t('plans.currentPlan', { plan: t(`plans.${plan}`) })}</Badge>
                  {plan !== 'pro' && (
                    <Button id="settings-upgrade" size="sm" onClick={() => navigate('/plans')}>
                      {t('plans.upgrade')}
                    </Button>
                  )}
                  {plan !== 'free' && (
                    <Button id="settings-manage-plan" size="sm" variant="secondary" onClick={() => navigate('/plans')}>
                      {t('plans.manage')}
                    </Button>
                  )}
                </div>
              )}
            </div>
            <Button
              variant="secondary"
              size="sm"
              icon={<LogOut className="h-4 w-4 rtl:-scale-x-100" strokeWidth={1.75} />}
              onClick={() => requestSignOut()}
            >
              {t('settings.signOut')}
            </Button>
          </div>
          <VerifyEmailBanner />
          {isGuestUser(user) && <GuestCreateAccount />}
          {!isGuestUser(user) && !hasPhone(user) && <LinkNumberCard />}
          <AccessStageCard />
        </Card>

        {/* 2. Profile */}
        <Card id="profile" className="flex scroll-mt-24 flex-col gap-3">
          <div className="flex items-center gap-3">
            <ProfilePhoto />
            <div className="min-w-0 flex-1">
              <p className="truncate text-title text-ink">{profile.name || t('settings.guestName')}</p>
              <p className="text-small text-muted">{t('settings.profile')}</p>
            </div>
            <Button size="sm" variant="secondary" icon={<User className="h-4 w-4" strokeWidth={1.75} />} onClick={() => setEditing(true)}>
              {t('settings.editProfile')}
            </Button>
          </div>
          {status.missing.length > 0 && (
            <div id="profile-status" className="flex flex-col gap-2 rounded-input bg-raised p-3">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-body font-semibold text-ink">{t('profileStatus.title', { percent: status.percent })}</p>
                <span className="text-caption text-muted tabular-nums">
                  {t('profileStatus.count', { done: PROFILE_ITEMS.length - status.missing.length, total: PROFILE_ITEMS.length })}
                </span>
              </div>
              <ProgressBar value={status.percent} max={100} label={t('profileStatus.title', { percent: status.percent })} />
              <p className="text-small text-muted">{t(status.personalTargets ? 'profileStatus.bodyPersonal' : 'profileStatus.bodyGeneral')}</p>
              <p className="text-small text-ink">
                {t('profileStatus.missing')} {status.missing.map((k) => t(`profileStatus.item.${k}`)).join(', ')}
              </p>
              <div>
                <Button id="profile-complete" size="sm" onClick={() => setEditing(true)}>
                  {t('profileStatus.action')}
                </Button>
              </div>
            </div>
          )}
        </Card>

        {/* 3. Preferences */}
        <Card id="preferences" className="flex scroll-mt-24 flex-col gap-4">
          <CardHeader title={t('settings.preferences')} />
          <LanguagePicker onChange={(l) => void updateProfileFields({ language: l })} />
          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1.5 text-small font-medium text-ink">{t('settings.units')}</legend>
            <div className="grid grid-cols-3 gap-2">
              <Select
                aria-label={t('settings.heightUnit')}
                label={t('settings.heightUnit')}
                value={prefs.height}
                onChange={(e) => void updateProfileFields({ heightUnit: e.target.value as UserProfile['heightUnit'] })}
              >
                {(['cm', 'ftin'] as const).map((u) => (
                  <option key={u} value={u}>
                    {t(`units.${u}`)}
                  </option>
                ))}
              </Select>
              <Select
                aria-label={t('settings.weightUnit')}
                label={t('settings.weightUnit')}
                value={prefs.weight}
                onChange={(e) => void updateProfileFields({ weightUnit: e.target.value as UserProfile['weightUnit'] })}
              >
                {(['kg', 'lb', 'stlb'] as const).map((u) => (
                  <option key={u} value={u}>
                    {t(`units.${u}`)}
                  </option>
                ))}
              </Select>
              <Select
                aria-label={t('settings.volumeUnit')}
                label={t('settings.volumeUnit')}
                value={prefs.volume}
                onChange={(e) => void updateProfileFields({ volumeUnit: e.target.value as UserProfile['volumeUnit'] })}
              >
                {(['ml', 'l', 'floz', 'cup'] as const).map((u) => (
                  <option key={u} value={u}>
                    {t(`units.${u}`)}
                  </option>
                ))}
              </Select>
            </div>
          </fieldset>
          <CountryField
            value={profile.country}
            onChange={(c) => {
              const u = defaultUnitPrefs(c);
              void updateProfileFields({
                country: c,
                currency: currencyForCountry(c),
                weekStart: weekStartForCountry(c),
                region: '',
                regionCode: '',
                heightUnit: u.height,
                weightUnit: u.weight,
                volumeUnit: u.volume,
              });
              toast(t('settings.countryChanged'));
            }}
          />
          <dl className="grid grid-cols-2 gap-2 text-small">
            <div>
              <dt className="text-muted">{t('settings.currency')}</dt>
              <dd className="text-ink">{profile.currency}</dd>
            </div>
            <div>
              <dt className="text-muted">{t('settings.timezone')}</dt>
              <dd className="truncate text-ink">{profile.timezone}</dd>
            </div>
          </dl>
          <StepTargetField profile={profile} />
        </Card>

        {/* 4. Notifications */}
        {features.reminders && <ReminderSettingsCard />}

        {/* 5. Privacy and Data */}
        <Card id="privacy" className="flex scroll-mt-24 flex-col gap-3">
          <CardHeader title={t('settings.privacy')} icon={<ShieldCheck className="h-5 w-5" strokeWidth={1.75} />} />
          <p className="text-small text-ink">{t('settings.privacyIntro')}</p>
          <div className="flex flex-col gap-2 rounded-input bg-raised p-3">
            <p className="flex items-start gap-2 text-small text-ink">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-primary-text" strokeWidth={1.75} aria-hidden />
              <span>{t('yourData.onlyYou')}</span>
            </p>
            <p id="your-data-sharing" className="flex items-start gap-2 text-small text-ink">
              <Eye className="mt-0.5 h-4 w-4 shrink-0 text-primary-text" strokeWidth={1.75} aria-hidden />
              <span>{sharedCare ? t('yourData.sharedOn') : t('yourData.sharedOff')}</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-input border border-line p-3">
            <p className="min-w-0 flex-1 text-small text-muted">{t('settings.accessHint')}</p>
            {isNative() && (
              <Button id="manage-app-access" size="sm" variant="secondary" onClick={() => void openSystemSettings()}>
                {t('settings.accessManage')}
              </Button>
            )}
          </div>
          <p className="text-small text-muted">{t('settings.exportHint')}</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <Button
              id="export-json"
              className="min-w-0"
              variant="secondary"
              loading={exporting === 'json'}
              disabled={!!exporting}
              icon={<Download className="h-[18px] w-[18px]" strokeWidth={1.75} />}
              onClick={() => void doExport('json')}
            >
              {exporting === 'json' ? t('settings.exporting') : t('settings.export')}
            </Button>
            <Button
              id="export-csv"
              className="min-w-0"
              variant="secondary"
              loading={exporting === 'csv'}
              disabled={!!exporting}
              icon={<FileSpreadsheet className="h-[18px] w-[18px]" strokeWidth={1.75} />}
              onClick={() => void doExport('csv')}
            >
              {exporting === 'csv' ? t('settings.exporting') : t('settings.exportCsv')}
            </Button>
          </div>
          <a
            href={isNative() ? `${SITE_ORIGIN}/privacy` : '/privacy'}
            {...(isNative() ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
            className="inline-flex min-h-11 items-center text-small font-semibold text-primary-text hover:underline"
          >
            {t('settings.privacyPage')}
          </a>
          <Button
            variant="destructive"
            icon={<Trash2 className="h-[18px] w-[18px]" strokeWidth={1.75} />}
            onClick={() => setConfirmOpen(true)}
          >
            {t('settings.deleteAccount')}
          </Button>
        </Card>
        <CareTeamCard />

        {/* 6. Connected Health Data */}
        {features.deviceSync && <ConnectedDevices />}

        {/* 7. Help and Support */}
        <SupportCards />
        {features.testimonials && (
          <Card id="stories-entry" className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-body font-semibold text-ink">{t('stories.entryTitle')}</p>
              <p className="text-small text-muted">{t('stories.entryBody')}</p>
            </div>
            <Button size="sm" variant="secondary" onClick={() => navigate('/stories')}>
              {t('stories.open')}
            </Button>
          </Card>
        )}

        {/* 8. Theme — positioned toward the bottom of Settings */}
        <Card id="theme" className="flex scroll-mt-24 flex-col gap-3">
          <CardHeader title={t('settings.theme')} subtitle={t('settings.themeBody')} icon={<Palette className="h-5 w-5" strokeWidth={1.75} />} />
          <Tabs<VisualTheme>
            ariaLabel={t('settings.theme')}
            value={theme}
            onChange={setTheme}
            items={[
              { id: 'light', label: t('settings.themeLight') },
              { id: 'dark', label: t('settings.themeDark') },
              { id: 'system', label: t('settings.themeSystemLabel') },
            ]}
          />
        </Card>

        <Card id="about" tone="subtle" className="scroll-mt-24">
          <p className="text-small text-ink">{t('common.disclaimer')}</p>
          <p className="mt-2 text-caption text-muted">{t('settings.version', { v: import.meta.env.VITE_APP_VERSION ?? '0.1.0' })}</p>
        </Card>

        <Sheet
          open={confirmOpen}
          onClose={() => !deleting && setConfirmOpen(false)}
          closeLabel={t('common.close')}
          title={t('settings.deleteTitle')}
          footer={
            <Button
              variant="destructive"
              fullWidth
              loading={deleting}
              disabled={confirmText.trim().toUpperCase() !== t('settings.deleteConfirmWord').toUpperCase()}
              onClick={() => void doDelete()}
            >
              {deleting ? t('settings.deleting') : t('settings.deleteAccount')}
            </Button>
          }
        >
          <div className="flex flex-col gap-3">
            <p className="text-body text-ink">{t('settings.deleteBody')}</p>
            <Input
              label={t('settings.deleteConfirmLabel')}
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              autoComplete="off"
            />
            {deleteError && (
              <p role="alert" className="text-small text-danger-text">
                {deleteError}
              </p>
            )}
          </div>
        </Sheet>

        {editing && <EditProfileSheet profile={profile} onClose={() => setEditing(false)} />}
      </div>
    </div>
  );
}

function StepTargetField({ profile }: { profile: UserProfile }) {
  const { t } = useTranslation();
  const [v, setV] = useState<number | ''>(profile.stepTarget ?? 8000);
  return (
    <form
      className="grid grid-cols-[1fr_auto] items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (typeof v !== 'number' || v < 1000 || v > 50000) return;
        void updateProfileFields({ stepTarget: Math.round(v) });
        toast(t('settings.targetsUpdated'));
      }}
    >
      <Input
        label={t('settings.stepTarget')}
        inputMode="numeric"
        value={v}
        error={typeof v === 'number' && (v < 1000 || v > 50000) ? t('errors.number', { min: 1000, max: 50000 }) : undefined}
        onChange={(e) => setV(e.target.value === '' ? '' : Number(e.target.value))}
      />
      <Button type="submit" variant="secondary">
        {t('common.save')}
      </Button>
    </form>
  );
}

function EditProfileSheet({ profile, onClose }: { profile: UserProfile; onClose: () => void }) {
  const { t } = useTranslation();
  const prefs = unitPrefsOf(profile);
  const todayIso = localDate(Date.now(), profile.timezone);
  const [f, setF] = useState({
    name: profile.name,
    dob: dobFromIso(profile.birthDate ?? (profile.birthYear ? `${profile.birthYear}-01-01` : null)),
    sex: profile.sex ?? ('female' as const),
    heightCm: (profile.heightCm ?? '') as number | '',
    weightKg: (profile.weightKg ?? '') as number | '',
    targetWeightKg: (profile.targetWeightKg ?? '') as number | '',
    heightUnit: prefs.height,
    weightUnit: prefs.weight,
    goals: (profile.goals as GoalId[] | undefined) ?? [legacyGoal(profile.goal)],
    primaryGoal: ((profile.primaryGoal as GoalId | undefined) ?? legacyGoal(profile.goal)) as GoalId | null,
    activity: profile.activity,
    dietType: profile.dietType,
    allergies: profile.allergies ?? [],
    restrictions: profile.restrictions ?? [],
    region: profile.region ? { name: profile.region, code: profile.regionCode ?? '' } : null,
    city: profile.city ?? '',
  });
  const up = (p: Partial<typeof f>) => setF((s) => ({ ...s, ...p }));
  const dobIso = dobToIso(f.dob);
  const dobErr = dobError(f.dob, todayIso);
  let targets: UserProfile['targets'] | null = null;
  if (!dobErr && dobIso && typeof f.heightCm === 'number' && typeof f.weightKg === 'number' && f.primaryGoal) {
    try {
      targets = calculateTargets({
        sex: f.sex,
        ageYears: ageOn(dobIso, todayIso),
        heightCm: f.heightCm,
        weightKg: f.weightKg,
        activity: f.activity,
        goal: calorieGoalFor(f.primaryGoal),
      });
    } catch {
      targets = null;
    }
  }
  const bmiNow =
    typeof f.heightCm === 'number' && typeof f.weightKg === 'number' && f.heightCm >= 100 && f.weightKg >= 25
      ? bmiOf(f.weightKg, f.heightCm)
      : null;
  const target = f.targetWeightKg === '' ? f.weightKg : f.targetWeightKg;
  const valid = !!targets && f.name.trim().length > 0 && typeof target === 'number' && target >= 25 && target <= 350 && f.goals.length > 0;
  return (
    <Sheet
      open
      onClose={onClose}
      closeLabel={t('common.close')}
      title={t('settings.editProfile')}
      footer={
        <Button
          id="profile-save"
          fullWidth
          disabled={!valid}
          onClick={() => {
            if (!targets || !dobIso || !f.primaryGoal) return;
            void updateProfileFields({
              name: f.name.trim(),
              birthDate: dobIso,
              birthYear: Number(dobIso.slice(0, 4)),
              sex: f.sex,
              heightCm: f.heightCm as number,
              weightKg: f.weightKg as number,
              targetWeightKg: target as number,
              heightUnit: f.heightUnit,
              weightUnit: f.weightUnit,
              goals: f.goals,
              primaryGoal: f.primaryGoal,
              goal: calorieGoalFor(f.primaryGoal),
              activity: f.activity,
              dietType: f.dietType,
              allergies: f.allergies,
              restrictions: f.restrictions,
              region: f.region?.name ?? '',
              regionCode: f.region?.code ?? '',
              city: f.city.trim(),
              targets,
              targetsSource: 'personal',
              waterTargetMl: targets.waterMl,
            });
            toast(t('settings.targetsUpdated'));
            onClose();
          }}
        >
          {targets ? t('settings.saveWithTargets', { kcal: targets.calories }) : t('common.save')}
        </Button>
      }
    >
      <div className="flex flex-col gap-5">
        <Input
          label={t('onboarding.name')}
          value={f.name}
          error={!f.name.trim() ? t('onboarding.errors.name') : undefined}
          onChange={(e) => up({ name: e.target.value })}
        />
        <DobPicker value={f.dob} onChange={(dob) => up({ dob })} todayIso={todayIso} showError />
        <div className="grid grid-cols-2 gap-2">
          <Choice selected={f.sex === 'female'} onSelect={() => up({ sex: 'female' })} title={t('onboarding.female')} />
          <Choice selected={f.sex === 'male'} onSelect={() => up({ sex: 'male' })} title={t('onboarding.male')} />
        </div>
        <MeasureInput
          kind="height"
          label={t('onboarding.height')}
          valueMetric={f.heightCm}
          unit={f.heightUnit}
          onUnitChange={(u) => up({ heightUnit: u as HeightUnit })}
          onChange={(v) => up({ heightCm: v })}
          error={typeof f.heightCm !== 'number' || f.heightCm < 100 || f.heightCm > 250 ? t('onboarding.errors.height') : undefined}
        />
        <MeasureInput
          kind="weight"
          label={t('onboarding.weight')}
          valueMetric={f.weightKg}
          unit={f.weightUnit}
          onUnitChange={(u) => up({ weightUnit: u as WeightUnit })}
          onChange={(v) => up({ weightKg: v })}
          error={typeof f.weightKg !== 'number' || f.weightKg < 25 || f.weightKg > 350 ? t('onboarding.errors.weight') : undefined}
        />
        <h3 className="text-title text-ink">{t('onboarding.goalTitle')}</h3>
        <GoalPicker
          selected={f.goals}
          primary={f.primaryGoal}
          onChange={(goals, primaryGoal) => up({ goals, primaryGoal })}
          bmi={bmiNow}
          age={dobIso && !dobErr ? ageOn(dobIso, todayIso) : null}
          activity={f.activity}
        />
        <MeasureInput
          kind="weight"
          label={t('onboarding.targetWeight')}
          valueMetric={target}
          unit={f.weightUnit}
          onUnitChange={(u) => up({ weightUnit: u as WeightUnit })}
          onChange={(v) => up({ targetWeightKg: v })}
        />
        <Select
          label={t('onboarding.activityTitle')}
          value={f.activity}
          onChange={(e) => up({ activity: e.target.value as ActivityLevel })}
        >
          {ACTIVITIES.map((a) => (
            <option key={a} value={a}>
              {t(`activity.${a}`)}
            </option>
          ))}
        </Select>
        <Select
          label={t('onboarding.diet')}
          value={f.dietType}
          onChange={(e) => up({ dietType: e.target.value as UserProfile['dietType'] })}
        >
          {(['vegetarian', 'non_vegetarian', 'eggetarian', 'vegan', 'pescatarian'] as const).map((d) => (
            <option key={d} value={d}>
              {t(`diet.${d}`)}
            </option>
          ))}
        </Select>
        <AllergyField values={f.allergies} onChange={(allergies) => up({ allergies })} />
        <RestrictionField values={f.restrictions} onChange={(restrictions) => up({ restrictions })} />
        <RegionField country={profile.country} value={f.region} onChange={(region) => up({ region })} />
        <Input
          label={`${t('location.city')} (${t('common.optional')})`}
          value={f.city}
          maxLength={80}
          onChange={(e) => up({ city: e.target.value })}
        />
        {targets && (
          <p className="rounded-input bg-sage p-3 text-small text-ink tabular-nums">
            {targets.calories} {t('common.kcal')} · {t('onboarding.protein')} {targets.proteinG} {t('common.g')} · {t('onboarding.carbs')}{' '}
            {targets.carbsG} {t('common.g')} · {t('onboarding.fat')} {targets.fatG} {t('common.g')}
          </p>
        )}
      </div>
    </Sheet>
  );
}

/** Older profiles stored one calculator goal; map it to the new goal ids. */
function legacyGoal(g: UserProfile['goal']): GoalId {
  if (g === 'wellness') return 'improve_energy';
  if (g === 'eating_habits') return 'eat_healthier';
  return g as GoalId;
}
