import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, X } from 'lucide-react';
import { Button, IconButton } from '../../components/ui';
import { useSession } from '../../data/session';
import { isGuestUser } from '../../data/auth';
import { screenshotMode } from '../../lib/screenshotMode';

const KEY = 'fit_me_guest_prompt_hidden_until';
/** "Later" hides the prompt for this long; then it comes back until the guest adds a phone number or email. */
export const GUEST_PROMPT_SNOOZE_MS = 3 * 24 * 3600 * 1000;

const hiddenUntil = (uid: string) => {
  try {
    return Number(localStorage.getItem(`${KEY}:${uid}`)) || 0;
  } catch {
    return 0;
  }
};

/**
 * Existing guests only (new guest sign-ups closed in December 2026): asks them to add a phone number or email so they
 * keep their data and can sign in on any device. Their data stays as it is. "Later" snoozes it for three days.
 */
export function GuestUpgradePrompt() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const user = useSession((s) => s.user);
  useSession((s) => s.authRev); // disappears as soon as the guest links a phone number or email
  const [now] = useState(() => Date.now());
  const [snoozed, setSnoozed] = useState(() => (user ? hiddenUntil(user.uid) > now : false));
  if (!user || !isGuestUser(user) || snoozed || screenshotMode) return null;
  const later = () => {
    try {
      localStorage.setItem(`${KEY}:${user.uid}`, String(Date.now() + GUEST_PROMPT_SNOOZE_MS));
    } catch {
      /* private mode: hidden for this visit only */
    }
    setSnoozed(true);
  };
  return (
    <section
      id="guest-upgrade-prompt"
      aria-labelledby="guest-upgrade-title"
      className="card-enter flex items-start gap-3 rounded-card border border-card-border bg-primary-subtle p-4 md:col-span-12"
    >
      <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary-text" strokeWidth={1.75} aria-hidden />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <p id="guest-upgrade-title" className="text-small font-semibold text-ink">
          {t('guestPrompt.title')}
        </p>
        <p className="text-small text-ink">{t('guestPrompt.body')}</p>
        <div className="flex flex-wrap gap-2">
          <Button id="guest-upgrade-go" size="sm" onClick={() => navigate('/settings#guest-create-account')}>
            {t('guestPrompt.action')}
          </Button>
          <Button id="guest-upgrade-later" size="sm" variant="ghost" onClick={later}>
            {t('guestPrompt.later')}
          </Button>
        </div>
      </div>
      <IconButton label={t('common.close')} onClick={later}>
        <X className="h-4 w-4" strokeWidth={1.75} />
      </IconButton>
    </section>
  );
}
