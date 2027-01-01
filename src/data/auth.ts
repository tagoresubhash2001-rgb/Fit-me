import {
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  browserPopupRedirectResolver,
  GoogleAuthProvider,
  linkWithCredential,
  type AuthCredential,
  type User,
  OAuthProvider,
  signInWithCredential,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  verifyPasswordResetCode,
  confirmPasswordReset,
  applyActionCode,
  sendEmailVerification,
  EmailAuthProvider,
  linkWithPhoneNumber,
  signOut as fbSignOut,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  PhoneAuthProvider,
  updateProfile,
  type ConfirmationResult,
} from 'firebase/auth';
import { doc, onSnapshot, setDoc, serverTimestamp } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { auth, db, functions, flushPendingWrites, markLocalDataForClearing } from '../lib/firebase';
import { writeFailed } from './records';
import { isNative, platform } from '../lib/platform';
import { CapabilityTimeoutError, singleFlight, withTimeout } from '../lib/capabilities';
import { reportError } from '../lib/errors';
import { useSession } from './session';
import { closeSharedListeners } from './useRecords';
import { resetFoodHistory } from './foodHistory';
import { effectivePlan } from '../domain/plans';
import { combinedPlan, stageAt } from '../domain/access';
import { bestTier, EMPTY_POLICY, grantPlan, policyPlan } from '../domain/policy';
import type { UserProfile } from '../domain/models';
import { hasVerifiedIdentity } from '../domain/verification';

let profileUnsub: (() => void) | null = null;
let entUnsub: (() => void) | null = null;
let accessUnsub: (() => void) | null = null;
let grantUnsub: (() => void) | null = null;
let policyUnsub: (() => void) | null = null;
let stageTimer: ReturnType<typeof setTimeout> | null = null;

/** Recomputes the usable plan, and again the moment the current free stage ends. */
function recomputePlan() {
  const { subscriptionPlan, access, grant, policy, profile, set } = useSession.getState();
  const now = Date.now();
  const info = stageAt(access, now);
  const basePlan = bestTier(combinedPlan(subscriptionPlan, info.plan), grantPlan(grant, now));
  set({ basePlan, plan: policyPlan(policy, basePlan, profile?.country) });
  if (stageTimer) clearTimeout(stageTimer);
  stageTimer = null;
  const next = Math.min(
    info.endsAtMs ?? Infinity,
    useSession.getState().entitlement?.expiresAt ?? Infinity,
    grant?.expiresAtMs ?? Infinity,
  );
  if (Number.isFinite(next) && next > now) stageTimer = setTimeout(recomputePlan, Math.min(next - now + 1000, 2 ** 31 - 1));
}

const tsMs = (v: unknown) =>
  v && typeof (v as { toMillis?: unknown }).toMillis === 'function' ? (v as { toMillis(): number }).toMillis() : 0;

/** Starts listening to auth, the user's profile document and their entitlement. Call once at startup. */
/** Web: finish a redirect sign-in (used when the browser blocked the popup). */
let redirectChecked = false;
let lastRedirectError: unknown = null;
export function consumeRedirectError(): unknown {
  const err = lastRedirectError;
  lastRedirectError = null;
  return err;
}
export function completeRedirectSignIn(): Promise<void> {
  if (isNative() || redirectChecked) return Promise.resolve();
  redirectChecked = true;
  return withTimeout(getRedirectResult(auth(), browserPopupRedirectResolver), 10000, 'auth_redirect_result').then(
    () => undefined,
    (e) => {
      if (!(e instanceof CapabilityTimeoutError)) lastRedirectError = e;
      reportError(e, 'auth.redirect');
    },
  );
}

