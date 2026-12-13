import { useRef, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Eye, EyeOff, Mail, Phone, UserPlus } from 'lucide-react';
import { Button, Card, CardHeader, Input, toast } from '../../components/ui';
import { authErrorKey, createAccountWithEmail, isAlreadyInUse, startPhoneSignIn, type PhoneVerification } from '../../data/auth';
import { reportError } from '../../lib/errors';
import { DEFAULT_DIAL, toE164, validNational } from '../../domain/phone';
import { DialNumberField } from './DialNumberField';

type Mode = 'choose' | 'email' | 'phone';

/**
 * Settings, guest accounts only: turn the guest profile into a real account with an email and password or a phone
 * number. The guest's sign-in is linked, so the UID and every record stay; nothing is copied or merged. An email or
 * number that already has a FitMe account is refused with a clear message, and the guest keeps their data.
 */
export default function GuestCreateAccount() {
  const { t } = useTranslation();
  const [mode, setMode] = useState<Mode>('choose');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [phone, setPhone] = useState('');
  const [dial, setDial] = useState(DEFAULT_DIAL);
  const [phoneError, setPhoneError] = useState<string | undefined>();
  const e164 = toE164(dial, phone);
  const [code, setCode] = useState('');
  const [verification, setVerification] = useState<PhoneVerification | null>(null);
  const [resendSec, setResendSec] = useState(0);

  useEffect(() => {
    if (resendSec <= 0) return;
    const id = setTimeout(() => setResendSec((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(id);
  }, [resendSec]);

  // Bumped by Back: a code send still running is ignored when it finishes.
  const gen = useRef(0);
  const run = async (key: string, fn: () => Promise<unknown>) => {
    const mine = ++gen.current;
    setBusy(key);
    setError(null);
    try {
      await fn();
    } catch (e) {
      if (mine !== gen.current) return;
      if (isAlreadyInUse(e)) setError(t(mode === 'phone' ? 'createAccount.phoneInUse' : 'createAccount.emailInUse'));
      else {
        const k = authErrorKey(e);
        if (k !== 'auth.errors.cancelled') reportError(e, `auth.link.${key}`);
        setError(t(k));
      }
    } finally {
      if (mine === gen.current) setBusy(null);
    }
  };

  const phoneOk = () => {
    if (validNational(dial, phone)) return true;
    setPhoneError(t(dial === '+91' ? 'auth.errors.invalidPhoneIndia' : 'auth.errors.invalidPhoneLocal'));
    return false;
  };
  const sendCode = () =>
    phoneOk() &&
    run('phone', async () => {
      verification?.cancel();
      const sent = gen.current;
      const v = await startPhoneSignIn(e164, 'link-recaptcha', { link: true });
      if (sent !== gen.current) return v.cancel();
      setVerification(v);
      setResendSec(30);
    });

  const back = () => {
    gen.current++;
    verification?.cancel();
    setVerification(null);
    setCode('');
    setError(null);
    setBusy(null);
    setMode('choose');
  };

  return (
    <Card id="guest-create-account" className="flex scroll-mt-24 flex-col gap-3">
      <CardHeader title={t('createAccount.title')} />
      <p className="text-small text-ink">{t('createAccount.body')}</p>

      {mode === 'choose' && (
        <div className="flex flex-wrap gap-2">
          <Button id="create-account-email" size="sm" icon={<Mail className="h-4 w-4" strokeWidth={1.75} />} onClick={() => setMode('email')}>
            {t('createAccount.withEmail')}
          </Button>
          <Button id="create-account-phone" size="sm" variant="secondary" icon={<Phone className="h-4 w-4" strokeWidth={1.75} />} onClick={() => setMode('phone')}>
            {t('createAccount.withPhone')}
          </Button>
        </div>
      )}

      {mode === 'email' && (
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void run('email', async () => {
              await createAccountWithEmail(email, password);
              toast(t('createAccount.doneEmail', { email: email.trim() }), 'success');
            });
          }}
        >
          <Input label={t('auth.emailLabel')} type="email" inputMode="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <div className="relative">
            <Input
              label={t('auth.passwordLabel')}
              hint={t('auth.errors.weakPassword')}
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button
              type="button"
              aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
              onClick={() => setShowPassword((v) => !v)}
              className="absolute right-2.5 top-[34px] flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:text-ink"
            >
              {showPassword ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button id="create-account-email-submit" type="submit" size="sm" icon={<UserPlus className="h-4 w-4" strokeWidth={1.75} />} loading={busy === 'email'}>
              {t('createAccount.submit')}
            </Button>
            <Button size="sm" variant="ghost" onClick={back} disabled={busy === 'email'}>
              {t('common.back')}
            </Button>
          </div>
        </form>
      )}

      {mode === 'phone' && (
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!verification) void sendCode();
            else
              void run('code', async () => {
                await verification.confirm(code.trim());
                toast(t('createAccount.donePhone'), 'success');
              });
          }}
        >
          <DialNumberField
            dial={dial}
            onDial={(d) => { setDial(d); setPhoneError(undefined); }}
            value={phone}
            onChange={(v) => { setPhone(v); setPhoneError(undefined); }}
            disabled={!!verification || busy === 'phone'}
            error={phoneError}
          />
          {verification && (
            <>
              <p className="text-small text-muted">{t('auth.codeSent', { phone: e164 })}</p>
              <Input label={t('auth.codeLabel')} inputMode="numeric" autoComplete="one-time-code" maxLength={6} required value={code} onChange={(e) => setCode(e.target.value)} />
            </>
          )}
          <div className="flex flex-wrap gap-2">
            <Button id="create-account-phone-submit" type="submit" size="sm" loading={busy === 'phone' || busy === 'code'} disabled={!!busy && busy !== 'phone' && busy !== 'code'}>
              {verification ? t('auth.verify') : t('auth.sendCode')}
            </Button>
            {verification && (
              <Button size="sm" variant="ghost" disabled={resendSec > 0 || !!busy} onClick={() => void sendCode()}>
                {resendSec > 0 ? t('auth.resendWait', { sec: resendSec }) : t('auth.resendCode')}
              </Button>
            )}
            <Button size="sm" variant="ghost" onClick={back}>
              {t('common.back')}
            </Button>
          </div>
          <div id="link-recaptcha" />
        </form>
      )}

      {error && (
        <p role="alert" className="text-small text-danger-text">
          {error}
        </p>
      )}
    </Card>
  );
}
