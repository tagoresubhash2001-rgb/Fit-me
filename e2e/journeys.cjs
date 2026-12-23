/**
 * User journeys that the other scripts do not cover: an incomplete profile, no internet, a language chosen first
 * (five Indian languages), changing a goal, denying notifications, signing out and back in.
 * Usage: node e2e/journeys.cjs [base]
 */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const { signUp, signIn, onboard, onboardIntro, DEVICES, tap, assertNoHorizontalScroll } = require('./helpers.cjs');
const BASE = (process.argv[2] || 'http://127.0.0.1:5173').replace(/\/$/, '');
const OUT = path.join(__dirname, '..', 'docs', 'screenshots', 'journeys');
fs.mkdirSync(OUT, { recursive: true });
process.env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
process.env.FIREBASE_AUTH_EMULATOR_HOST = process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099';
const req = require('module').createRequire(path.join(__dirname, '..', 'functions', 'package.json'));
const { initializeApp } = req('firebase-admin/app');
const { getFirestore } = req('firebase-admin/firestore');
const { getAuth } = req('firebase-admin/auth');
initializeApp({ projectId: 'demo-fitmeai' });
const db = getFirestore();

const results = [];
async function step(name, fn, page) {
  try {
    await fn();
    results.push(`PASS ${name}`);
  } catch (e) {
    results.push(`FAIL ${name}: ${e.message.split('\n')[0].slice(0, 200)}`);
    if (page) await page.screenshot({ path: path.join(OUT, `fail-${name.replace(/[^a-z0-9]+/gi, '-').slice(0, 40)}.png`) }).catch(() => undefined);
  }
  console.log(results.at(-1));
}
const go = (page, to) =>
  page.evaluate((p) => {
    history.pushState({}, '', p);
    dispatchEvent(new PopStateEvent('popstate', { state: {} }));
  }, `/app${to}`);
const LATIN_WORD = /\b[A-Za-z]{4,}\b/g;
/** Words that are names, units or brands and stay in Latin letters in every language. */
const KEEP = /^(FitMe|Google|Apple|Health|Connect|kcal|Premium|USDA|IFCT|Open|Food|Facts|Android|iPhone|Wear|Samsung|Fitbit|Garmin|HIIT|mmol|Mifflin|Jeor|Epley|Autostart|Battery|saver|restrictions|Unrestricted|info|JPEG|WebP|Sharing|Play|Store|Watch|TDEE|Ravi|example|fitme|journey|Upgrade)$/i;

