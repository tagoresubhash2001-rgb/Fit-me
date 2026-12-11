/**
 * Phase 0 (Dec 2026): guest entry with Firebase Anonymous Auth, end to end in a browser against the Emulator Suite
 * (same setup as e2e/web-app.cjs). Checks: Google sign-in is available, "Get started" makes a guest, welcome -> optional email
 * -> consent -> skip profile, general targets on Home, contact email in Settings (not verified, not a login), the
 * guest session survives a reload, signing out warns first, and returning users still find email sign-in.
 * Screenshots: docs/screenshots/phase-0/web-*.png.
 * Usage: node e2e/guest-auth.cjs [http://127.0.0.1:5173]
 */
const playwright = require('playwright');
const assert = require('assert');
const path = require('path');
const fs = require('fs');
const { onboardIntro, appUrl } = require('./helpers.cjs');

const BASE = (process.argv[2] || 'http://127.0.0.1:5173').replace(/\/$/, '');
const ENGINE = process.env.BROWSER || 'chromium';
const OUT = 'docs/screenshots/phase-0';
fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const browser = await playwright[ENGINE].launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: ENGINE !== 'firefox', hasTouch: true, locale: 'en-IN', timezoneId: 'Asia/Kolkata' });
  const page = await ctx.newPage();
  const shot = (name) => page.screenshot({ path: path.join(OUT, `web-${name}.png`) });
  const errors = [];
  // WebKit reports Firestore streams cancelled by a page reload as page errors; same filter as web-app.cjs.
  const navigationAbort = /google\.firestore\.v1\.Firestore\/(Listen|Write)\/channel.*access control checks|^TypeError: Importing a module script failed\.$/;
  page.on('pageerror', (e) => !(ENGINE === 'webkit' && navigationAbort.test(e.message)) && errors.push(e.message));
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

  await step('sign-in screen: Get started and Google sign-in available', async () => {
    await page.goto(appUrl(BASE), { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Get started' }).waitFor({ timeout: 30000 });
    assert((await body()).includes('Continue with Google'), 'Google button must be available');
    await shot('sign-in');
    await page.getByRole('button', { name: 'I already have an account' }).click();
    await page.getByRole('button', { name: 'Continue with email' }).waitFor();
    assert((await body()).includes('Continue with Google'), 'Google button must be available for returning users too');
    await shot('returning');
    await page.getByRole('button', { name: 'Back' }).click();
  });

  await step('guest entry: welcome, optional email, consent required, skip profile', async () => {
    await page.getByRole('button', { name: 'Get started' }).click();
    await page.getByText('Welcome to FitMe').waitFor({ timeout: 30000 });
    await shot('onboarding-welcome');
    await page.click('#onboarding-next');
    await page.getByLabel('Email (optional)').fill('not-an-email');
    // The button looks faded (aria-disabled) while the form is invalid; a tap still shows why.
    await page.click('#onboarding-next', { force: true });
    await page.getByText('Please enter a valid email').waitFor();
    await page.getByLabel('Email (optional)').fill('Guest.Person@Example.test');
    await shot('onboarding-email');
    await page.click('#onboarding-next');
    // Consent cannot be skipped.
    await page.click('#onboarding-next', { force: true });
    await page.getByText('Please agree to continue').first().waitFor();
    assert.strictEqual(await page.locator('#onboarding-skip').count(), 0, 'no skip on the consent step');
    await page.getByRole('checkbox', { name: /I agree/ }).click();
    await page.getByRole('checkbox', { name: /privacy policy/ }).click();
    await shot('onboarding-consent');
    await page.click('#onboarding-next');
    await page.locator('#onboarding-skip').waitFor();
    await page.click('#onboarding-skip');
    await page.locator('#home-general-targets').waitFor({ timeout: 30000 });
    await page.locator('#card-calories').waitFor();
    assert((await body()).includes('Good '), 'greeting without a name');
    await page.waitForTimeout(1200);
    await shot('home-general-targets');
  });

  await step('guest session survives a reload', async () => {
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.locator('#home-general-targets').waitFor({ timeout: 30000 });
  });

  await step('Settings: guest profile and contact email (lower case, not a login)', async () => {
    await page.goto(`${BASE}/app/settings`);
    await page.locator('#settings-contact-email').waitFor({ timeout: 20000 });
    assert((await page.textContent('#settings-contact-email')).includes('guest.person@example.test'));
    assert((await body()).includes('Guest profile on this device'));
    await shot('settings-guest');
  });

  await step('"Add my details" opens the profile editor', async () => {
    await page.goto(`${BASE}/app/`);
    await page.locator('#home-general-targets').getByRole('button', { name: 'Add my details' }).click();
    await page.locator('#profile-save').waitFor({ timeout: 20000 });
    await page.keyboard.press('Escape');
  });

  await step('signing out a guest warns first; "Stay signed in" keeps the session', async () => {
    await page.goto(`${BASE}/app/settings`);
    await page.getByRole('button', { name: 'Sign out' }).first().click();
    await page.getByText('Sign out of your guest profile?').waitFor();
    await shot('guest-sign-out-warning');
    await page.locator('#guest-stay').click();
    await page.waitForTimeout(500);
    assert((await body()).includes('Guest profile on this device'), 'still signed in');
    await page.getByRole('button', { name: 'Sign out' }).first().click();
    await page.locator('#guest-signout-confirm').click();
    await page.getByRole('button', { name: 'Get started' }).waitFor({ timeout: 20000 });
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
