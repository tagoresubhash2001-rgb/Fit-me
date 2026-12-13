import { useRef, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Phone } from 'lucide-react';
import { Button, Card, CardHeader, Input, toast } from '../../components/ui';
import { authErrorKey, isAlreadyInUse, startPhoneSignIn, type PhoneVerification } from '../../data/auth';
import { reportError } from '../../lib/errors';
import { DEFAULT_DIAL, toE164, validNational } from '../../domain/phone';
import { DialNumberField } from './DialNumberField';

/**
 * Settings, Google / email accounts without a number: add a verified mobile number by SMS code, linked to the same
 * account (web: invisible reCAPTCHA; Android: native verification). Afterwards the person can also sign in with it.
 * A number that already belongs to another FitMe account is refused with a clear message.
 */
export default function LinkNumberCard() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<'phone' | 'code' | null>(null);
  const [error, setError] = useState<string | null>(null);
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

  // Bumped by Cancel / Change number: a code send still running is ignored when it finishes.
  const gen = useRef(0);
  const run = async (key: 'phone' | 'code', fn: () => Promise<unknown>) => {
    const mine = ++gen.current;
    setBusy(key);
    setError(null);
    try {
      await fn();
    } catch (e) {
      if (mine !== gen.current) return;
      if (isAlreadyInUse(e)) setError(t('addPhone.inUse'));
      else {
        const k = authErrorKey(e);
        if (k !== 'auth.errors.cancelled') reportError(e, `auth.addPhone.${key}`);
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
      const v = await startPhoneSignIn(e164, 'add-phone-recaptcha', { link: true });
      if (sent !== gen.current) return v.cancel();
      setVerification(v);
      setCode('');
      setResendSec(30);
    });

  const reset = () => {
    gen.current++;
    verification?.cancel();
    setVerification(null);
    setCode('');
    setError(null);
    setBusy(null);
  };

  return (
    <Card id="add-phone" className="flex scroll-mt-24 flex-col gap-3">
      <CardHeader title={t('addPhone.title')} icon={<Phone className="h-5 w-5" strokeWidth={1.75} />} />
      <p className="text-small text-ink">{t('addPhone.body')}</p>
      {!open ? (
        <div>
          <Button id="add-phone-open" size="sm" variant="secondary" onClick={() => setOpen(true)}>
            {t('addPhone.add')}
          </Button>
        </div>
      ) : (
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!verification) void sendCode();
            else
              void run('code', async () => {
                await verification.confirm(code.trim());
                toast(t('addPhone.done', { phone: phone.trim() }), 'success');
                setVerification(null);
                setOpen(false);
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
            <Button id="add-phone-submit" type="submit" size="sm" loading={busy !== null}>
              {verification ? t('auth.verify') : t('auth.sendCode')}
            </Button>
            {verification && (
              <>
                <Button size="sm" variant="ghost" disabled={resendSec > 0 || !!busy} onClick={() => void sendCode()}>
                  {resendSec > 0 ? t('auth.resendWait', { sec: resendSec }) : t('auth.resendCode')}
                </Button>
                <Button size="sm" variant="ghost" onClick={reset}>
                  {t('auth.changeNumber')}
                </Button>
              </>
            )}
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                reset();
                setOpen(false);
              }}
            >
              {t('common.cancel')}
            </Button>
          </div>
          <div id="add-phone-recaptcha" />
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
