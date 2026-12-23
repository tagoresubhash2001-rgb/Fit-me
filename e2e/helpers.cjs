/** Shared steps for the end-to-end flows (emulator and live). */
const path = require('path');
const assert = require('assert');
const { devices } = require('playwright');

/** The six target form factors. */
const DEVICES = {
  'iphone-13': { ...devices['iPhone 13'] },
  'pixel-7': { ...devices['Pixel 7'] },
  'ipad-portrait': { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['iPad (gen 7)'].userAgent },
  'ipad-landscape': { viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['iPad (gen 7) landscape'].userAgent },
  laptop: { viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 },
  desktop: { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 },
};

/** Real pointer tap at the element's centre (works inside sheets where the page scroll is locked). */
/** The member app lives at /app/ on the web. */
const appUrl = (base) => (/\/app\/?$/.test(base) ? base : `${base.replace(/\/$/, '')}/app/`);

async function tap(page, locator) {
  await locator.waitFor();
  await locator.scrollIntoViewIfNeeded();
  const b = await locator.boundingBox();
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
}

/** First visit on a device: the language screen comes before sign-in. Keeps the selected language and continues. */
async function passLanguage(page) {
  await page.locator('#language-continue, button:has-text("Continue with email")').first().waitFor({ timeout: 30000 });
  if (await page.locator('#language-continue').count()) await page.locator('#language-continue').click();
}

async function signUp(page, base, email, name = 'Ravi') {
  await page.goto(appUrl(base), { waitUntil: 'domcontentloaded' });
  await passLanguage(page);
  await page.getByRole('button', { name: 'Continue with email' }).click();
  await page.getByRole('button', { name: 'New here? Create an account' }).click();
  await page.getByLabel('Your name').fill(name);
  await page.getByLabel('Email').fill(email);
  await page.getByRole('textbox', { name: 'Password' }).fill('a-long-test-password');
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.getByText('Choose your language').waitFor({ timeout: 30000 });
}

/** Onboarding with every new control: DOB dropdowns, unit switching, multi-goal, allergy chips, country to state. */
/** Welcome (language), optional email (skipped), consent: the first three onboarding steps since Dec 2026. */
async function onboardIntro(page, email = '') {
  await page.click('#onboarding-next');
  if (email) await page.getByLabel('Email (optional)').fill(email);
  await page.click('#onboarding-next');
  await page.getByRole('checkbox', { name: /I agree/ }).click();
  await page.getByRole('checkbox', { name: /privacy policy/ }).click();
  await page.click('#onboarding-next');
}

async function onboard(page) {
  await onboardIntro(page);
  await page.getByLabel('Day', { exact: true }).waitFor();
  await page.getByLabel('Day', { exact: true }).selectOption('15');
  await page.getByLabel('Month', { exact: true }).selectOption('2');
  await page.getByLabel('Year', { exact: true }).selectOption('1994');
  await page.getByText('Age 32').waitFor();
  await page.getByRole('radio', { name: 'Male', exact: true }).click();
  await page.getByLabel('Height: Unit').selectOption('ftin');
  await page.getByLabel('Height (ft)').fill('5');
  await page.getByLabel('Height (in)').fill('9');
  await page.getByLabel('Height: Unit').selectOption('cm');
  await page.getByLabel('Height (cm)').fill('175');
  await page.getByLabel('Current weight: Unit').selectOption('lb');
  await page.getByLabel('Current weight (lb)').fill('171.96');
  await page.getByLabel('Current weight: Unit').selectOption('kg');
  assert.strictEqual(await page.getByLabel('Current weight (kg)').inputValue(), '78');
  await page.click('#onboarding-next');
  await page.getByText('Recommended for you').first().waitFor();
  const lose = page.getByRole('checkbox', { name: /^Lose weight/ });
  if ((await lose.getAttribute('aria-checked')) !== 'true') await lose.click();
  await page.getByRole('checkbox', { name: /^Gain weight/ }).click();
  await page.getByText(/cannot be chosen together/).waitFor();
  await page.getByRole('checkbox', { name: /^Sleep better/ }).click();
  await page.getByLabel('Target weight (kg)').fill('72');
  await page.getByRole('radio', { name: /Moderately active/ }).click();
  await page.click('#onboarding-next');
  await page.getByRole('button', { name: 'Peanuts' }).click();
  await page.getByLabel('Type another allergy').fill('Mango');
  await page.getByLabel('Type another allergy').press('Enter');
  await page.getByRole('button', { name: 'Remove Mango' }).waitFor();
  await page.click('#onboarding-next');
  await page.click('#onboarding-next');
  await page.getByRole('button', { name: 'Country' }).click();
  await page.getByRole('combobox').fill('india');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'State or region' }).click();
  await page.getByRole('combobox').fill('telan');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'State or region' }).getByText('Telangana').waitFor();
  await page.click('#onboarding-next');
  await page.getByText('Your daily targets').waitFor();
  assert((await page.textContent('body')).includes('2164'), 'expected 2164 kcal target');
  await page.click('#onboarding-finish');
  await page.locator('#card-calories').waitFor({ timeout: 30000 });
}

