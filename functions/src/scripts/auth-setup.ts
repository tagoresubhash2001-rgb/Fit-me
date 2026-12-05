/**
 * Auth settings check for fit-me1 (owner decision Dec 2026: guest entry with Firebase Anonymous Auth).
 * Run by .github/workflows/deploy.yml with the deploy service account (no key in the repository):
 *   node lib/scripts/auth-setup.js --project fit-me1 [--enable-anonymous]
 * - Reads the Identity Toolkit config: which sign-in methods are on, the authorized domains, the Google provider.
 * - With --enable-anonymous, turns on Anonymous sign-in if it is off (the only setting it ever changes).
 * - Reads the Android app's registered SHA fingerprints (Google sign-in on Android needs the signing key's SHA).
 * - Counts users per sign-in method. Only counts are printed: no uid, email or phone number.
 * Output is a short report (also written to the GitHub step summary when available). Never fails the deploy.
 */
import { appendFileSync } from 'node:fs';
import { applicationDefault, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const arg = (n: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const project = arg('project') ?? process.env.GCLOUD_PROJECT ?? 'fit-me1';
const enable = process.argv.includes('--enable-anonymous');
const androidAppId = process.env.ANDROID_APP_ID ?? '1:216212194424:android:82fe84df5e1267e134d98d';

const lines: string[] = [];
const say = (s: string) => {
  lines.push(s);
  console.log(s);
};

async function api(url: string, init: RequestInit = {}) {
  const { access_token } = await applicationDefault().getAccessToken();
  const res = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${access_token}`, 'Content-Type': 'application/json', 'x-goog-user-project': project, ...(init.headers ?? {}) },
  });
  const body = await res.text();
  return { status: res.status, json: body ? (JSON.parse(body) as Record<string, unknown>) : {} };
}

type Config = { signIn?: { anonymous?: { enabled?: boolean }; email?: { enabled?: boolean; passwordRequired?: boolean }; phoneNumber?: { enabled?: boolean } }; authorizedDomains?: string[] };

async function main() {
  if (!getApps().length) initializeApp({ projectId: project });
  const base = `https://identitytoolkit.googleapis.com/admin/v2/projects/${project}`;
  say(`## Auth settings: ${project}`);

  const cfg = await api(`${base}/config`);
  if (cfg.status !== 200) {
    say(`- BLOCKED: cannot read the Auth config (HTTP ${cfg.status}). The deploy account needs the "Firebase Authentication Admin" role.`);
  } else {
    const c = cfg.json as Config;
    let anon = !!c.signIn?.anonymous?.enabled;
    say(`- Anonymous (guest) sign-in: ${anon ? 'on' : 'off'}`);
    if (!anon && enable) {
      const r = await api(`${base}/config?updateMask=signIn.anonymous.enabled`, { method: 'PATCH', body: JSON.stringify({ signIn: { anonymous: { enabled: true } } }) });
      anon = r.status === 200 && !!(r.json as Config).signIn?.anonymous?.enabled;
      say(
        anon
          ? '- Anonymous (guest) sign-in: switched ON now'
          : `- BLOCKED: could not switch on Anonymous sign-in (HTTP ${r.status}). Console: Firebase > Authentication > Sign-in method > Add new provider > Anonymous > Enable > Save.`,
      );
    }
    say(`- Email: ${c.signIn?.email?.enabled ? 'on' : 'off'} (password required: ${c.signIn?.email?.passwordRequired !== false ? 'yes' : 'no, email link allowed'})`);
    say(`- Phone: ${c.signIn?.phoneNumber?.enabled ? 'on' : 'off'}`);
    say(`- Authorized domains: ${(c.authorizedDomains ?? []).join(', ') || 'none'}`);
  }

  const idp = await api(`${base}/defaultSupportedIdpConfigs`);
  if (idp.status === 200) {
    const list = (idp.json.defaultSupportedIdpConfigs as Array<{ name: string; enabled?: boolean; clientId?: string }> | undefined) ?? [];
    for (const p of list) say(`- Provider ${p.name.split('/').pop()}: ${p.enabled ? 'on' : 'off'} (web client id ${p.clientId ? 'set' : 'missing'})`);
    if (!list.length) say('- No Google or Apple provider configured.');
  } else say(`- Providers: cannot read (HTTP ${idp.status}).`);

  const sha = await api(`https://firebase.googleapis.com/v1beta1/projects/${project}/androidApps/${androidAppId}/sha`);
  if (sha.status === 200) {
    const certs = (sha.json.certificates as Array<{ shaHash: string; certType: string }> | undefined) ?? [];
    say(`- Android SHA fingerprints registered: ${certs.length}`);
    for (const c of certs) say(`  - ${c.certType} ${c.shaHash.replace(/(..)(?!$)/g, '$1:').toUpperCase()}`);
  } else say(`- Android SHA fingerprints: cannot read (HTTP ${sha.status}).`);

  // Users per sign-in method (counts only).
  try {
    const counts: Record<string, number> = {};
    let total = 0;
    let token: string | undefined;
    do {
      const page = await getAuth().listUsers(1000, token);
      for (const u of page.users) {
        total++;
        const methods = u.providerData.map((p) => p.providerId);
        const key = methods.length ? [...new Set(methods)].sort().join('+') : 'anonymous';
        counts[key] = (counts[key] ?? 0) + 1;
      }
      token = page.pageToken;
    } while (token && total < 50000);
    say(`- Users: ${total} (${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(', ') || 'none'})`);
  } catch (e) {
    say(`- Users: cannot count (${(e as Error).message.slice(0, 120)})`);
  }

  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${lines.join('\n')}\n`);
}

main().catch((e) => {
  console.error(`auth-setup failed: ${(e as Error).message}`);
  process.exitCode = 0;
});
