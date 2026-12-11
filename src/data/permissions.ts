import { registerPlugin } from '@capacitor/core';
import { safeCapability, singleFlight, withTimeout } from '../lib/capabilities';
import { isNative, platform } from '../lib/platform';

/**
 * Every device permission FitMe uses, in one place: what it is for, its current state and how to ask. The app
 * always shows its own explanation (PermissionPrimer) before the system prompt, and sends people to the system
 * settings when a permission was denied permanently.
 */
export const PERMISSIONS = ['motion', 'location', 'camera', 'photos', 'microphone', 'health', 'notifications'] as const;
export type PermissionKind = (typeof PERMISSIONS)[number];
/** granted | limited (iOS partial photos) | prompt (can ask) | denied (ask again) | blocked (only in system settings) | unsupported */
export type PermissionState = 'granted' | 'limited' | 'prompt' | 'denied' | 'blocked' | 'unsupported';

const NativeApp = registerPlugin<{ openAppSettings(): Promise<void> }>('FitMeSteps');

type CapState = 'granted' | 'denied' | 'prompt' | 'prompt-with-rationale' | 'limited';
/** Capacitor: "denied" without a rationale prompt means the system will no longer show a prompt on Android. */
function fromCap(s: CapState | undefined): PermissionState {
  if (s === 'granted') return 'granted';
  if (s === 'limited') return 'limited';
  if (s === 'prompt') return 'prompt';
  if (s === 'prompt-with-rationale') return 'denied'; // declined once; the system can ask again
  if (s === 'denied') return 'blocked';
  return 'unsupported';
}

async function webQuery(name: string): Promise<PermissionState> {
  try {
    const r = await navigator.permissions.query({ name: name as PermissionName });
    return r.state === 'granted' ? 'granted' : r.state === 'denied' ? 'blocked' : 'prompt';
  } catch {
    return 'prompt';
  }
}

export async function permissionState(kind: PermissionKind): Promise<PermissionState> {
  return singleFlight(`perm_state:${kind}`, async () => {
    try {
      if (kind === 'microphone') {
        const v = await import('../features/coach/voice');
        const ok = await withTimeout(v.canListen(), 4000, 'perm_mic_capable');
        if (!ok) return 'unsupported';
        const m = await withTimeout(v.micPermission(), 4000, 'perm_mic_check');
        return m === 'granted' ? 'granted' : m === 'denied' ? 'blocked' : 'prompt';
      }
      if (!isNative()) {
        if (kind === 'location') return 'geolocation' in navigator ? withTimeout(webQuery('geolocation'), 3000, 'web_geo_perm') : 'unsupported';
        if (kind === 'camera') return navigator.mediaDevices?.getUserMedia ? withTimeout(webQuery('camera'), 3000, 'web_cam_perm') : 'unsupported';
        if (kind === 'notifications') return 'Notification' in window ? (Notification.permission === 'granted' ? 'granted' : Notification.permission === 'denied' ? 'blocked' : 'prompt') : 'unsupported';
        if (kind === 'photos') return 'granted'; // the browser file picker needs no permission
        return 'unsupported'; // motion and health data are not available to websites
      }
      switch (kind) {
        case 'location': {
          const { Geolocation } = await import('@capacitor/geolocation');
          return fromCap((await withTimeout(Geolocation.checkPermissions(), 4000, 'cap_geo_perm')).location as CapState);
        }
        case 'camera':
        case 'photos': {
          const { Camera } = await import('@capacitor/camera');
          const r = await withTimeout(Camera.checkPermissions(), 4000, 'cap_cam_perm');
          return fromCap((kind === 'camera' ? r.camera : r.photos) as CapState);
        }
        case 'motion': {
          const p = registerPlugin<{ checkPermissions(): Promise<{ activity: CapState }> }>('FitMeSteps');
          return fromCap((await withTimeout(p.checkPermissions(), 4000, 'cap_motion_perm')).activity);
        }
        case 'notifications': {
          const { LocalNotifications } = await import('@capacitor/local-notifications');
          return fromCap((await withTimeout(LocalNotifications.checkPermissions(), 4000, 'cap_notify_perm')).display as CapState);
        }
        case 'health': {
          const { healthStatus } = await import('./healthSync');
          const s = await withTimeout(healthStatus(), 6000, 'health_status_perm');
          if (s.availability !== 'ready') return 'unsupported';
          return s.connected ? (s.denied.length && s.granted.length ? 'limited' : 'granted') : 'prompt';
        }
      }
    } catch {
      return 'unsupported';
    }
    return 'unsupported';
  });
}

