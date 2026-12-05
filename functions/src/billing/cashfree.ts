import { webhookSecret } from './secrets';
import { db } from '../lib/admin';

/**
 * Cashfree Payment Gateway (orders API) for the web app and the direct-download Android APK, where Google Play
 * Billing is not available. Prices always come from the server (appConfig/pricing); a plan is granted only after
 * Cashfree itself reports the order as PAID for this user, amount and currency. Missing credentials = every call is
 * refused (fail closed). Credentials (Secret Manager): test keys CASHFREE_APP_ID + CASHFREE_CLIENT_SECRET (sandbox),
 * live keys CASHFREE_LIVE_APP_ID + CASHFREE_LIVE_CLIENT_SECRET (production). Which pair is used is the admin switch
 * appConfig/billing.cashfreeMode ("test" | "live"); live is refused until both live secrets exist.
 * See docs/BILLING_SETUP.md.
 */
export const CASHFREE_API_VERSION = '2023-08-01';

export interface CashfreeCreds {
  appId: string;
  secret: string;
  base: string;
  sandbox: boolean;
}
export type CashfreeMode = 'test' | 'live';

export async function cashfreeCreds(mode: CashfreeMode): Promise<CashfreeCreds | null> {
  if (mode === 'live') {
    const [appId, secret] = await Promise.all([webhookSecret('CASHFREE_LIVE_APP_ID'), webhookSecret('CASHFREE_LIVE_CLIENT_SECRET')]);
    return appId && secret ? { appId, secret, base: 'https://api.cashfree.com/pg', sandbox: false } : null;
  }
  const [appId, secret] = await Promise.all([webhookSecret('CASHFREE_APP_ID'), webhookSecret('CASHFREE_CLIENT_SECRET')]);
  return appId && secret ? { appId, secret, base: 'https://sandbox.cashfree.com/pg', sandbox: true } : null;
}

/** Admin settings for the website checkout (appConfig/billing, server-only). */
export async function loadCashfreeSettings(): Promise<{ mode: CashfreeMode; returnOrigins: string[]; notifyUrl: string | null }> {
  const d = (await db().doc('appConfig/billing').get()).data() ?? {};
  const origins = Array.isArray(d.returnOrigins) ? d.returnOrigins.filter((o: unknown): o is string => typeof o === 'string' && /^https:\/\/[a-z0-9.-]+$/.test(o)) : [];
  const notify = typeof d.notifyUrl === 'string' && /^https:\/\//.test(d.notifyUrl) ? d.notifyUrl : null;
  return { mode: d.cashfreeMode === 'live' ? 'live' : 'test', returnOrigins: origins, notifyUrl: notify };
}

/** Order id: plan and period are encoded so the verify step never trusts the client for them. */
export function makeOrderId(uid: string, plan: string, period: string, nowMs: number): string {
  // Cashfree order ids: 3-45 chars, alphanumeric, '-' and '_'.
  return `fm_${plan[0]}${period[0]}_${uid.slice(0, 20)}_${nowMs.toString(36)}`.replace(/[^A-Za-z0-9_-]/g, '');
}

export interface CashfreeOrder {
  order_id?: string;
  order_status?: string;
  order_amount?: number;
  order_currency?: string;
  customer_details?: { customer_id?: string };
  order_tags?: Record<string, string> | null;
  payment_session_id?: string;
}

/** True only when Cashfree reports the order PAID, for this user, at the expected amount and currency. */
export function orderPaidFor(order: CashfreeOrder, expect: { uid: string; amount: number; currency: string }): boolean {
  return (
    order.order_status === 'PAID' &&
    order.customer_details?.customer_id === expect.uid &&
    order.order_tags?.uid === expect.uid &&
    order.order_currency === expect.currency &&
    typeof order.order_amount === 'number' &&
    Math.abs(order.order_amount - expect.amount) < 0.005
  );
}

const headers = (c: CashfreeCreds) => ({
  'Content-Type': 'application/json',
  'x-api-version': CASHFREE_API_VERSION,
  'x-client-id': c.appId,
  'x-client-secret': c.secret,
});

export async function createOrder(
  c: CashfreeCreds,
  o: { orderId: string; uid: string; amount: number; currency: string; plan: string; period: string; email: string | null; phone: string | null; returnUrl: string; notifyUrl?: string | null }
): Promise<CashfreeOrder> {
  const r = await fetch(`${c.base}/orders`, {
    method: 'POST',
    headers: headers(c),
    body: JSON.stringify({
      order_id: o.orderId,
      order_amount: o.amount,
      order_currency: o.currency,
      customer_details: { customer_id: o.uid, customer_email: o.email ?? undefined, customer_phone: o.phone ?? '9999999999' },
      order_meta: { return_url: `${o.returnUrl}${o.returnUrl.includes('?') ? '&' : '?'}cashfree_order={order_id}`, ...(o.notifyUrl ? { notify_url: o.notifyUrl } : {}) },
      order_tags: { uid: o.uid, plan: o.plan, period: o.period },
    }),
  });
  if (!r.ok) throw new Error(`cashfree_create_${r.status}`);
  return (await r.json()) as CashfreeOrder;
}

export async function fetchOrder(c: CashfreeCreds, orderId: string): Promise<CashfreeOrder | null> {
  const r = await fetch(`${c.base}/orders/${encodeURIComponent(orderId)}`, { headers: headers(c) });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`cashfree_get_${r.status}`);
  return (await r.json()) as CashfreeOrder;
}
