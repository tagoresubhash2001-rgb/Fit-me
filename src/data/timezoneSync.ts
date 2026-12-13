import { toast } from '../components/ui/Toast';
import i18n from '../lib/i18n';
import { timeZoneChange } from '../domain/timezone';
import { updateProfileFields } from './auth';
import { useSession } from './session';

/** On app open and resume: when the phone's time zone changed (travel), the profile follows it. */
export function syncTimezone(): string | null {
  const profile = useSession.getState().profile;
  if (!profile || !useSession.getState().user) return null;
  const device = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const next = timeZoneChange(profile.timezone, device);
  if (!next) return null;
  void updateProfileFields({ timezone: next });
  toast(i18n.t('settings.timezoneUpdated', { tz: next }), 'info');
  return next;
}
