import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import type { Messaging } from 'firebase-admin/messaging';

/**
 * "A new FitMe is ready": sent once per release (idempotent by notifications/release-android-<code>). One push per
 * language to the FCM topics devices joined when they registered for push (updates_<platform>_<lang>), plus an inbox
 * message for every member. Used by Admin -> Releases ("Notify users") and by the release workflow.
 */
export const LANGS = ['en', 'hi', 'te', 'ta', 'es', 'pt', 'fr', 'de', 'ar', 'id'] as const;
export type Lang = (typeof LANGS)[number];
export const topicFor = (platform: 'android' | 'ios' | 'web', lang: string) => `updates_${platform}_${(LANGS as readonly string[]).includes(lang) ? lang : 'en'}`;

const TEXT: Record<Lang, { title: string; body: string }> = {
  en: { title: 'FitMe {v} is ready', body: 'Tap to update. It takes a minute and keeps all your data.' },
  hi: { title: 'FitMe {v} तैयार है', body: 'अपडेट करने के लिए टैप करें। इसमें एक मिनट लगता है और आपका सारा डेटा सुरक्षित रहता है।' },
  te: { title: 'FitMe {v} సిద్ధంగా ఉంది', body: 'అప్‌డేట్ చేయడానికి నొక్కండి. ఒక నిమిషం పడుతుంది, మీ డేటా అంతా అలాగే ఉంటుంది.' },
  ta: { title: 'FitMe {v} தயார்', body: 'புதுப்பிக்க தட்டவும். ஒரு நிமிடம் ஆகும், உங்கள் தரவு அனைத்தும் அப்படியே இருக்கும்.' },
  es: { title: 'FitMe {v} está listo', body: 'Toca para actualizar. Tarda un minuto y conserva todos tus datos.' },
  pt: { title: 'FitMe {v} está pronto', body: 'Toque para atualizar. Leva um minuto e mantém todos os seus dados.' },
  fr: { title: 'FitMe {v} est prêt', body: 'Touchez pour mettre à jour. Cela prend une minute et garde toutes vos données.' },
  de: { title: 'FitMe {v} ist bereit', body: 'Tippe zum Aktualisieren. Es dauert eine Minute und alle deine Daten bleiben erhalten.' },
  ar: { title: 'FitMe {v} جاهز', body: 'اضغط للتحديث. يستغرق دقيقة ويحتفظ بكل بياناتك.' },
  id: { title: 'FitMe {v} sudah siap', body: 'Ketuk untuk memperbarui. Hanya sebentar dan semua data Anda tetap aman.' },
};

export function releaseText(version: string) {
  const title: Record<string, string> = {};
  const body: Record<string, string> = {};
  for (const l of LANGS) {
    title[l] = TEXT[l].title.replace('{v}', version);
    body[l] = TEXT[l].body;
  }
  return { title, body };
}

export async function announceRelease(db: Firestore, messaging: Messaging, r: { versionName: string; versionCode: number }): Promise<{ sent: boolean; topics: number }> {
  const id = `release-android-${r.versionCode}`;
  const ref = db.doc(`notifications/${id}`);
  const created = await db.runTransaction(async (tx) => {
    if ((await tx.get(ref)).exists) return false;
    const { title, body } = releaseText(r.versionName);
    tx.set(ref, { audience: 'all', value: null, title, body, sendAt: null, push: false, kind: 'release', status: 'sending', createdAt: FieldValue.serverTimestamp() });
    return true;
  });
  if (!created) return { sent: false, topics: 0 };
  let topics = 0;
  for (const lang of LANGS) {
    const t = TEXT[lang];
    const title = t.title.replace('{v}', r.versionName);
    await messaging
      .send({ topic: topicFor('android', lang), notification: { title, body: t.body }, data: { type: 'app_update', versionCode: String(r.versionCode), route: '/' }, android: { notification: { channelId: 'updates', icon: 'ic_stat_fitme', color: '#1FA45B' } } })
      .then(() => topics++)
      .catch(() => undefined);
    await messaging
      .send({ topic: topicFor('web', lang), notification: { title: title.replace('FitMe', 'FitMe web'), body: t.body }, data: { type: 'app_update', route: '/' }, webpush: { fcmOptions: { link: '/app/' } } })
      .then(() => topics++)
      .catch(() => undefined);
  }
  // Devices that registered before topics existed (2.0.x) get the same message directly, in their language.
  const snap = await db.collectionGroup('settings').select('tokens', 'topics', 'platform').get();
  for (const d of snap.docs) {
    if (d.id !== 'push' || d.get('topics') === true || d.get('platform') === 'ios') continue;
    const tokens = ((d.get('tokens') as string[] | undefined) ?? []).slice(0, 20);
    if (!tokens.length) continue;
    const userRef = d.ref.parent.parent;
    const lang = userRef ? String((await userRef.get()).get('language') ?? 'en') : 'en';
    const t = TEXT[(LANGS as readonly string[]).includes(lang) ? (lang as Lang) : 'en'];
    await messaging
      .sendEachForMulticast({ tokens, notification: { title: t.title.replace('{v}', r.versionName), body: t.body }, data: { type: 'app_update', route: '/' }, android: { notification: { channelId: 'updates', icon: 'ic_stat_fitme', color: '#1FA45B' } } })
      .catch(() => undefined);
  }
  return { sent: true, topics };
}
