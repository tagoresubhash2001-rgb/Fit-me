import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { z } from 'zod';
import { callableOptions, requireAuth } from '../lib/callable';
import { db, isEmulator } from '../lib/admin';
import { Coupon, PAID_PLANS, PERIODS, applyCoupon, hasAccess, marketFor, quote, trialEligible, type BillingEvent } from './billing';
import { cashfreeCreds, createOrder, fetchOrder, loadCashfreeSettings, makeOrderId, orderPaidFor } from './cashfree';
import { sendPush } from '../lib/push';
import { applyBillingEvent, loadBillingMode, loadPricing, readEntitlement, trialUsedAt } from './store';
import { ensureAccess } from '../account/access';

const DAY_MS = 86_400_000;
/** End of one billing period from `at` (calendar months, test mode). */
export function addPeriod(at: number, period: (typeof PERIODS)[number]): number {
  const d = new Date(at);
  d.setUTCMonth(d.getUTCMonth() + (period === 'monthly' ? 1 : period === 'quarterly' ? 3 : 12));
  return d.getTime();
}

const StartInput = z.object({ plan: z.enum(PAID_PLANS), period: z.enum(PERIODS) });

/**
 * Starts the 30-day free trial (PRD section 2). Until store and Cashfree accounts exist (mode "interest"),
 * or for accounts that are not billing testers, it records the user's interest and the app says payments
 * are launching soon. In "test" mode testers get a real server-side trial (source "test") so the whole
 * entitlement lifecycle can be exercised end to end. In the native apps the purchase goes through
 * RevenueCat and arrives here via the webhook instead.
 */