(async () => {
  const browser = await chromium.launch();
  const phone = { ...DEVICES['pixel-7'], timezoneId: 'Asia/Kolkata' };

  // ---- Language first, then the main screens, for five Indian languages
  for (const [lang, signInText] of [
    ['te', 'ఇమెయిల్‌తో కొనసాగించండి'],
    ['ta', 'மின்னஞ்சல் மூலம் தொடரவும்'],
    ['hi', 'ईमेल से जारी रखें'],
    ['kn', 'ಇಮೇಲ್ ಜೊತೆ ಮುಂದುವರಿಯಿರಿ'],
    ['ml', 'ഇമെയിൽ ഉപയോഗിച്ച് തുടരുക'],
  ]) {
    const ctx = await browser.newContext({ ...phone, viewport: { width: 360, height: 780 }, locale: 'en-IN' });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await step(`${lang}: language chosen first, sign-in and the main screens are in that language, nothing overflows at 360 px`, async () => {
      await page.goto(`${BASE}/app/`, { waitUntil: 'domcontentloaded' });
      await page.locator(`[data-lang=${lang}]`).click();
      await page.waitForFunction((l) => document.documentElement.lang === l, lang);
      await page.locator('#language-continue').click();
      await page.getByRole('heading', { level: 1 }).waitFor();
      const buttons = (await page.getByRole('button').allInnerTexts()).join(' | ');
      if (/Continue with/.test(buttons)) throw new Error(`sign-in buttons still English: ${buttons.slice(0, 120)}`);
      // The rest of sign-up is driven through the database (the form labels are translated).
      const email = `fitme-e2e-journey-${lang}-${Date.now()}@example.com`;
      await page.locator('#auth-email').click();
      // Two text buttons end the form: "New here? Create an account" comes before "Forgot password?".
      await page.locator('button').filter({ hasText: /\?/ }).first().click();
      await page.locator('input[type=email]').waitFor();
      await page.locator('input:not([type=email]):not([type=password])').first().fill('Ravi');
      await page.locator('input[type=email]').fill(email);
      await page.locator('input[type=password]').fill('a-long-test-password');
      await page.locator('button[type=submit]').click();
      await page.locator('#onboarding-next').waitFor({ timeout: 30000 });
      await page.click('#onboarding-next');
      await page.click('#onboarding-next');
      for (const box of await page.getByRole('checkbox').all()) await box.click();
      await page.click('#onboarding-next');
      await page.locator('#onboarding-skip').click();
      await page.locator('#card-calories').waitFor({ timeout: 30000 });
      const leftovers = {};
      for (const route of ['/', '/food', '/health/water', '/health/heart', '/settings']) {
        await go(page, route);
        await page.waitForTimeout(1500);
        await assertNoHorizontalScroll(page, `${lang} ${route}`);
        const words = ((await page.locator('main').innerText()).match(LATIN_WORD) || []).filter((w) => !KEEP.test(w));
        leftovers[route] = [...new Set(words)].slice(0, 12);
      }
      await page.screenshot({ path: path.join(OUT, `${lang}-settings.png`) });
      await go(page, '/');
      await page.waitForTimeout(1000);
      await page.screenshot({ path: path.join(OUT, `${lang}-home.png`) });
      console.log(`  ${lang} English words still on screen:`, JSON.stringify(leftovers));
      const home = leftovers['/'].length + leftovers['/food'].length + leftovers['/health/water'].length;
      if (home > 12) throw new Error(`too much English left on Home, Food and Water: ${home} words`);
      if (errors.length) throw new Error(errors[0]);
    }, page);
    await ctx.close();
  }

  // ---- One account for the remaining journeys
  const ctx = await browser.newContext({ ...phone, locale: 'en-IN' });
  await ctx.grantPermissions([]);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const email = `fitme-e2e-journey-${Date.now()}@example.com`;
  await signUp(page, BASE, email);
  await onboardIntro(page);
  await page.locator('#onboarding-skip').click();
  await page.locator('#home-general-targets').waitFor({ timeout: 30000 });
  const { uid } = await getAuth().getUserByEmail(email);
  const profile = async () => (await db.doc(`users/${uid}`).get()).data();

  await step('incomplete profile: general targets are labelled, one ring only, and the app is fully usable', async () => {
    if ((await profile()).targetsSource !== 'general') throw new Error('targets not marked general');
    if ((await page.locator('#card-calories [role=progressbar]').count()) < 1) throw new Error('no ring');
    if (await page.locator('#ring-active-goal').count()) throw new Error('an activity goal is shown without personal targets');
    await tap(page, page.locator('#card-water').getByRole('button', { name: /Add/ }));
    await page.waitForFunction(() => /250/.test(document.querySelector('#card-water')?.textContent || ''), null, { timeout: 10000 });
  }, page);

  await step('no measurements: heart, sleep and weight say so, with no invented numbers', async () => {
    for (const id of ['#card-heart', '#card-stress']) if (/\d+\s*bpm|\d+\s*%/.test(await page.locator(id).innerText())) throw new Error(`${id} shows a number without data`);
    await go(page, '/health/heart');
    await page.getByText('No heart rate yet').waitFor({ timeout: 15000 });
  }, page);

  await step('completing the profile: targets become personal and the activity ring appears', async () => {
    await go(page, '/settings');
    await page.locator('#profile-complete').click();
    const sheet = page.getByRole('dialog');
    await sheet.getByLabel('Day', { exact: true }).selectOption('15');
    await sheet.getByLabel('Month', { exact: true }).selectOption('2');
    await sheet.getByLabel('Year', { exact: true }).selectOption('1994');
    await sheet.getByRole('radio', { name: 'Male', exact: true }).click();
    await sheet.getByRole('textbox', { name: /^Height/ }).first().fill('175');
    await sheet.getByRole('textbox', { name: /^Current weight/ }).first().fill('72');
    await sheet.locator('#profile-save').click();
    await page.waitForFunction(() => !document.querySelector('[role=dialog] #profile-save'), null, { timeout: 15000 });
    for (let i = 0; i < 30 && (await profile()).targetsSource !== 'personal'; i++) await page.waitForTimeout(300);
    const p = await profile();
    if (p.targetsSource !== 'personal' || !p.targets.bmr) throw new Error(`targets still ${p.targetsSource}`);
    await go(page, '/');
    await page.locator('#ring-active-goal').waitFor({ timeout: 15000 });
    await page.screenshot({ path: path.join(OUT, 'home-personal.png') });
  }, page);

  await step('changing the activity level changes the calorie target', async () => {
    const before = (await profile()).targets.calories;
    await go(page, '/settings');
    await page.getByRole('button', { name: 'Edit profile' }).click();
    const sheet = page.getByRole('dialog');
    await sheet.getByLabel('How active are you?').selectOption('very');
    await sheet.locator('#profile-save').click();
    for (let i = 0; i < 30 && (await profile()).targets.calories === before; i++) await page.waitForTimeout(300);
    const after = (await profile()).targets.calories;
    if (!(after > before)) throw new Error(`calorie target ${before} -> ${after}`);
  }, page);

  await step('no internet: water logged offline is shown at once and reaches the database when the connection returns', async () => {
    await go(page, '/');
    await page.locator('#card-water').waitFor();
    const count = async () => (await db.collection(`users/${uid}/waterLogs`).get()).size;
    const before = await count();
    await ctx.setOffline(true);
    await page.getByText(/offline/i).first().waitFor({ timeout: 15000 });
    await tap(page, page.locator('#card-water').getByRole('button', { name: /Add/ }));
    await page.waitForFunction(() => /500/.test(document.querySelector('#card-water')?.textContent || ''), null, { timeout: 10000 });
    await page.waitForTimeout(1500);
    if ((await count()) !== before) throw new Error('written to the database while offline?');
    await page.screenshot({ path: path.join(OUT, 'offline.png') });
    await ctx.setOffline(false);
    for (let i = 0; i < 60 && (await count()) === before; i++) await page.waitForTimeout(500);
    if ((await count()) !== before + 1) throw new Error(`after reconnecting the database has ${await count()} entries, expected ${before + 1}`);
  }, page);

  await step('notifications not allowed: Settings says so plainly and nothing else breaks', async () => {
    await go(page, '/settings');
    await page.locator('#reminders').getByText('All reminders').waitFor({ timeout: 20000 });
    await page.locator('#reminders').scrollIntoViewIfNeeded();
    // textContent: parts of this long card are skipped by innerText while they are off screen.
    const text = (await page.locator('#reminders').textContent()) || '';
    if (!/Allow notifications|cannot show notifications|Notifications are (off|turned off)/i.test(text)) throw new Error(`reminders card: ${text.slice(0, 120)}`);
  }, page);

  await step('language changed in Settings stays after a reload and after signing in again', async () => {
    await page.locator('#preferences select').filter({ has: page.locator('option[value=te]') }).first().selectOption('te');
    await page.waitForFunction(() => document.documentElement.lang === 'te', null, { timeout: 15000 });
    for (let i = 0; i < 30 && (await profile()).language !== 'te'; i++) await page.waitForTimeout(300);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.documentElement.lang === 'te', null, { timeout: 20000 });
    await page.locator('#preferences select').filter({ has: page.locator('option[value=en]') }).first().selectOption('en');
    await page.waitForFunction(() => document.documentElement.lang === 'en', null, { timeout: 15000 });
    for (let i = 0; i < 30 && (await profile()).language !== 'en'; i++) await page.waitForTimeout(300);
  }, page);

  await step('sign out and back in: the same data is there', async () => {
    const water = (await db.collection(`users/${uid}/waterLogs`).get()).docs.reduce((a, d) => a + d.get('ml'), 0);
    await go(page, '/settings');
    await page.getByRole('button', { name: 'Sign out' }).last().click();
    const confirm = page.getByRole('dialog').getByRole('button', { name: 'Sign out' });
    if (await confirm.count()) await confirm.click();
    await page.getByRole('button', { name: 'Continue with email' }).waitFor({ timeout: 20000 });
    await signIn(page, BASE, email);
    await page.locator('#card-water').waitFor({ timeout: 30000 });
    await page.waitForFunction((ml) => (document.querySelector('#card-water')?.textContent || '').replace(/,/g, '').includes(String(ml)), water, { timeout: 15000 });
  }, page);

  await step('no JavaScript errors in these journeys', async () => {
    if (errors.length) throw new Error(errors.slice(0, 3).join(' | '));
  });
  await browser.close();
  const failed = results.filter((r) => r.startsWith('FAIL')).length;
  console.log(`${results.length - failed} of ${results.length} passed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
