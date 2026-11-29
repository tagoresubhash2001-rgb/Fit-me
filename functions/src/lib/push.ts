import { getMessaging, type MulticastMessage } from 'firebase-admin/messaging';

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

export const sendPush = (tokens: string[], m: Parameters<typeof pushMessage>[1]) => getMessaging().sendEachForMulticast(pushMessage(tokens, m));