export const startTrial = onCall(callableOptions(), async (req) => {
  const uid = await requireAuth(req);
  const parsed = StartInput.safeParse(req.data);
  if (!parsed.success) throw new HttpsError('invalid-argument', 'bad_request');
  const { plan, period } = parsed.data;
  const mode = await loadBillingMode();
  const tester = isEmulator() || req.auth?.token.billingTester === true;

  if (mode === 'test' && tester) {
    const current = readEntitlement((await db().doc(`entitlements/${uid}`).get()).data());
    if (current && hasAccess(current, Date.now()) && current.status !== 'cancelled') throw new HttpsError('failed-precondition', 'already_subscribed');
    const at = Date.now();
    const access = await ensureAccess(uid).catch(() => null);
    if (access) {
      // The free stages are the account's free trial (owner rules): no second trial on top of them. Choosing a
      // plan during a stage keeps the free days; the first charge is the day the stage would have ended.
      const freeUntil = access.eligible ? access.trialEndsAtMs : 0;
      if (freeUntil > at) {
        const ent = await applyBillingEvent(uid, { type: 'trial_started', plan, period, at, trialDays: (freeUntil - at) / DAY_MS, source: 'test' });
        return { status: 'trialing' as const, trialEndsAt: ent?.trialEndsAt ?? freeUntil };
      }
      const ent = await applyBillingEvent(uid, { type: 'purchased', plan, period, at, periodEndsAt: addPeriod(at, period), source: 'test' });
      return { status: 'active' as const, trialEndsAt: null, expiresAt: ent?.expiresAt ?? null };
    }
    if (!trialEligible(await trialUsedAt(uid))) throw new HttpsError('failed-precondition', 'trial_used');
    const pricing = await loadPricing();
    const ent = await applyBillingEvent(uid, { type: 'trial_started', plan, period, at, trialDays: pricing.trialDays, source: 'test' });
    return { status: 'trialing' as const, trialEndsAt: ent?.trialEndsAt ?? null };
  }

  const profile = (await db().doc(`users/${uid}`).get()).data() ?? {};
  await db()
    .doc(`planInterest/${uid}`)
    .set({ uid, plan, period, currency: String(profile.currency ?? 'USD'), country: String(profile.country ?? 'US'), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  return { status: 'interest' as const };
});

const ManageInput = z.object({
  action: z.enum(['cancel', 'resume', 'change']),
  plan: z.enum(PAID_PLANS).optional(),
  period: z.enum(PERIODS).optional(),
});

const MANAGE_URLS: Record<string, string> = {
  appstore: 'https://apps.apple.com/account/subscriptions',
  playstore: 'https://play.google.com/store/account/subscriptions',
};

/** Manage / change plan / cancel. Store subscriptions are managed in the store; test ones here. */
export const manageSubscription = onCall(callableOptions(), async (req) => {
  const uid = await requireAuth(req);
  const parsed = ManageInput.safeParse(req.data);
  if (!parsed.success) throw new HttpsError('invalid-argument', 'bad_request');
  const current = readEntitlement((await db().doc(`entitlements/${uid}`).get()).data());
  if (!current || !hasAccess(current, Date.now())) throw new HttpsError('failed-precondition', 'no_subscription');
  if (MANAGE_URLS[current.source]) return { status: 'store' as const, manageUrl: MANAGE_URLS[current.source] };
  if (current.source !== 'test' && current.source !== 'cashfree') throw new HttpsError('failed-precondition', 'manage_unavailable');
  const { action, plan, period } = parsed.data;
  // Website plans are prepaid periods: cancelling stops renewal reminders; a change of plan is a new purchase.
  if (current.source === 'cashfree' && action === 'change') throw new HttpsError('failed-precondition', 'buy_on_website');
  const at = Date.now();
  const event: BillingEvent =
    action === 'cancel'
      ? { type: 'cancelled', at }
      : action === 'resume'
        ? { type: 'uncancelled', at }
        : { type: 'plan_changed', plan: plan ?? current.plan, period: period ?? current.period ?? 'monthly', at };
  const next = await applyBillingEvent(uid, event);
  return { status: next?.status ?? current.status };
});

const CashfreeCheckoutInput = z.object({
  plan: z.enum(PAID_PLANS),
  period: z.enum(PERIODS),
  returnUrl: z.string().max(500).nullish(),
  coupon: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{3,24}$/).nullish(),
});

/** Where Cashfree may send the user back to: this site's domains (more can be added in appConfig/billing.returnOrigins). */
const RETURN_ORIGINS = ['https://fit-me1.web.app', 'https://fit-me1.firebaseapp.com', 'http://localhost:5173', 'http://127.0.0.1:5173', 'capacitor://localhost', 'https://localhost'];
export function safeReturnUrl(url: string | null | undefined, extraOrigins: string[] = []): string {
  const fallback = 'https://fit-me1.web.app/pricing';
  if (!url) return fallback;
  try {
    const u = new URL(url);
    return [...RETURN_ORIGINS, ...extraOrigins].includes(u.origin) ? u.toString() : fallback;
  } catch {
    return fallback;
  }
}

/** Website purchases are prepaid periods: buying again before the end adds the new period after the current one. */
export function periodStart(current: { plan: string; status: string; expiresAt: number | null } | null, plan: string, nowMs: number): number {
  if (!current || current.status === 'expired' || !current.expiresAt || current.expiresAt <= nowMs) return nowMs;
  const rank = (p: string) => (p === 'pro' ? 2 : p === 'premium' ? 1 : 0);
  return rank(plan) >= rank(current.plan) && current.plan === plan ? current.expiresAt : nowMs;
}

/** How long an unpaid checkout keeps its coupon reserved. */
export const COUPON_HOLD_MS = 30 * 60 * 1000;

/** Unpaid checkouts with this coupon from the last 30 minutes: all of them, and the caller's own. */
async function couponHolds(code: string, uid: string, nowMs: number): Promise<{ all: number; mine: number }> {
  const since = Timestamp.fromMillis(nowMs - COUPON_HOLD_MS);
  const open = db().collection('billingOrders').where('coupon', '==', code).where('status', '==', 'created').where('createdAt', '>=', since);
  const [all, mine] = await Promise.all([open.count().get(), open.where('uid', '==', uid).count().get()]);
  return { all: all.data().count, mine: mine.data().count };
}

/**
 * Starts a Cashfree checkout on the website (the only place FitMe sells plans). The amount comes from the server
 * price list (India market, INR) minus a valid coupon; the client only picks plan, period and code. The pending
 * order is kept server-side in billingOrders/{orderId} (no client access) so verification never trusts the client.
 * Works whatever the Free Launch Mode or billing mode says: the gateway must see real products and prices.
 */
export const createCashfreeCheckout = onCall(callableOptions(), async (req) => {
  const uid = await requireAuth(req);
  const parsed = CashfreeCheckoutInput.safeParse(req.data);
  if (!parsed.success) throw new HttpsError('invalid-argument', 'bad_request');
  const { plan, period, coupon } = parsed.data;
  const settings = await loadCashfreeSettings();
  const creds = await cashfreeCreds(settings.mode);
  if (!creds) throw new HttpsError('failed-precondition', 'payments_not_configured');

  const pricing = await loadPricing();
  const market = marketFor(pricing, 'IN', 'INR');
  const q = market ? quote(pricing, market, plan, period, Date.now()) : null;
  if (!market || !q || q.currency !== 'INR') throw new HttpsError('failed-precondition', 'cashfree_inr_only');
  let amount = q.total;
  if (coupon) {
    const snap = await db().doc(`coupons/${coupon}`).get();
    const c = snap.exists ? Coupon.safeParse(snap.data()) : null;
    if (!c?.success) throw new HttpsError('invalid-argument', 'coupon_not_found');
    const userUses = (await db().collection('couponRedemptions').where('code', '==', coupon).where('uid', '==', uid).count().get()).data().count;
    // Uses are counted only after payment, so checkouts still open with this code also count (review fix): without
    // this, many people starting checkout at once could all pass a "first 100" limit.
    const held = await couponHolds(coupon, uid, Date.now());
    const r = applyCoupon(c.data, { market, plan, period, total: q.total, step: pricing.markets[market].priceStep }, { nowMs: Date.now(), uses: Number(snap.get('uses') ?? 0) + held.all, userUses: userUses + held.mine });
    if (!r.ok) throw new HttpsError('invalid-argument', `coupon_${r.reason}`);
    amount = r.total;
  }
  if (amount < 1) throw new HttpsError('invalid-argument', 'amount_too_low');

  const orderId = makeOrderId(uid, plan, period, Date.now());
  const order = await createOrder(creds, {
    orderId,
    uid,
    amount,
    currency: 'INR',
    plan,
    period,
    email: req.auth?.token.email ?? null,
    phone: (req.auth?.token.phone_number as string | undefined)?.replace(/^\+91/, '') ?? null,
    returnUrl: safeReturnUrl(parsed.data.returnUrl, settings.returnOrigins),
    notifyUrl: settings.notifyUrl,
  }).catch(() => {
    throw new HttpsError('unavailable', 'cashfree_unavailable');
  });
  await db()
    .doc(`billingOrders/${orderId}`)
    .set({ id: orderId, uid, plan, period, amount, listAmount: q.total, coupon: coupon ?? null, currency: 'INR', provider: 'cashfree', sandbox: creds.sandbox, status: 'created', createdAt: FieldValue.serverTimestamp() });
  return { orderId, amount, currency: 'INR', paymentSessionId: order.payment_session_id ?? null, environment: creds.sandbox ? 'sandbox' : 'production' };
});

/**
 * Grants the plan for a paid Cashfree order. Used by the return page (verifyCashfreePayment) and the webhook, in
 * whichever order they arrive: the order is checked with Cashfree itself (status PAID, this user, the recorded
 * amount and currency), and the grant is idempotent per order. Returns the order status Cashfree reported.
 */
export async function fulfilCashfreeOrder(orderId: string): Promise<{ paid: boolean; status: string; uid: string | null }> {
  const ref = db().doc(`billingOrders/${orderId}`);
  const pending = (await ref.get()).data();
  if (!pending) return { paid: false, status: 'NOT_FOUND', uid: null };
  const uid = String(pending.uid);
  if (pending.status === 'paid') return { paid: true, status: 'PAID', uid };
  const creds = await cashfreeCreds(pending.sandbox === false ? 'live' : 'test');
  if (!creds) throw new HttpsError('failed-precondition', 'payments_not_configured');
  const order = await fetchOrder(creds, orderId).catch(() => {
    throw new HttpsError('unavailable', 'cashfree_unavailable');
  });
  if (!order || !orderPaidFor(order, { uid, amount: Number(pending.amount), currency: String(pending.currency) })) {
    const status = order?.order_status ?? 'UNKNOWN';
    if (status === 'EXPIRED' || status === 'TERMINATED') await ref.set({ status: 'failed', updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    return { paid: false, status, uid };
  }
  const at = Date.now();
  const current = readEntitlement((await db().doc(`entitlements/${uid}`).get()).data());
  const start = periodStart(current, pending.plan, at);
  await applyBillingEvent(uid, { type: 'purchased', plan: pending.plan, period: pending.period, at, periodEndsAt: addPeriod(start, pending.period), source: 'cashfree', willRenew: false }, `cf_order_${orderId}`);
  const first = await db().runTransaction(async (tx) => {
    const fresh = (await tx.get(ref)).data();
    if (fresh?.status === 'paid') return false;
    tx.set(ref, { status: 'paid', paidAt: FieldValue.serverTimestamp() }, { merge: true });
    tx.set(
      db().doc(`payments/cf_${orderId}`),
      { id: `cf_${orderId}`, uid, provider: 'cashfree', store: 'web', orderId, product: `${pending.plan}_${pending.period}`, plan: pending.plan, period: pending.period, amount: pending.amount, currency: pending.currency, country: 'IN', coupon: pending.coupon ?? null, status: 'paid', verified: true, sandbox: creds.sandbox, createdAt: FieldValue.serverTimestamp() },
      { merge: true },
    );
    if (pending.coupon) {
      tx.set(db().doc(`couponRedemptions/${orderId}`), { code: pending.coupon, uid, orderId, at: FieldValue.serverTimestamp() });
      tx.set(db().doc(`coupons/${pending.coupon}`), { uses: FieldValue.increment(1) }, { merge: true });
    }
    return true;
  });
  if (first) await announcePlan(uid, pending.plan).catch(() => undefined);
  return { paid: true, status: 'PAID', uid };
}

/** "Your FitMe Pro is active": inbox message plus a push to the user's devices. */
async function announcePlan(uid: string, plan: string) {
  const name = plan === 'pro' ? 'Pro' : 'Premium';
  const title = `Your FitMe ${name} is active`;
  const body = `Thank you. ${name} is now unlocked in the app and on the web.`;
  await db().doc(`users/${uid}/inbox/plan-${Date.now()}`).set({ kind: 'plan', title: { en: title }, body: { en: body }, createdAt: FieldValue.serverTimestamp(), readAt: null });
  const tokens = ((await db().doc(`users/${uid}/settings/push`).get()).get('tokens') as string[] | undefined) ?? [];
  if (tokens.length) await sendPush(tokens, { title, body, channel: 'updates', data: { type: 'plan_active', plan }, route: '/settings#plan' }, uid);
}

const VerifyCashfreeInput = z.object({ orderId: z.string().min(3).max(64) });

/** Return page after checkout: confirms the order with Cashfree before anything is granted. Safe to call twice. */
export const verifyCashfreePayment = onCall(callableOptions(), async (req) => {
  const uid = await requireAuth(req);
  const parsed = VerifyCashfreeInput.safeParse(req.data);
  if (!parsed.success) throw new HttpsError('invalid-argument', 'bad_request');
  const pending = (await db().doc(`billingOrders/${parsed.data.orderId}`).get()).data();
  if (!pending || pending.uid !== uid) throw new HttpsError('not-found', 'order_not_found');
  const r = await fulfilCashfreeOrder(parsed.data.orderId);
  return { verified: r.paid, status: r.status };
});