/** Shows the system prompt (call only after the in-app explanation). Returns the new state. */
/** Fired on window after the notification permission was asked (granted or not). */
export const NOTIFICATIONS_PERMISSION_EVENT = 'fitme:notifications-permission';

export async function requestPermission(kind: PermissionKind): Promise<PermissionState> {
  return singleFlight(`perm_req:${kind}`, async () => {
    try {
      if (kind === 'microphone') {
        const res = await withTimeout((await import('../features/coach/voice')).requestMic(), 30000, 'perm_mic_req');
        return res === 'granted' ? 'granted' : 'blocked';
      }
      if (!isNative()) {
        if (kind === 'location')
          return await new Promise((resolve) =>
            navigator.geolocation.getCurrentPosition(
              () => resolve('granted'),
              (e) => resolve(e.code === e.PERMISSION_DENIED ? 'blocked' : 'prompt'),
              { timeout: 15000 },
            ),
          );
        if (kind === 'camera') {
          const s = await withTimeout(navigator.mediaDevices.getUserMedia({ video: true }), 30000, 'web_cam_req');
          s.getTracks().forEach((t) => t.stop());
          return 'granted';
        }
        if (kind === 'notifications') {
          const r = await withTimeout(Notification.requestPermission(), 30000, 'web_notify_req');
          return r === 'granted' ? 'granted' : r === 'denied' ? 'blocked' : 'prompt';
        }
        return permissionState(kind);
      }
      switch (kind) {
        case 'location': {
          const { Geolocation } = await import('@capacitor/geolocation');
          const r = await withTimeout(Geolocation.requestPermissions({ permissions: ['location', 'coarseLocation'] }), 30000, 'cap_geo_req');
          return fromCap(r.location as CapState);
        }
        case 'camera':
        case 'photos': {
          const { Camera } = await import('@capacitor/camera');
          const r = await withTimeout(Camera.requestPermissions({ permissions: [kind === 'camera' ? 'camera' : 'photos'] }), 30000, 'cap_cam_req');
          return fromCap((kind === 'camera' ? r.camera : r.photos) as CapState);
        }
        case 'motion': {
          const { enablePhoneSteps } = await import('./steps');
          const r = await withTimeout(enablePhoneSteps(), 30000, 'cap_motion_req');
          return r === 'granted' ? 'granted' : r === 'denied' ? 'blocked' : 'unsupported';
        }
        case 'notifications': {
          const { LocalNotifications } = await import('@capacitor/local-notifications');
          const state = fromCap((await withTimeout(LocalNotifications.requestPermissions(), 30000, 'cap_notify_req')).display as CapState);
          // Same system permission on both platforms; register the device for admin and reminder push messages.
          if (state === 'granted') await withTimeout(import('./push').then((m) => m.requestPushPermission()), 8000, 'push_register').catch(() => undefined);
          // Reminders are scheduled only with the permission: NotificationsSync schedules them as soon as it is granted.
          window.dispatchEvent(new Event(NOTIFICATIONS_PERMISSION_EVENT));
          return state;
        }
        case 'health': {
          const { connectHealth } = await import('./healthSync');
          const r = await withTimeout(connectHealth(), 45000, 'cap_health_req');
          return r === 'granted' ? 'granted' : r === 'denied' ? 'blocked' : 'unsupported';
        }
      }
    } catch (e) {
      const msg = String((e as Error)?.message ?? e).toLowerCase();
      return msg.includes('denied') || msg.includes('notallowed') ? 'blocked' : 'prompt';
    }
    return 'unsupported';
  });
}

/** Opens FitMe in the system settings (Android app info, iOS Settings). On the web, the browser site settings. */
export async function openSystemSettings(): Promise<boolean> {
  if (!isNative()) return false;
  if (platform() === 'android' || platform() === 'ios') {
    const r = await safeCapability('open_system_settings', () => NativeApp.openAppSettings(), undefined, 5000);
    return r.ok;
  }
  return false;
}