export function watchSession() {
  const set = useSession.getState().set;
  void completeRedirectSignIn();

  return onAuthStateChanged(auth(), (user) => {
    profileUnsub?.();
    entUnsub?.();
    accessUnsub?.();
    grantUnsub?.();
    profileUnsub = entUnsub = accessUnsub = grantUnsub = null;
    if (stageTimer) clearTimeout(stageTimer);
    set({
      user,
      authReady: true,
      profile: null,
      profileReady: !user,
      plan: 'free',
      basePlan: 'free',
      subscriptionPlan: 'free',
      access: null,
      accessPending: false,
      grant: null,
      entitlement: null,
    });
    if (!user) return;
    // Access policy (Free Launch Mode, feature tiers): started after sign-in so the sign-in screen stays light;
    // the zod schema loads on demand.
    policyUnsub ??= onSnapshot(
      doc(db(), 'appConfig/policy'),
      (snap) =>
        void import('../domain/policySchema').then(({ AccessPolicy }) => {
          const parsed = snap.exists() ? AccessPolicy.safeParse(snap.data()) : null;
          set({ policy: parsed?.success ? parsed.data : EMPTY_POLICY, policyLoaded: snap.exists() });
          recomputePlan();
        }),
      () => {
        policyUnsub = null;
      },
    );
    grantUnsub = onSnapshot(
      doc(db(), `grants/${user.uid}`),
      (snap) => {
        const d = snap.data();
        set({
          grant:
            d && (d.plan === 'premium' || d.plan === 'pro')
              ? { plan: d.plan, expiresAtMs: typeof d.expiresAtMs === 'number' ? d.expiresAtMs : null }
              : null,
        });
        recomputePlan();
      },
      () => undefined,
    );
    let requested = false;
    accessUnsub = onSnapshot(
      doc(db(), `access/${user.uid}`),
      (snap) => {
        const d = snap.data();
        if (!d) {
          // Accounts from before the free stages, or the sign-up trigger has not run yet: ask the server once.
          if (!requested && !snap.metadata.fromCache) {
            requested = true;
            void httpsCallable(functions(), 'getAccess')({}).catch(() => undefined);
          }
          return;
        }
        // Guests and unverified sign-ups have no free stages until the account is verified (server rule). Once this
        // account has a verified email, phone, Google or Apple sign-in, ask the server once to start them. The user
        // object is read live here: refreshVerification() reloads it in place and asks the server itself.
        const pending = d.pendingIdentity === true;
        if (pending && hasVerifiedIdentity(user) && !requested && !snap.metadata.fromCache) {
          requested = true;
          void httpsCallable(functions(), 'getAccess')({}).catch(() => undefined);
        }
        set({
          accessPending: pending,
          access: {
            createdAtMs: tsMs(d.createdAt),
            welcomeEndsAtMs: tsMs(d.welcomeEndsAt),
            trialEndsAtMs: tsMs(d.trialEndsAt),
            welcomePlan: d.welcomePlan,
            trialPlan: d.trialPlan,
            eligible: d.eligible === true,
            configVersion: Number(d.configVersion ?? 1),
          },
        });
        recomputePlan();
      },
      () => undefined,
    );
    profileUnsub = onSnapshot(
      doc(db(), `users/${user.uid}`),
      (snap) => {
        const data = snap.data() as UserProfile | undefined;
        set({ profile: data && data.targets ? data : null, profileReady: true });
        recomputePlan(); // country decides Free Launch Mode and per-country feature tiers
      },
      () => set({ profileReady: true }),
    );
    entUnsub = onSnapshot(
      doc(db(), `entitlements/${user.uid}`),
      (snap) => {
        const d = snap.data();
        const ms = (v: unknown) =>
          v && typeof (v as { toMillis?: unknown }).toMillis === 'function' ? (v as { toMillis(): number }).toMillis() : null;
        const entitlement =
          d && (d.plan === 'premium' || d.plan === 'pro')
            ? {
                plan: d.plan,
                status: d.status ?? 'active',
                period: d.period ?? null,
                source: d.source ?? 'admin',
                expiresAt: ms(d.expiresAt),
                trialEndsAt: ms(d.trialEndsAt),
                willRenew: !!d.willRenew,
                trialUsed: !!d.trialUsed,
              }
            : null;
        set({ subscriptionPlan: effectivePlan(d as never, Date.now()), entitlement });
        recomputePlan();
      },
      () => {
        set({ subscriptionPlan: 'free', entitlement: null });
        recomputePlan();
      },
    );
  });
}

/**
 * The native sign-in plugin, wrapped in an object. Never return a Capacitor plugin itself from an async function or a
 * promise: the plugin answers every property, "then" included, so JavaScript takes it for a promise and waits forever
 * (this froze Google, phone and sign-out on Android until December 2026).
 */
async function nativeAuth() {
  const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication');
  return { FA: FirebaseAuthentication };
}

/**
 * Account linking: when an email already has an account with another sign-in method, Firebase refuses the new method
 * (auth/account-exists-with-different-credential). The new credential is kept for this visit; once the user signs in
 * the first way, it is linked to the same account, so both methods open the same data from then on.
 */