/** No horizontal page scroll at this size. */
async function assertNoHorizontalScroll(page, label) {
  const { sw, cw } = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  assert(sw <= cw + 1, `${label}: horizontal scroll (${sw} > ${cw})`);
}

module.exports = { DEVICES, tap, signUp, onboard, onboardIntro, assertNoHorizontalScroll, path };

async function signIn(page, base, email) {
  await page.goto(appUrl(base), { waitUntil: 'domcontentloaded' });
  await passLanguage(page);
  await page.getByRole('button', { name: 'Continue with email' }).click();
  await page.getByLabel('Email').fill(email);
  await page.getByRole('textbox', { name: 'Password' }).fill('a-long-test-password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.locator('#card-calories').waitFor({ timeout: 30000 });
}
module.exports.signIn = signIn;
module.exports.passLanguage = passLanguage;
module.exports.appUrl = appUrl;

/**
 * Emulator only: marks the account's email as verified (as clicking the verification link would), then signs out
 * and in again so the app sees the verified account. Free stages start only for a verified email (guest trial abuse
 * fix), so tests of Pro screens need this. Waits until the server has started the free stages.
 */
async function verifyEmailAndSignIn(page, base, email) {
  const auth = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1';
  const signInRes = await fetch(`${auth}/accounts:signInWithPassword?key=fake-api-key`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'a-long-test-password', returnSecureToken: true }),
  });
  assert(signInRes.ok, `emulator sign-in ${signInRes.status}`);
  const { localId } = await signInRes.json();
  const upd = await fetch(`${auth}/projects/demo-fitmeai/accounts:update`, {
    method: 'POST',
    headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: JSON.stringify({ localId, emailVerified: true }),
  });
  assert(upd.ok, `verify email ${upd.status}`);
  await page.goto(`${appUrl(base)}settings`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Sign out' }).last().click();
  await page.getByRole('button', { name: 'Continue with email' }).waitFor({ timeout: 20000 });
  await signIn(page, base, email);
  const docUrl = `http://127.0.0.1:8080/v1/projects/demo-fitmeai/databases/(default)/documents/access/${localId}`;
  for (let i = 0; i < 40; i++) {
    const r = await fetch(docUrl, { headers: { Authorization: 'Bearer owner' } });
    if (r.ok) {
      const d = await r.json();
      if (d.fields?.pendingIdentity?.booleanValue !== true && d.fields?.eligible?.booleanValue === true) return localId;
    }
    await page.waitForTimeout(500);
  }
  throw new Error('free stages did not start after email verification');
}
module.exports.verifyEmailAndSignIn = verifyEmailAndSignIn;

/**
 * A new person since guest entry closed (Dec 2026): creates an email account with a unique address and stops at the
 * first onboarding step, where the guest entry used to land.
 */
async function newAccount(page, base, tag = 'e2e') {
  const email = `${tag}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
  await signUp(page, base, email);
  return email;
}
module.exports.newAccount = newAccount;
/** The sign-in screen (shown after signing out or deleting the account). */
module.exports.SIGNED_OUT = 'Continue with email';
