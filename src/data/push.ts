import { nativeRoute } from '../lib/appPaths';
import { httpsCallable } from 'firebase/functions';
import { firebase, functions } from '../lib/firebase';
import { isNative, platform } from '../lib/platform';
import { noteError } from '../lib/diagnostics';

let initialized = false;

/** Registers the device token; phones also report their app version (Admin -> Releases shows how many use each). */
async function register(token: string, kind: 'android' | 'ios' | 'web') {
  let app: { appVersion?: string; appBuild?: number } = {};
  if (kind !== 'web') {
    const { App } = await import('@capacitor/app');
    const i = await App.getInfo().catch(() => null);
    if (i) app = { appVersion: i.version, appBuild: Number(i.build) || undefined };
  }
  return httpsCallable(functions(), 'memberAction')({ action: 'push.register', data: { token, platform: kind, ...app } });
}

/**
 * Server messages (admin broadcasts, coach messages, trial and stage notices, support replies) through Firebase
 * Cloud Messaging. Reminders are NOT sent this way: they are scheduled on the device (src/data/reminders.ts), so a
 * reminder never arrives twice. Android channels (Reminders, Coach, Account and updates, Live activity) are created
 * natively with names in the phone's language (android/.../notify/Channels.java).
 *
 * Phones: @capacitor-firebase/messaging. Web: the Firebase JS SDK with this site's service worker (src/sw.ts shows
 * the message). Asked only after the in-app explanation (PermissionPrimer "notifications").
 */
export async function registerPush(): Promise<boolean> {
  if (!isNative()) return registerWebPush();
  try {
    const { FirebaseMessaging } = await import('@capacitor-firebase/messaging');
    const perm = await FirebaseMessaging.checkPermissions();
    if (perm.receive !== 'granted') return false;
    const { token } = await FirebaseMessaging.getToken();
    if (!token) return false;
    await register(token, platform() === 'ios' ? 'ios' : 'android');

    if (!initialized) {
      initialized = true;
      await FirebaseMessaging.addListener('notificationActionPerformed', (event) => {
        const data = event.notification.data as Record<string, string> | undefined;
        const target = data?.route || data?.url || data?.path;
        if (target && typeof window !== 'undefined') {
          if (target.startsWith('/')) {
            window.location.hash = '';
            window.location.pathname = nativeRoute(target);
          } else {
            window.location.href = target;
          }
        }
      });
      await FirebaseMessaging.addListener('tokenReceived', async (res) => {
        if (res.token) await register(res.token, platform() === 'ios' ? 'ios' : 'android').catch((err) => noteError('push.refreshToken', err));
      });
    }
    return true;
  } catch (e) {
    noteError('push.register', e);
    return false;
  }
}

/** Browser push (Chrome, Edge, Firefox; Safari 16.4+ when the site is installed). Needs notification permission. */
async function registerWebPush(): Promise<boolean> {
  try {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted' || !('serviceWorker' in navigator)) return false;
    const { getMessaging, getToken, isSupported } = await import('firebase/messaging');
    if (!(await isSupported())) return false;
    const reg = await navigator.serviceWorker.ready;
    const token = await getToken(getMessaging(firebase().app), { serviceWorkerRegistration: reg });
    if (!token) return false;
    await register(token, 'web');
    return true;
  } catch (e) {
    noteError('push.web', e);
    return false;
  }
}

/** System prompt for push (call after the in-app explanation). */
export async function requestPushPermission(): Promise<'granted' | 'denied' | 'unsupported'> {
  if (!isNative()) return (await registerWebPush()) ? 'granted' : 'unsupported';
  const { FirebaseMessaging } = await import('@capacitor-firebase/messaging');
  const r = await FirebaseMessaging.requestPermissions();
  if (r.receive === 'granted') {
    await registerPush();
    return 'granted';
  }
  return 'denied';
}