let pendingLink: AuthCredential | null = null;
function keepPendingLink(e: unknown, from: 'google' | 'apple') {
  if ((e as { code?: string })?.code !== 'auth/account-exists-with-different-credential') return;
  pendingLink = from === 'google' ? GoogleAuthProvider.credentialFromError(e as never) : OAuthProvider.credentialFromError(e as never);
}
async function withLinking<T extends { user?: User } | null>(p: Promise<T>, from: 'google' | 'apple' | null): Promise<T> {
  try {
    const r = await p;
    const pending = pendingLink;
    if (r?.user && pending) {
      pendingLink = null;
      await linkWithCredential(r.user, pending).catch(() => undefined);
    }
    return r;
  } catch (e) {
    if (from) keepPendingLink(e, from);
    throw e;
  }
}
/** True while a second sign-in method is waiting to be linked (the sign-in screen explains what to do). */
export const hasPendingLink = () => pendingLink !== null;

/**
 * Each Google attempt has a number; cancelGoogleSignIn() (the Cancel link, or the user choosing another way to sign
 * in) moves it on, so a late answer from the Google sheet is ignored and can never sign in over another choice.
 */
let googleAttempt = 0;
const cancelled = () => Object.assign(new Error('auth/cancelled'), { code: 'auth/cancelled' });
export function cancelGoogleSignIn() {
  googleAttempt++;
}

/** The user closed the Google sheet or account picker (not a failure to retry another way). */
export const isUserCancel = (e: unknown) => {
  const code = String((e as { code?: string })?.code ?? '');
  const msg = String((e as Error)?.message ?? '');
  return code === 'auth/cancelled' || /cancel/i.test(msg) || /(^|\D)12501(\D|$)/.test(msg);
};

/** How long Android's Google sheet (Credential Manager) may take before the classic account picker is used. */
export const GOOGLE_SHEET_TIMEOUT_MS = 20000;

export async function signInWithGoogle() {
  const attempt = ++googleAttempt;
  const stillCurrent = () => {
    if (attempt !== googleAttempt) throw cancelled();
  };
  if (isNative()) {
    const { FA } = await nativeAuth();
    let r: Awaited<ReturnType<typeof FA.signInWithGoogle>>;
    try {
      // Android's Google sheet (Credential Manager).
      r = await withTimeout(FA.signInWithGoogle({ skipNativeAuth: true }), GOOGLE_SHEET_TIMEOUT_MS, 'auth_google_native');
    } catch (e) {
      stillCurrent();
      if (isUserCancel(e) || platform() !== 'android') throw e;
      reportError(e, 'auth.google.sheet');
      // No saved account, an old Google Play services, or no answer: the classic Google account picker instead.
      r = await withTimeout(FA.signInWithGoogle({ skipNativeAuth: true, useCredentialManager: false }), 90000, 'auth_google_native_picker');
    }
    stillCurrent();
    if (!r.credential?.idToken) throw cancelled();
    const result = await withLinking(
      withTimeout(
        signInWithCredential(auth(), GoogleAuthProvider.credential(r.credential.idToken, r.credential.accessToken)),
        20000,
        'auth_google_credential',
      ),
      'google',
    );
    return result;
  }
  return withLinking(popupOrRedirect(new GoogleAuthProvider()), 'google');
}

/** Popup first; bounded by timeout so COOP or stalled windows never keep the sign-in button spinning forever. */
async function popupOrRedirect(provider: GoogleAuthProvider | OAuthProvider) {
  try {
    return await withTimeout(signInWithPopup(auth(), provider, browserPopupRedirectResolver), 60000, 'auth_popup');
  } catch (e) {
    if (e instanceof CapabilityTimeoutError) throw Object.assign(new Error('auth/popup-blocked'), { code: 'auth/popup-blocked' });
    const code = (e as { code?: string })?.code ?? '';
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment' ||
      code === 'auth/web-storage-unsupported'
    ) {
      await signInWithRedirect(auth(), provider, browserPopupRedirectResolver);
      return null;
    }
    throw e;
  }
}

/**
 * Sign in with Apple: always on the iPhone app; on Android and the web only when the Apple Services ID is set up
 * for fit-me1 (VITE_APPLE_SIGN_IN=true). A button that cannot work is never shown (CLAUDE.md rule 1).
 */
export const appleSignInAvailable = () => (isNative() ? platform() === 'ios' : import.meta.env.VITE_APPLE_SIGN_IN === 'true');

export async function signInWithApple() {
  return singleFlight('auth_apple', async () => {
    if (isNative() && platform() === 'ios') {
      const { FA } = await nativeAuth();
      const r = await withTimeout(FA.signInWithApple({ skipNativeAuth: true }), 60000, 'auth_apple_native');
      if (!r.credential?.idToken) throw new Error('auth/cancelled');
      const cred = new OAuthProvider('apple.com').credential({ idToken: r.credential.idToken, rawNonce: r.credential.nonce });
      return withLinking(signInWithCredential(auth(), cred), 'apple');
    }
    const provider = new OAuthProvider('apple.com');
    provider.addScope('email');
    provider.addScope('name');
    return withLinking(popupOrRedirect(provider), 'apple');
  });
}

