import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MailCheck, X } from 'lucide-react';
import { Button, IconButton } from '../../components/ui';
import { useFreeLaunch, useSession } from '../../data/session';
import { authErrorKey, lastVerificationSentAt, refreshVerification, sendVerificationEmail } from '../../data/auth';
import { cooldownLeftSec, needsEmailVerification } from '../../domain/verification';
import { reportError } from '../../lib/errors';
import { screenshotMode } from '../../lib/screenshotMode';

const DISMISS_KEY = 'fit_me_verify_banner_hidden';
const AUTO_CHECK_MS = 30_000;

const dismissed = (uid: string) => {
  try {
    return sessionStorage.getItem(`${DISMISS_KEY}:${uid}`) === '1';
  } catch {
    return false;
  }
};

/**
 * "Verify your email to unlock your free Pro week": shown to email-and-password accounts whose free stages wait for
 * a verified email. Resend (with a cooldown), and "I've verified", which re-reads the account and starts the free
 * week without signing out. Hidden for the rest of the visit when closed; it comes back next time.
 */
function VerifyEmailBannerInner() {
  const { t } = useTranslation();
  const user = useSession((s) => s.user);
  const accessPending = useSession((s) => s.accessPending);
  useSession((s) => s.authRev); // re-render when the account changes in place (verified, linked)
  const [hidden, setHidden] = useState(() => (user ? dismissed(user.uid) : false));
  const [busy, setBusy] = useState<'send' | 'check' | null>(null);
  const [message, setMessage] = useState<{ tone: 'info' | 'error'; text: string } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [sentAt, setSentAt] = useState<number | null>(() => (user ? lastVerificationSentAt(user.uid) : null));
  const lastAuto = useRef(0);
  const [done, setDone] = useState(false);

  const freeLaunch = useFreeLaunch();
  const show = needsEmailVerification(user, accessPending) && !freeLaunch;
  const wait = cooldownLeftSec(sentAt, now);

  useEffect(() => {
    if (wait <= 0) return;
    const id = setTimeout(() => setNow(Date.now()), 1000);
    return () => clearTimeout(id);
  }, [wait, now]);

  // When the user comes back from their email app, check quietly whether the link was opened.
  const autoCheck = useCallback(() => {
    if (Date.now() - lastAuto.current < AUTO_CHECK_MS) return;
    lastAuto.current = Date.now();
    void refreshVerification().catch(() => undefined);
  }, []);
  useEffect(() => {
    if (!show) return;
    const onVisible = () => {
      if (document.visibilityState === 'visible') autoCheck();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, [show, autoCheck]);

  if (done && user && !hidden)
    return (
      <section id="verify-email-done" role="status" className="card-enter flex items-start gap-3 rounded-card border border-card-border bg-primary-subtle p-4 md:col-span-12">
        <MailCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary-text" strokeWidth={1.75} aria-hidden />
        <p className="min-w-0 flex-1 text-small text-ink">{t('verifyEmail.done')}</p>
        <IconButton label={t('common.close')} onClick={() => setHidden(true)}>
          <X className="h-4 w-4" strokeWidth={1.75} />
        </IconButton>
      </section>
    );
  if (!user || !show || hidden) return null;

  const resend = async () => {
    setBusy('send');
    setMessage(null);
    try {
      await sendVerificationEmail();
      setSentAt(Date.now());
      setNow(Date.now());
      setMessage({ tone: 'info', text: t('verifyEmail.sent', { email: user.email ?? '' }) });
    } catch (e) {
      const code = (e as { code?: string })?.code ?? '';
      if (code === 'auth/too-many-requests') {
        // Firebase's own limit: start the cooldown here too so the button does not invite more taps.
        setSentAt(Date.now());
        setNow(Date.now());
      } else reportError(e, 'auth.verifyEmail.resend');
      setMessage({ tone: 'error', text: t(code === 'auth/too-many-requests' ? 'verifyEmail.tooMany' : authErrorKey(e)) });
    } finally {
      setBusy(null);
    }
  };

  const check = async () => {
    setBusy('check');
    setMessage(null);
    try {
      const ok = await refreshVerification();
      if (ok) setDone(true);
      else setMessage({ tone: 'error', text: t('verifyEmail.notYet', { email: user.email ?? '' }) });
    } catch (e) {
      reportError(e, 'auth.verifyEmail.check');
      setMessage({ tone: 'error', text: t(authErrorKey(e)) });
    } finally {
      setBusy(null);
    }
  };

  return (
    <section
      id="verify-email-banner"
      aria-label={t('verifyEmail.title')}
      className="card-enter flex flex-col gap-2 rounded-card border border-card-border bg-primary-subtle p-4 md:col-span-12"
    >
      <div className="flex items-start gap-3">
        <MailCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary-text" strokeWidth={1.75} aria-hidden />
        <div className="min-w-0 flex-1">
          <h2 className="text-body font-semibold text-ink">{t('verifyEmail.title')}</h2>
          <p className="text-small text-ink">{t('verifyEmail.body', { email: user.email ?? '' })}</p>
        </div>
        <IconButton
          label={t('common.close')}
          onClick={() => {
            setHidden(true);
            try {
              sessionStorage.setItem(`${DISMISS_KEY}:${user.uid}`, '1');
            } catch {
              /* ignore */
            }
          }}
        >
          <X className="h-4 w-4" strokeWidth={1.75} />
        </IconButton>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button id="verify-email-check" size="sm" loading={busy === 'check'} disabled={!!busy} onClick={() => void check()}>
          {t('verifyEmail.check')}
        </Button>
        <Button id="verify-email-resend" size="sm" variant="secondary" loading={busy === 'send'} disabled={!!busy || wait > 0} onClick={() => void resend()}>
          {wait > 0 ? t('verifyEmail.resendWait', { sec: wait }) : t('verifyEmail.resend')}
        </Button>
      </div>
      {message && (
        <p role={message.tone === 'error' ? 'alert' : 'status'} className={message.tone === 'error' ? 'text-small text-danger-text' : 'text-small text-primary-text'}>
          {message.text}
        </p>
      )}
    </section>
  );
}

/** Dev screenshot mode (src/lib/screenshotMode.ts) shows no account prompts. */
export const VerifyEmailBanner = () => (screenshotMode ? null : <VerifyEmailBannerInner />);
