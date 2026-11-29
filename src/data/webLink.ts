import { httpsCallable } from 'firebase/functions';
import { auth, functions } from '../lib/firebase';
import { isNative } from '../lib/platform';
import { noteError } from '../lib/diagnostics';

/** The website, where plans are sold (owner decision: never inside the app). */
export const WEBSITE = 'https://fit-me1.web.app';
export type WebsitePath = `/pricing${string}` | '/app/plans';

/**
 * Opens a website page for the signed-in user. Phone app: the system browser (Chrome Custom Tab) with a one-time
 * sign-in link (5 minutes, single use, made by the createWebLink Cloud Function), so the user is already signed in
 * to the same account; if the link cannot be made, the page opens and asks the user to sign in. Web app: the same
 * site, where the session is already shared.
 */
export async function openOnWebsite(path: WebsitePath): Promise<void> {
  if (!isNative()) {
    window.location.assign(path);
    return;
  }
  let url = `${WEBSITE}${path}`;
  try {
    const r = (await httpsCallable(functions(), 'createWebLink')({ path })).data as { id: string };
    url += `#link=${r.id}`;
  } catch (e) {
    noteError('webLink.create', e);
  }
  const { Browser } = await import('@capacitor/browser');
  await Browser.open({ url, presentationStyle: 'popover' });
}

/** On the website: a #link=<id> from the app signs in as that account once. 'none' when there is no link. */
export async function redeemLinkFromHash(): Promise<'none' | 'ok' | 'failed'> {
  const m = /[#&]link=([A-Za-z0-9_-]{20,64})/.exec(window.location.hash);
  if (!m) return 'none';
  history.replaceState(null, '', window.location.pathname + window.location.search);
  try {
    const r = (await httpsCallable(functions(), 'redeemWebLink')({ id: m[1] })).data as { token: string };
    const { signInWithCustomToken } = await import('firebase/auth');
    await signInWithCustomToken(auth(), r.token);
    return 'ok';
  } catch (e) {
    noteError('webLink.redeem', e);
    return 'failed';
  }
}
