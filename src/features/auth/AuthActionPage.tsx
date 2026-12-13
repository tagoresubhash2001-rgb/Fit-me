import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, AlertCircle, Eye, EyeOff } from 'lucide-react';
import { BrandLogo, Button, Card, Input } from '../../components/ui';
import { applyEmailActionCode, authErrorKey, confirmResetPassword, refreshVerification, resetPassword, verifyResetCode } from '../../data/auth';

type Stage = 'checking' | 'resetForm' | 'resetDone' | 'verifyDone' | 'recoverDone' | 'invalid';

/**
 * Single-use Firebase Auth email action handler (/auth/action). Handles password reset links,
 * email verification, and email recovery with clear recovery if a link expired or was already used.
 */
export default function AuthActionPage() {
  const { t } = useTranslation();
  const params = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '');
  const mode = params.get('mode') ?? '';
  const oobCode = params.get('oobCode') ?? '';

  const [stage, setStage] = useState<Stage>('checking');
  const [accountEmail, setAccountEmail] = useState('');
  const [expiredReason, setExpiredReason] = useState(true);
  const [password, setPassword] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resendEmail, setResendEmail] = useState('');
  const [resendInfo, setResendInfo] = useState<string | null>(null);

  const handledRef = useRef<string | null>(null);

  useEffect(() => {
    if (!oobCode || (mode !== 'resetPassword' && mode !== 'verifyEmail' && mode !== 'recoverEmail')) {
      setExpiredReason(false);
      setStage('invalid');
      return;
    }
    const sig = `${mode}:${oobCode}`;
    if (handledRef.current === sig) return;
    handledRef.current = sig;

    if (mode === 'resetPassword') {
      void verifyResetCode(oobCode)
        .then((email) => {
          setAccountEmail(email);
          setResendEmail(email);
          setStage('resetForm');
        })
        .catch(() => {
          setExpiredReason(true);
          setStage('invalid');
        });
      return;
    }
    void applyEmailActionCode(oobCode)
      .then(() => {
        setStage(mode === 'verifyEmail' ? 'verifyDone' : 'recoverDone');
        // Signed in on this browser too: start the free stages now, without waiting for the app to notice.
        if (mode === 'verifyEmail') void refreshVerification().catch(() => undefined);
      })
      .catch(() => {
        setExpiredReason(true);
        setStage('invalid');
      });
  }, [mode, oobCode]);

  const submitReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError(t('auth.errors.weakPassword'));
      return;
    }
    if (password !== confirmPw) {
      setError(t('auth.action.mismatch'));
      return;
    }
    setBusy(true);
    try {
      await confirmResetPassword(oobCode, password);
      setStage('resetDone');
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/expired-action-code' || code === 'auth/invalid-action-code') {
        setExpiredReason(true);
        setStage('invalid');
      } else {
        setError(t(authErrorKey(err)));
      }
    } finally {
      setBusy(false);
    }
  };

  const requestNewReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResendInfo(null);
    setBusy(true);
    try {
      await resetPassword(resendEmail);
      setResendInfo(t('auth.resetSent', { email: resendEmail.trim() }));
    } catch (err) {
      setError(t(authErrorKey(err)));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-canvas px-4 pb-8 pt-[max(32px,env(safe-area-inset-top))]">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
        <div className="mb-6">
          <BrandLogo size={44} textClassName="text-display" />
        </div>

        <Card className="flex flex-col gap-4">
          {stage === 'checking' && <p className="py-6 text-center text-body text-muted">{t('auth.action.checking')}</p>}

          {stage === 'resetForm' && (
            <form className="flex flex-col gap-3" onSubmit={submitReset}>
              <h1 className="text-title text-ink">{t('auth.action.resetTitle')}</h1>
              <p className="text-small text-muted">{t('auth.action.resetSubtitle', { email: accountEmail })}</p>
              <div className="relative">
                <Input
                  label={t('auth.action.newPassword')}
                  type={showPw ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  aria-label={showPw ? t('auth.hidePassword') : t('auth.showPassword')}
                  onClick={() => setShowPw((v) => !v)}
                  className="absolute right-2.5 top-[34px] flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:text-ink"
                >
                  {showPw ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
                </button>
              </div>
              <Input
                label={t('auth.action.confirmPassword')}
                type={showPw ? 'text' : 'password'}
                autoComplete="new-password"
                required
                minLength={8}
                value={confirmPw}
                onChange={(e) => setConfirmPw(e.target.value)}
              />
              {error && (
                <p role="alert" className="text-small text-danger-text">
                  {error}
                </p>
              )}
              <Button id="auth-reset-submit" type="submit" fullWidth loading={busy}>
                {t('auth.action.submitReset')}
              </Button>
            </form>
          )}

          {(stage === 'resetDone' || stage === 'verifyDone' || stage === 'recoverDone') && (
            <div className="flex flex-col items-start gap-3">
              <CheckCircle2 className="h-8 w-8 text-primary-text" aria-hidden />
              <h1 className="text-title text-ink">
                {t(
                  stage === 'resetDone'
                    ? 'auth.action.resetSuccessTitle'
                    : stage === 'verifyDone'
                      ? 'auth.action.verifySuccessTitle'
                      : 'auth.action.recoverSuccessTitle',
                )}
              </h1>
              <p className="text-small text-muted">
                {t(
                  stage === 'resetDone'
                    ? 'auth.action.resetSuccessBody'
                    : stage === 'verifyDone'
                      ? 'auth.action.verifySuccessBody'
                      : 'auth.action.recoverSuccessBody',
                )}
              </p>
              <Button fullWidth onClick={() => window.location.assign('/app')}>
                {t('auth.action.backToSignIn')}
              </Button>
            </div>
          )}

          {stage === 'invalid' && (
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-2 text-danger-text">
                <AlertCircle className="h-5 w-5 shrink-0" aria-hidden />
                <h1 className="text-title text-ink">{t('auth.action.expiredTitle')}</h1>
              </div>
              <p className="text-small text-muted">{t(expiredReason ? 'auth.action.expiredBody' : 'auth.action.invalidBody')}</p>
              <form className="flex flex-col gap-3 pt-1" onSubmit={requestNewReset}>
                <Input
                  label={t('auth.emailLabel')}
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  required
                  value={resendEmail}
                  onChange={(e) => setResendEmail(e.target.value)}
                />
                {error && (
                  <p role="alert" className="text-small text-danger-text">
                    {error}
                  </p>
                )}
                {resendInfo && (
                  <p role="status" className="text-small text-primary-text">
                    {resendInfo}
                  </p>
                )}
                <Button type="submit" fullWidth loading={busy}>
                  {t('auth.action.requestNew')}
                </Button>
              </form>
              <Button variant="ghost" fullWidth onClick={() => window.location.assign('/app')}>
                {t('auth.action.backToSignIn')}
              </Button>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