/**
 * Guest entry (owner decision Dec 2026): Firebase Anonymous Auth gives every guest a private UID that survives app
 * restarts (IndexedDB persistence on the web and in the Android WebView). Rules keep each guest's data to their UID.
 * Later the guest account can be upgraded with linkWithCredential (docs/FITME_AUTH_MIGRATION.md), keeping the data.
 */

/** True for a guest (anonymous) account: signing out would lose access to its data. */
export const isGuestUser = (u: Pick<User, 'isAnonymous'> | null | undefined) => !!u?.isAnonymous;

/**
 * Google sign-in is hidden from customers until it works on the website and the Android app
 * (docs/FITME_AUTH_MIGRATION.md). The code stays; the admin switch appConfig/features.googleSignIn, or the build
 * setting VITE_AUTH_GOOGLE_ENABLED=true, shows the button again.
 */
export const googleSignInEnabled = (featureOn: boolean) => featureOn || import.meta.env.VITE_AUTH_GOOGLE_ENABLED === 'true';

export const signInWithEmail = (email: string, password: string) =>
  withLinking(signInWithEmailAndPassword(auth(), email.trim(), password), null);

export async function signUpWithEmail(email: string, password: string, name?: string) {
  const cred = await createUserWithEmailAndPassword(auth(), email.trim(), password);
  if (name) {
    await updateProfile(cred.user, { displayName: name });
    bumpAuth();
  }
  // The free Pro week starts once the email is verified. A failed send never blocks sign-up: the banner can resend.
  void sendVerificationEmail().catch((e) => reportError(e, 'auth.verifyEmail.send'));
  return cred;
}

/** Where links in Firebase emails return to: the web app, also from the Android and iPhone apps. */
const emailReturnUrl = () =>
  isNative() || typeof window === 'undefined' ? 'https://fit-me1.web.app/app' : `${window.location.origin}/app`;

