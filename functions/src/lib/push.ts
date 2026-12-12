import { getMessaging, type BatchResponse, type MulticastMessage } from 'firebase-admin/messaging';
import { FieldValue } from 'firebase-admin/firestore';
import { db } from './admin';

/**
 * Server push messages (admin broadcasts, coach messages, trial and stage notices, support replies). Reminder
 * categories (water, meals, workout, sleep, weigh-in, planner, summary) are scheduled on the user's device and are
 * never sent from here, so nobody gets the same reminder twice.
 *
 * Android: each message names its channel ("updates" for account and app notices, "coach" for Jai and Jaya) and
 * uses the FitMe notification icon. Web: the app's service worker shows it and opens `route` when tapped.
 */
export type PushChannel = 'updates' | 'coach';

export function pushMessage(tokens: string[], m: { title: string; body: string; channel: PushChannel; data?: Record<string, string>; route?: string }): MulticastMessage {
  const data = { ...(m.data ?? {}), ...(m.route ? { route: m.route } : {}) };
  return {
    tokens,
    notification: { title: m.title, body: m.body },
    data,
    android: { notification: { channelId: m.channel, icon: 'ic_stat_fitme', color: '#1FA45B' } },
    webpush: { fcmOptions: { link: `/app${m.route ?? '/'}` } },
  };
}

/** Tokens Firebase says will never work again (app uninstalled, token replaced). Other errors are kept for a retry. */
const DEAD = new Set(['messaging/registration-token-not-registered', 'messaging/invalid-registration-token']);
export function deadTokens(tokens: string[], r: Pick<BatchResponse, 'responses'>): string[] {
  return tokens.filter((_t, i) => {
    const res = r.responses[i];
    return !!res && !res.success && DEAD.has(res.error?.code ?? '');
  });
}

/**
 * Sends to a user's devices. With `uid`, tokens that no longer work are removed from users/{uid}/settings/push
 * (review fix: they used to pile up forever and every later send kept failing on them).
 */
export async function sendPush(tokens: string[], m: Parameters<typeof pushMessage>[1], uid?: string): Promise<BatchResponse> {
  const r = await getMessaging().sendEachForMulticast(pushMessage(tokens, m));
  const dead = uid ? deadTokens(tokens, r) : [];
  if (dead.length) await db().doc(`users/${uid}/settings/push`).set({ tokens: FieldValue.arrayRemove(...dead) }, { merge: true }).catch(() => undefined);
  return r;
}
