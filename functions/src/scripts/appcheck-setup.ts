/**
 * App Check set-up check for fit-me1 (Phase 1: monitor mode, audit S1).
 * Run by .github/workflows/deploy.yml with the deploy service account (no key in the repository):
 *   node lib/scripts/appcheck-setup.js --project fit-me1 [--register]
 * - Web: finds the reCAPTCHA Enterprise key registered for the web app in App Check. With --register and no key,
 *   creates a score-based reCAPTCHA Enterprise key for the app's own domains and registers it (a site key is public
 *   by design; it is written to the run summary so it can be added to the web build).
 * - Android: with --register, registers Play Integrity for the Android app (uses the SHA-256 fingerprints already
 *   registered on the Firebase Android app).
 * - Reports the enforcement mode of each protected service. It never switches enforcement on: that is a separate,
 *   deliberate step once the monitor counts (metrics/appCheck_{day}) show that current app versions are verified.
 * - Reports the last 3 days of monitor counts (counts only).
 * Never fails the deploy; problems are written as BLOCKED with the console steps.
 */
import { appendFileSync } from 'node:fs';
import { applicationDefault, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const arg = (n: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const project = arg('project') ?? process.env.GCLOUD_PROJECT ?? 'fit-me1';
const register = process.argv.includes('--register');
const DOMAINS = [`${project}.web.app`, `${project}.firebaseapp.com`];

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
  let json: Record<string, unknown> = {};
  try {
    json = body ? (JSON.parse(body) as Record<string, unknown>) : {};
  } catch {
    /* not JSON */
  }
  return { status: res.status, json };
}

const FB = `https://firebase.googleapis.com/v1beta1/projects/${project}`;
const AC = `https://firebaseappcheck.googleapis.com/v1/projects/${project}`;

async function web() {
  const apps = await api(`${FB}/webApps`);
  const app = ((apps.json.apps as Array<{ appId: string; displayName?: string }>) ?? [])[0];
  if (!app) {
    say(`- Web: BLOCKED, cannot list the Firebase web apps (HTTP ${apps.status}).`);
    return;
  }
  const cfg = await api(`${AC}/apps/${app.appId}/recaptchaEnterpriseConfig`);
  let siteKey = (cfg.json.siteKey as string | undefined) ?? '';
  if (siteKey) {
    say(`- Web: reCAPTCHA Enterprise registered in App Check, site key \`${siteKey}\``);
    return;
  }
  if (!register) {
    say(`- Web: no reCAPTCHA Enterprise key registered (HTTP ${cfg.status}).`);
    return;
  }
  const created = await api(`https://recaptchaenterprise.googleapis.com/v1/projects/${project}/keys`, {
    method: 'POST',
    body: JSON.stringify({ displayName: 'FitMe web (App Check)', webSettings: { allowedDomains: DOMAINS, allowAmpTraffic: false, integrationType: 'SCORE' } }),
  });
  const name = created.json.name as string | undefined;
  if (created.status !== 200 || !name) {
    say(
      `- Web: BLOCKED, could not create a reCAPTCHA Enterprise key (HTTP ${created.status}). Console: Google Cloud > Security > reCAPTCHA > Create key (website, domains ${DOMAINS.join(', ')}), then Firebase > App Check > Apps > web app > reCAPTCHA Enterprise > paste the site key > Save.`,
    );
    return;
  }
  siteKey = name.split('/').pop()!;
  const reg = await api(`${AC}/apps/${app.appId}/recaptchaEnterpriseConfig?updateMask=siteKey`, {
    method: 'PATCH',
    body: JSON.stringify({ siteKey }),
  });
  say(
    reg.status === 200
      ? `- Web: created and registered reCAPTCHA Enterprise site key \`${siteKey}\` (public). Add it to the web build as VITE_RECAPTCHA_ENTERPRISE_SITE_KEY.`
      : `- Web: created site key \`${siteKey}\` but BLOCKED registering it in App Check (HTTP ${reg.status}). Console: Firebase > App Check > Apps > web app > reCAPTCHA Enterprise > paste the key > Save.`,
  );
}

async function android() {
  const apps = await api(`${FB}/androidApps`);
  const app = ((apps.json.apps as Array<{ appId: string; packageName?: string }>) ?? []).find((a) => a.packageName === 'com.sindulis.fitmeai');
  if (!app) {
    say(`- Android: BLOCKED, cannot find the Android app (HTTP ${apps.status}).`);
    return;
  }
  const cfg = await api(`${AC}/apps/${app.appId}/playIntegrityConfig`);
  if (cfg.status === 200 && cfg.json.name) {
    say('- Android: Play Integrity registered in App Check');
    return;
  }
  if (!register) {
    say(`- Android: Play Integrity not registered (HTTP ${cfg.status}).`);
    return;
  }
  const reg = await api(`${AC}/apps/${app.appId}/playIntegrityConfig?updateMask=tokenTtl`, { method: 'PATCH', body: JSON.stringify({ tokenTtl: '3600s' }) });
  say(
    reg.status === 200
      ? '- Android: Play Integrity registered now. Note: Play Integrity verifies only installs from Google Play; APKs from the website stay "missing" until the app is on Play.'
      : `- Android: BLOCKED registering Play Integrity (HTTP ${reg.status}). Console: Firebase > App Check > Apps > Android app > Play Integrity > Save (and link the Google Cloud project in Play Console > App integrity).`,
  );
}

async function enforcement() {
  for (const svc of ['firestore.googleapis.com', 'firebasestorage.googleapis.com', 'identitytoolkit.googleapis.com']) {
    const r = await api(`${AC}/services/${svc}`);
    say(`- Enforcement ${svc}: ${r.status === 200 ? String(r.json.enforcementMode ?? 'OFF') : `unknown (HTTP ${r.status})`}`);
  }
  say('- Cloud Functions: enforcement off in code (`ENFORCE_APP_CHECK = false`), calls are counted (monitor mode).');
}

async function counts() {
  if (!getApps().length) initializeApp({ projectId: project });
  const db = getFirestore();
  for (let i = 0; i < 3; i++) {
    const day = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10).replace(/-/g, '');
    const snap = await db.doc(`metrics/appCheck_${day}`).get().catch(() => null);
    const d = (snap?.data() ?? {}) as Record<string, unknown>;
    const parts = ['web', 'android', 'ios'].map((p) => `${p} ${Number(d[`${p}_valid`] ?? 0)} verified / ${Number(d[`${p}_missing`] ?? 0)} missing`);
    say(`- Calls ${day}: ${parts.join('; ')}`);
  }
}

async function main() {
  say(`## App Check (monitor mode): ${project}`);
  for (const step of [web, android, enforcement, counts]) {
    try {
      await step();
    } catch (e) {
      say(`- ${step.name}: could not check (${(e as Error).message.slice(0, 120)})`);
    }
  }
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${lines.join('\n')}\n`);
}

void main();