const VERIFY_SENT_KEY = 'fit_me_verify_sent';
/** When this device last sent a verification email for this account (ms), for the Resend cooldown. */
export function lastVerificationSentAt(uid: string): number | null {
  try {
    const v = Number(localStorage.getItem(`${VERIFY_SENT_KEY}:${uid}`));
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
}

/** Sends the "verify your email" message to the signed-in email account. */
export async function sendVerificationEmail(): Promise<void> {
  const user = auth().currentUser;
  if (!user?.email) throw Object.assign(new Error('auth/no-current-user'), { code: 'auth/no-current-user' });
  if (user.emailVerified) return;
  await withTimeout(sendEmailVerification(user, { url: emailReturnUrl(), handleCodeInApp: false }), 20000, 'auth_verify_email');
  try {
    localStorage.setItem(`${VERIFY_SENT_KEY}:${user.uid}`, String(Date.now()));
  } catch {
    /* private mode: the cooldown then lasts only while the screen is open */
  }
}

const bumpAuth = () => useSession.getState().set({ authRev: useSession.getState().authRev + 1 });

/**
 * Re-reads the signed-in account from Firebase (after the user opened the verification link, maybe in another app),
 * refreshes the ID token so its email_verified claim is current, and when the account now counts as verified asks
 * the server to start the free stages. No sign-out needed. Returns whether the account is verified.
 */
export async function refreshVerification(): Promise<boolean> {
  const user = auth().currentUser;
  if (!user) return false;
  await withTimeout(user.reload(), 15000, 'auth_reload');
  const verified = hasVerifiedIdentity(user);
  if (verified) {
    await withTimeout(user.getIdToken(true), 15000, 'auth_refresh_token');
    if (useSession.getState().accessPending) await httpsCallable(functions(), 'getAccess')({});
  }
  bumpAuth();
  return verified;
}

/**
 * Guest to account (owner decision Dec 2026): links an email and password to the guest's sign-in, so the UID and
 * every record stay the same. Never merges into another account: if the email already has one, Firebase refuses
 * (auth/email-already-in-use or auth/credential-already-in-use) and the guest keeps their data.
 */
export async function createAccountWithEmail(email: string, password: string) {
  const user = auth().currentUser;
  if (!user?.isAnonymous) throw Object.assign(new Error('auth/provider-already-linked'), { code: 'auth/provider-already-linked' });
  const clean = email.trim();
  if (!EMAIL_RE.test(clean)) throw Object.assign(new Error('auth/invalid-email'), { code: 'auth/invalid-email' });
  const cred = await withTimeout(linkWithCredential(user, EmailAuthProvider.credential(clean, password)), 20000, 'auth_link_email');
  bumpAuth();
  void sendVerificationEmail().catch((e) => reportError(e, 'auth.verifyEmail.send'));
  return cred;
}

/** True when linking failed because the email or phone already belongs to another FitMe account. */
export const isAlreadyInUse = (e: unknown) =>
  ['auth/email-already-in-use', 'auth/credential-already-in-use', 'auth/account-exists-with-different-credential'].includes(
    (e as { code?: string })?.code ?? '',
  );

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_E164_RE = /^\+[1-9]\d{6,14}$/;

export function resetPassword(email: string) {
  const clean = email.trim();
  if (!EMAIL_RE.test(clean)) return Promise.reject(Object.assign(new Error('auth/invalid-email'), { code: 'auth/invalid-email' }));
  return withTimeout(sendPasswordResetEmail(auth(), clean, { url: emailReturnUrl(), handleCodeInApp: false }), 20000, 'auth_reset_email');
}

export const verifyResetCode = (oobCode: string) => withTimeout(verifyPasswordResetCode(auth(), oobCode), 15000, 'auth_verify_reset');
export const confirmResetPassword = (oobCode: string, newPassword: string) =>
  withTimeout(confirmPasswordReset(auth(), oobCode, newPassword), 15000, 'auth_confirm_reset');
export const applyEmailActionCode = (oobCode: string) => withTimeout(applyActionCode(auth(), oobCode), 15000, 'auth_apply_action');

/** True when the account already signs in with a mobile number. */
export const hasPhone = (u: Pick<User, 'phoneNumber' | 'providerData'> | null | undefined) =>
  !!u && (!!u.phoneNumber || u.providerData.some((p) => p.providerId === 'phone'));

export interface PhoneVerification {
  confirm: (code: string) => Promise<unknown>;
  cancel: () => void;
}

let phoneAttempt = 0;
let activePhoneReject: ((e: unknown) => void) | null = null;

/**
 * Cancels any in-flight native or web phone OTP request (e.g. user tapped Cancel or Back).
 * Bumps phoneAttempt so late callbacks are ignored and rejects any pending attempt immediately.
 */
export function cancelPhoneSignIn() {
  phoneAttempt++;
  const rej = activePhoneReject;
  activePhoneReject = null;
  rej?.(cancelled());
}

/** Sends an SMS code. On web, an invisible reCAPTCHA is attached to `recaptchaContainerId` with bounded timeout and error recovery. */
export async function startPhoneSignIn(
  phoneE164: string,
  recaptchaContainerId: string,
  opts: { link?: boolean } = {},
): Promise<PhoneVerification> {
  const attempt = ++phoneAttempt;
  const stillCurrent = () => {
    if (attempt !== phoneAttempt) throw cancelled();
  };
  // Link instead of signing in (same UID and data): a guest creating an account, or a Google / email account adding
  // a verified mobile number. An account that already has a number is refused.
  const linkTo = opts.link ? auth().currentUser : null;
  if (opts.link && (!linkTo || hasPhone(linkTo)))
    throw Object.assign(new Error('auth/provider-already-linked'), { code: 'auth/provider-already-linked' });
  const afterLink = async <T>(p: Promise<T>) => {
    const r = await p;
    if (linkTo) {
      bumpAuth();
      void refreshVerification().catch((e) => reportError(e, 'auth.link.phone.access'));
    }
    return r;
  };
  const cleanPhone = phoneE164.replace(/[\s()-]/g, '').trim();
  if (!PHONE_E164_RE.test(cleanPhone)) throw Object.assign(new Error('auth/invalid-phone-number'), { code: 'auth/invalid-phone-number' });

  if (isNative()) {
    const { FA } = await nativeAuth();
    stillCurrent();
    let codeSentSub: { remove(): Promise<void> } | null = null;
    let failedSub: { remove(): Promise<void> } | null = null;
    let completedSub: { remove(): Promise<void> } | null = null;
    let rejectPending: ((e: unknown) => void) | null = null;
    let settled = false;
    const trackSub = (p: Promise<{ remove(): Promise<void> }>, assign: (h: { remove(): Promise<void> }) => void) => {
      void p.then((h) => {
        if (settled || attempt !== phoneAttempt) void h.remove();
        else assign(h);
      });
    };
    try {
      const verificationId = await withTimeout(
        new Promise<string>((resolve, reject) => {
          rejectPending = reject;
          activePhoneReject = reject;
          trackSub(
            FA.addListener('phoneCodeSent', (e) => {
              if (attempt !== phoneAttempt) reject(cancelled());
              else resolve(e.verificationId);
            }),
            (h) => {
              codeSentSub = h;
            },
          );
          trackSub(
            FA.addListener('phoneVerificationFailed', (e) =>
              reject(Object.assign(new Error(e.message), { code: e.code ?? 'auth/phone-failed' })),
            ),
            (h) => {
              failedSub = h;
            },
          );
          // Instant verification (Play services checks the number without an SMS) gives no code, and with
          // skipNativeAuth no usable credential either: send the code the web way instead (below).
          trackSub(
            FA.addListener('phoneVerificationCompleted', (e) => {
              if (attempt !== phoneAttempt) reject(cancelled());
              else if (!e.verificationCode) reject(Object.assign(new Error('auth/phone-auto-verified'), { code: 'auth/phone-auto-verified' }));
            }),
            (h) => {
              completedSub = h;
            },
          );
          FA.signInWithPhoneNumber({ phoneNumber: cleanPhone, skipNativeAuth: true }).catch(reject);
        }),
        45000,
        'auth_phone_start',
      );
      stillCurrent();
      return {
        confirm: (code) => {
          const cred = PhoneAuthProvider.credential(verificationId, code);
          return afterLink(linkTo ? linkWithCredential(linkTo, cred) : signInWithCredential(auth(), cred));
        },
        cancel: () => {
          cancelPhoneSignIn();
          rejectPending?.(cancelled());
        },
      };
    } catch (e) {
      if ((e as { code?: string })?.code !== 'auth/phone-auto-verified' || attempt !== phoneAttempt) throw e;
      return webPhoneStart(cleanPhone, recaptchaContainerId, linkTo, afterLink, stillCurrent);
    } finally {
      settled = true;
      if (activePhoneReject === rejectPending) activePhoneReject = null;
      void codeSentSub?.remove();
      void failedSub?.remove();
      void completedSub?.remove();
    }
  }

  return webPhoneStart(cleanPhone, recaptchaContainerId, linkTo, afterLink, stillCurrent);
}

/** Web phone sign-in with an invisible reCAPTCHA (also Android's fallback after instant verification). */
async function webPhoneStart(
  cleanPhone: string,
  recaptchaContainerId: string,
  linkTo: User | null,
  afterLink: <T>(p: Promise<T>) => Promise<T>,
  stillCurrent: () => void,
): Promise<PhoneVerification> {
  // Each attempt gets its own box inside the container, so a late or cancelled attempt that cleans up after itself
  // never removes the widget of a newer one (December 2026).
  const host = document.getElementById(recaptchaContainerId);
  let own: HTMLElement | null = null;
  if (host) {
    host.replaceChildren();
    own = document.createElement('div');
    host.appendChild(own);
  }

  let rejectWidget!: (e: unknown) => void;
  const widgetFailed = new Promise<never>((_, reject) => {
    rejectWidget = reject;
  });
  activePhoneReject = rejectWidget;

  const verifier = new RecaptchaVerifier(auth(), own ?? recaptchaContainerId, {
    size: 'invisible',
    'expired-callback': () => rejectWidget(Object.assign(new Error('auth/captcha-check-failed'), { code: 'auth/captcha-check-failed' })),
    'error-callback': () => rejectWidget(Object.assign(new Error('auth/captcha-check-failed'), { code: 'auth/captcha-check-failed' })),
  });
  const clearVerifier = () => {
    if (activePhoneReject === rejectWidget) activePhoneReject = null;
    try {
      verifier.clear();
    } catch {
      /* ignore */
    }
    if (own) own.remove();
    else document.getElementById(recaptchaContainerId)?.replaceChildren();
  };

  try {
    await withTimeout(verifier.render(), 15000, 'recaptcha_render');
    stillCurrent();
    const result: ConfirmationResult = await withTimeout(
      Promise.race([
        linkTo ? linkWithPhoneNumber(linkTo, cleanPhone, verifier) : signInWithPhoneNumber(auth(), cleanPhone, verifier),
        widgetFailed,
      ]),
      60000,
      'phone_send_code',
    );
    stillCurrent();
    if (activePhoneReject === rejectWidget) activePhoneReject = null;
    return {
      confirm: async (code) => {
        try {
          return await afterLink(withTimeout(result.confirm(code), 20000, 'phone_verify_code'));
        } finally {
          clearVerifier();
        }
      },
      cancel: () => {
        rejectWidget(Object.assign(new Error('auth/cancelled'), { code: 'auth/cancelled' }));
        clearVerifier();
      },
    };
  } catch (e) {
    clearVerifier();
    if (e instanceof CapabilityTimeoutError) throw Object.assign(new Error('auth/captcha-timeout'), { code: 'auth/captcha-timeout' });
    throw e;
  }
}

export async function signOut() {
  // Stop live listeners first so none of them fires a permission error after the user is gone.
  closeSharedListeners();
  resetFoodHistory();
  // Give writes made just before (still queued) a moment to reach the server while the user is still signed in.
  await flushPendingWrites();
  if (isNative()) {
    try {
      await withTimeout((await nativeAuth()).FA.signOut(), 5000, 'auth_native_sign_out');
    } catch {
      /* native session may not exist */
    }
  }
  await fbSignOut(auth());
  // Remove this user's offline copy of their data from the device (audit S7): the next start deletes it, and the
  // app restarts now so that happens at once.
  markLocalDataForClearing();
  if (import.meta.env.MODE !== 'test') window.location.reload();
}

/**
 * Deletes every piece of the user's data, then signs out locally. The server function is used when it can be
 * reached; otherwise the app deletes everything the Security Rules let the owner delete (src/data/offboarding.ts)
 * and then the sign-in account itself.
 */
export async function deleteAccount(): Promise<{ via: 'server' | 'app'; authDeleted: boolean }> {
  try {
    await httpsCallable(functions(), 'deleteAccount')({});
    await signOut().catch(() => undefined);
    return { via: 'server', authDeleted: true };
  } catch (e) {
    if (!isServerUnavailable(e)) throw e;
  }
  const user = auth().currentUser;
  if (!user) throw Object.assign(new Error('auth/no-user'), { code: 'auth/no-current-user' });
  if (typeof navigator !== 'undefined' && navigator.onLine === false)
    throw Object.assign(new Error('offline'), { code: 'auth/network-request-failed' });
  closeSharedListeners();
  resetFoodHistory();
  const { deleteOwnData } = await import('./offboarding');
  await deleteOwnData(user.uid);
  let authDeleted = true;
  try {
    const { deleteUser } = await import('firebase/auth');
    await deleteUser(user);
  } catch (e) {
    // A long-lived sign-in may need a fresh one before the account itself can go. The data is already deleted; the
    // empty guest account is removed by the server clean-up of inactive guests.
    authDeleted = false;
    reportError(e, 'deleteAccount.app');
  }
  markLocalDataForClearing();
  if (authDeleted) {
    if (import.meta.env.MODE !== 'test') window.location.reload();
  } else await signOut().catch(() => undefined);
  return { via: 'app', authDeleted };
}

/** The user's data as JSON (server export when available, otherwise collected by the app with owner-only reads). */
export async function exportData(): Promise<Blob> {
  return new Blob([JSON.stringify(await exportDataObject(), null, 2)], { type: 'application/json' });
}
export async function exportDataObject(): Promise<import('./offboarding').ExportData> {
  try {
    const res = await httpsCallable(functions(), 'exportData')({});
    return res.data as import('./offboarding').ExportData;
  } catch (e) {
    if (!isServerUnavailable(e)) throw e;
  }
  const user = auth().currentUser;
  if (!user) throw Object.assign(new Error('auth/no-user'), { code: 'auth/no-current-user' });
  const { collectExport } = await import('./offboarding');
  return collectExport(user.uid);
}
export async function saveProfile(profile: UserProfile, isNew: boolean) {
  const uid = useSession.getState().user!.uid;
  await setDoc(
    doc(db(), `users/${uid}`),
    { ...profile, uid, updatedAt: serverTimestamp(), ...(isNew ? { createdAt: serverTimestamp(), onboardedAt: serverTimestamp() } : {}) },
    { merge: true },
  );
}

/** Consent record from onboarding (users/{uid}/settings/consents): what was accepted, which text version, and when. */
export const CONSENT_VERSION = '2026-12';
export async function saveConsent(c: { health: boolean; privacy: boolean }) {
  const uid = useSession.getState().user!.uid;
  await setDoc(
    doc(db(), `users/${uid}/settings/consents`),
    { uid, health: c.health, privacy: c.privacy, version: CONSENT_VERSION, acceptedAt: serverTimestamp(), updatedAt: serverTimestamp() },
    { merge: true },
  );
}

export async function updateProfileFields(patch: Partial<UserProfile>) {
  const uid = useSession.getState().user!.uid;
  setDoc(doc(db(), `users/${uid}`), { ...patch, uid, updatedAt: serverTimestamp() }, { merge: true }).catch(writeFailed('profile'));
}

/** True when a Cloud Function cannot be reached or is not deployed (the rest of the app keeps working). */
export function isServerUnavailable(e: unknown): boolean {
  const code = (e as { code?: string })?.code ?? '';
  return [
    'functions/unavailable',
    'functions/not-found',
    'functions/internal',
    'functions/deadline-exceeded',
    'functions/unknown',
  ].includes(code);
}

export function authErrorKey(e: unknown): string {
  if (isServerUnavailable(e)) return 'common.serverUnavailable';
  if (e instanceof CapabilityTimeoutError)
    return e.operation.startsWith('auth_google') ? 'auth.errors.googleTimeout' : 'auth.errors.network';
  const raw = (e as { code?: string; message?: string })?.code ?? (e as Error)?.message ?? '';
  // Native plugin messages (Android Google Sign-In): cancelled, and status 10 = app fingerprint not registered.
  const msg = String((e as Error)?.message ?? '');
  if (/cancel/i.test(msg) && !/^auth\//.test(raw)) return 'auth.errors.cancelled';
  if (/(^|\D)10:|DEVELOPER_ERROR|No credentials available/i.test(msg)) return 'auth.errors.googleSetup';
  // Android's native Firebase errors arrive as ERROR_TOO_MANY_REQUESTS etc.: same meaning as the web codes.
  const code = /^ERROR_[A-Z_]+$/.test(raw) ? `auth/${raw.slice(6).toLowerCase().replace(/_/g, '-')}` : raw;
  // SMS to a country that is not allowed in Firebase (Authentication > Settings > SMS region policy).
  if (/region (is )?(not )?enabled|SMS unable to be sent|region.*not allowed/i.test(msg)) return 'auth.errors.smsRegion';
  if (/quota/i.test(msg) && /sms|phone/i.test(msg)) return 'auth.errors.smsQuota';
  const map: Record<string, string> = {
    'auth/invalid-email': 'auth.errors.invalidEmail',
    'auth/invalid-credential': 'auth.errors.wrongCredentials',
    'auth/wrong-password': 'auth.errors.wrongCredentials',
    'auth/user-not-found': 'auth.errors.wrongCredentials',
    'auth/email-already-in-use': 'auth.errors.emailInUse',
    'auth/credential-already-in-use': 'auth.errors.credentialInUse',
    'auth/provider-already-linked': 'auth.errors.alreadyLinked',
    'auth/weak-password': 'auth.errors.weakPassword',
    'auth/popup-closed-by-user': 'auth.errors.cancelled',
    'auth/cancelled': 'auth.errors.cancelled',
    'auth/invalid-phone-number': 'auth.errors.invalidPhone',
    'auth/invalid-verification-code': 'auth.errors.invalidCode',
    'auth/too-many-requests': 'auth.errors.tooMany',
    'auth/network-request-failed': 'auth.errors.network',
    'auth/requires-recent-login': 'auth.errors.recentLogin',
    'auth/user-token-expired': 'auth.errors.sessionExpired',
    'auth/expired-action-code': 'auth.errors.actionExpired',
    'auth/invalid-action-code': 'auth.errors.actionInvalid',
    'auth/captcha-timeout': 'auth.errors.captchaTimeout',
    'auth/timeout': 'auth.errors.network',
    'auth/configuration-not-found': 'auth.notConfigured',
    'auth/operation-not-allowed': 'auth.notConfigured',
    'auth/unauthorized-domain': 'auth.notConfigured',
    'auth/invalid-api-key': 'auth.notConfigured',
    'auth/app-not-authorized': 'auth.errors.googleSetup',
    'auth/popup-blocked': 'auth.errors.popupBlocked',
    'auth/cancelled-popup-request': 'auth.errors.cancelled',
    'auth/user-cancelled': 'auth.errors.cancelled',
    'auth/account-exists-with-different-credential': 'auth.errors.otherMethod',
    'auth/user-disabled': 'auth.errors.disabled',
    'auth/missing-phone-number': 'auth.errors.invalidPhone',
    'auth/code-expired': 'auth.errors.codeExpired',
    'auth/quota-exceeded': 'auth.errors.smsQuota',
    'auth/missing-client-identifier': 'auth.errors.captchaFailed',
    'auth/invalid-app-credential': 'auth.errors.captchaFailed',
    'auth/missing-app-credential': 'auth.errors.captchaFailed',
    'auth/session-expired': 'auth.errors.codeExpired',
    'auth/invalid-verification-id': 'auth.errors.codeExpired',
    'auth/phone-number-already-exists': 'auth.errors.credentialInUse',
    'auth/captcha-check-failed': 'auth.errors.captchaFailed',
    'auth/internal-error': 'auth.errors.generic',
    // Guest sign-in switched off in the Firebase project (Authentication > Sign-in method > Anonymous).
    'auth/admin-restricted-operation': 'auth.errors.guestUnavailable',
  };
  return map[code] ?? 'auth.errors.generic';
}
