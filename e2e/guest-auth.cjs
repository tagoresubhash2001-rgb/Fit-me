/**
 * Sign-in without guest entry (owner decision, Dec 2026), end to end in a browser against the Emulator Suite (same
 * setup as e2e/web-app.cjs). Checks: the first screen offers Google, mobile number and email and no guest entry; a new
 * email account goes welcome -> optional email -> consent (required) -> skip profile -> Home; the session survives a
 * reload; and an EXISTING guest (made directly in the Auth emulator, as the 26 live guests were) still opens the app,
 * sees the prompt to add a phone number or email, can snooze it, and finds "Create an account" in Settings.
 * Screenshots: docs/screenshots/phase-0/web-*.png.
 * Usage: node e2e/guest-auth.cjs [http://127.0.0.1:5173]
 */
const playwright = require('playwright');
const assert = require('assert');
const path = require('path');
const fs = require('fs');
const { appUrl } = require('./helpers.cjs');

const BASE = (process.argv[2] || 'http://127.0.0.1:5173').replace(/\/$/, '');
const ENGINE = process.env.BROWSER || 'chromium';
const OUT = 'docs/screenshots/phase-0';
const AUTH = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1';
fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const browser = await playwright[ENGINE].launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: ENGINE !== 'firefox', hasTouch: true, locale: 'en-IN', timezoneId: 'Asia/Kolkata' });
  const page = await ctx.newPage();
  const shot = (name) => page.screenshot({ path: path.join(OUT, `web-${name}.png`) });
  const errors = [];
  const navigationAbort = /google\.firestore\.v1\.Firestore\/(Listen|Write)\/channel.*access control checks|^(TypeError: )?Importing a module script failed\.$|^(TypeError: )?error loading dynamically imported module: /;
  page.on('pageerror', (e) => !(ENGINE === 'webkit' && navigationAbort.test(e.message)) && errors.push(e.message));
  // The web API key the app uses with the Auth emulator (needed to store an existing guest's session below).
  let apiKey = '';
  page.on('request', (r) => {
    const m = /identitytoolkit\.googleapis\.com\/v1\/accounts:[a-zA-Z]+\?key=([^&]+)/.exec(r.url());
    if (m) apiKey = decodeURIComponent(m[1]);
  });
  const results = [];
  const step = async (name, fn) => {
    try {
      await fn();
      results.push(`PASS ${name}`);
    } catch (e) {
      results.push(`FAIL ${name}: ${String(e.message).split('\n')[0]}`);
      await shot(`fail-${name.replace(/\W+/g, '-')}`).catch(() => undefined);
    }
  };
  const body = () => page.textContent('body');

  await step('sign-in screen: Google, mobile number and email, no guest entry', async () => {
    await page.goto(appUrl(BASE), { waitUntil: 'domcontentloaded' });
    /* First visit on a device: the language screen comes first. */ await page.locator('#language-continue, button:has-text("Continue with email")').first().waitFor({ timeout: 30000 }); if (await page.locator('#language-continue').count()) await page.locator('#language-continue').click();
    await page.getByRole('button', { name: 'Continue with email' }).waitFor({ timeout: 30000 });
    assert((await body()).includes('Continue with Google'), 'Google button must be available');
    assert((await body()).includes('Continue with phone'), 'mobile number sign-in must be on the first screen');
    assert.strictEqual(await page.getByRole('button', { name: 'Get started' }).count(), 0, 'guest entry must be gone');
    assert.strictEqual(await page.locator('#auth-guest').count(), 0, 'guest button must be gone');
    await shot('sign-in');
  });

  await step('mobile number form: send code, back to the first screen', async () => {
    await page.getByRole('button', { name: 'Continue with phone' }).click();
    await page.getByRole('button', { name: 'Send code' }).waitFor();
    await shot('sign-in-phone');
    await page.getByRole('button', { name: 'Back' }).click();
    await page.getByRole('button', { name: 'Continue with phone' }).waitFor();
  });

  const email = `new-${Date.now()}@example.test`;
  await step('new email account: welcome, optional email, consent required, skip profile', async () => {
    await page.getByRole('button', { name: 'Continue with email' }).click();
    await page.getByRole('button', { name: 'New here? Create an account' }).click();
    await page.getByLabel('Your name').fill('Asha');
    await page.getByLabel('Email').fill(email);
    await page.getByRole('textbox', { name: 'Password' }).fill('a-long-test-password');
    await page.getByRole('button', { name: 'Create account' }).click();
    await page.getByText('Welcome to FitMe').waitFor({ timeout: 30000 });
    await page.click('#onboarding-next');
    await page.click('#onboarding-next');
    await page.click('#onboarding-next', { force: true });
    await page.getByText('Please agree to continue').first().waitFor();
    assert.strictEqual(await page.locator('#onboarding-skip').count(), 0, 'no skip on the consent step');
    await page.getByRole('checkbox', { name: /I agree/ }).click();
    await page.getByRole('checkbox', { name: /privacy policy/ }).click();
    await page.click('#onboarding-next');
    await page.locator('#onboarding-skip').waitFor();
    await page.click('#onboarding-skip');
    await page.locator('#home-general-targets').waitFor({ timeout: 30000 });
    assert.strictEqual(await page.locator('#guest-upgrade-prompt').count(), 0, 'no guest prompt for a real account');
    await shot('home-new-account');
  });

  await step('session survives a reload', async () => {
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.locator('#home-general-targets').waitFor({ timeout: 30000 });
  });

  await step('sign out returns to the sign-in screen', async () => {
    await page.goto(`${BASE}/app/settings`);
    await page.getByRole('button', { name: 'Sign out' }).first().click();
    const confirm = page.getByRole('dialog').getByRole('button', { name: 'Sign out' });
    if (await confirm.count()) await confirm.click();
    await page.getByRole('button', { name: 'Continue with email' }).waitFor({ timeout: 20000 });
  });

  await step('existing guest still works and is asked to add a phone number or email', async () => {
    assert(apiKey, 'API key seen in Auth emulator requests');
    const r = await fetch(`${AUTH}/accounts:signUp?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ returnSecureToken: true }),
    });
    assert(r.ok, `anonymous sign-up in emulator ${r.status}`);
    const g = await r.json();
    // Store the guest's session the way the Firebase web SDK does, then reload: the app opens as that guest.
    await page.evaluate(
      async ({ apiKey, g }) => {
        const key = `firebase:authUser:${apiKey}:[DEFAULT]`;
        const now = Date.now();
        const value = {
          uid: g.localId,
          isAnonymous: true,
          emailVerified: false,
          providerData: [],
          stsTokenManager: { refreshToken: g.refreshToken, accessToken: g.idToken, expirationTime: now + Number(g.expiresIn) * 1000 },
          createdAt: String(now),
          lastLoginAt: String(now),
          apiKey,
          appName: '[DEFAULT]',
        };
        await new Promise((resolve, reject) => {
          const req = indexedDB.open('firebaseLocalStorageDb', 1);
          req.onupgradeneeded = () => req.result.createObjectStore('firebaseLocalStorage', { keyPath: 'fbase_key' });
          req.onerror = () => reject(req.error);
          req.onsuccess = () => {
            const tx = req.result.transaction('firebaseLocalStorage', 'readwrite');
            tx.objectStore('firebaseLocalStorage').put({ fbase_key: key, value });
            tx.oncomplete = () => resolve(undefined);
            tx.onerror = () => reject(tx.error);
          };
        });
      },
      { apiKey, g },
    );
    await page.goto(appUrl(BASE), { waitUntil: 'domcontentloaded' });
    await page.getByText('Welcome to FitMe').waitFor({ timeout: 30000 });
    await page.click('#onboarding-next');
    await page.click('#onboarding-next');
    await page.getByRole('checkbox', { name: /I agree/ }).click();
    await page.getByRole('checkbox', { name: /privacy policy/ }).click();
    await page.click('#onboarding-next');
    await page.click('#onboarding-skip');
    await page.locator('#guest-upgrade-prompt').waitFor({ timeout: 30000 });
    await shot('guest-prompt');
    await page.locator('#guest-upgrade-later').click();
    assert.strictEqual(await page.locator('#guest-upgrade-prompt').count(), 0, '"Later" hides the prompt');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.locator('#home-general-targets').waitFor({ timeout: 30000 });
    assert.strictEqual(await page.locator('#guest-upgrade-prompt').count(), 0, 'still snoozed after a reload');
    await page.goto(`${BASE}/app/settings`);
    await page.locator('#guest-create-account').waitFor({ timeout: 20000 });
    assert((await body()).includes('Guest profile on this device'));
  });

  await step('signing out a guest still warns first', async () => {
    await page.getByRole('button', { name: 'Sign out' }).first().click();
    await page.getByText('Sign out of your guest profile?').waitFor();
    await page.locator('#guest-stay').click();
  });

  assert.deepStrictEqual(errors, [], `page errors: ${errors.join(' | ')}`);
  await browser.close();
  console.log(results.join('\n'));
  const failed = results.filter((r) => r.startsWith('FAIL'));
  console.log(`${results.length - failed.length} of ${results.length} passed (${ENGINE})`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
