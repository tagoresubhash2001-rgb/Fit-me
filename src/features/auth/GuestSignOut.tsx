import { useTranslation } from 'react-i18next';
import { create } from 'zustand';
import { Button, Sheet } from '../../components/ui';
import { isGuestUser, signOut } from '../../data/auth';
import { useSession } from '../../data/session';

const useGuard = create<{ open: boolean; busy: boolean }>(() => ({ open: false, busy: false }));

/**
 * Sign out from anywhere in the app. A guest (anonymous) profile cannot be opened again after signing out, so a
 * guest is asked to confirm first; everyone else signs out straight away.
 */
export function requestSignOut() {
  if (isGuestUser(useSession.getState().user)) useGuard.setState({ open: true });
  else void signOut();
}

/** Mounted once in the app shell. */
export function GuestSignOutDialog() {
  const { t } = useTranslation();
  const { open, busy } = useGuard();
  const close = () => !busy && useGuard.setState({ open: false });
  return (
    <Sheet
      open={open}
      onClose={close}
      closeLabel={t('common.close')}
      title={t('settings.guestSignOutTitle')}
      footer={
        <div className="flex flex-col gap-2">
          <Button id="guest-stay" fullWidth onClick={close} disabled={busy}>
            {t('settings.stayIn')}
          </Button>
          <Button
            id="guest-signout-confirm"
            variant="destructive"
            fullWidth
            loading={busy}
            onClick={() => {
              useGuard.setState({ busy: true });
              void signOut().finally(() => useGuard.setState({ open: false, busy: false }));
            }}
          >
            {t('settings.guestSignOutConfirm')}
          </Button>
        </div>
      }
    >
      <p className="text-body text-ink">{t('settings.guestSignOutBody')}</p>
    </Sheet>
  );
}
