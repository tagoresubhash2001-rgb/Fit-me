/**
 * Phase 3 (2.5.0): exercise library in a browser against the Emulator Suite (same set-up as e2e/web-app.cjs).
 * Checks: search by another (regional) name, the Indian and sports filters, logging the same exercise twice with a
 * heavier weight gives a "new personal best", and the exercise detail shows the user's real bests.
 * Screenshots: docs/screenshots/phase-3/web-*.png.
 * Usage: node e2e/exercises.cjs [http://127.0.0.1:5173]
 */
const playwright = require('playwright');
const assert = require('assert');
const path = require('path');
const fs = require('fs');
const { onboardIntro, newAccount } = require('./helpers.cjs');

const BASE = (process.argv[2] || 'http://127.0.0.1:5173').replace(/\/$/, '');
const ENGINE = process.env.BROWSER || 'chromium';
const OUT = 'docs/screenshots/phase-3';
fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const browser = await playwright[ENGINE].launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: ENGINE !== 'firefox', hasTouch: true, locale: 'en-IN', timezoneId: 'Asia/Kolkata' });
  const page = await ctx.newPage();
  const shot = (name) => page.screenshot({ path: path.join(OUT, `web-${name}.png`) });
  const errors = [];
  const navigationAbort = /google\.firestore\.v1\.Firestore\/(Listen|Write)\/channel.*access control checks|^(TypeError: )?Importing a module script failed\.$|^(TypeError: )?error loading dynamically imported module: /;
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
  const BAITHAK = 'Baithak (Hindu squat)';

  await newAccount(page, BASE);
  await onboardIntro(page);
  await page.locator('#onboarding-skip').click();
  await page.locator('#home-general-targets').waitFor({ timeout: 30000 });

  await step('library: search finds an exercise by its regional name', async () => {
    await page.goto(`${BASE}/app/workouts`);
    await page.getByRole('tab', { name: 'Exercise library' }).click();
    await page.getByRole('searchbox', { name: 'Search exercises' }).fill('bethak');
    await page.getByText(BAITHAK).first().waitFor({ timeout: 20000 });
    await shot('search-regional');
    await page.getByText(BAITHAK).first().click();
    await page.locator('#exercise-aliases').waitFor();
    assert.match(await page.locator('#exercise-aliases').textContent(), /hindu squat/);
    await page.locator('#exercise-bests').getByText('Finish a workout with this exercise').waitFor();
    await page.getByRole('button', { name: 'Close' }).last().click();
  });

  await step('library: Indian and sports filters', async () => {
    await page.getByRole('searchbox', { name: 'Search exercises' }).fill('');
    await page.getByRole('button', { name: 'Indian traditional', exact: true }).click();
    await page.getByText('Dand (Hindu push-up)').first().waitFor();
    assert.strictEqual(await page.getByText('Kabaddi').count(), 0, 'sports shown under Indian');
    await page.getByRole('button', { name: 'Sports', exact: true }).click();
    await page.getByText('Kabaddi').first().waitFor();
    await shot('filter-sports');
  });

  const logSession = async (weight) => {
    await page.getByRole('tab', { name: 'Start workout' }).click();
    await page.getByRole('button', { name: 'Start workout' }).last().click();
    await page.getByRole('button', { name: 'Add exercise' }).last().click();
    const sheet = page.getByRole('dialog');
    await sheet.getByRole('searchbox', { name: 'Search exercises' }).fill('bethak');
    await sheet.getByRole('button', { name: 'Add exercise' }).first().click();
    await page.getByRole('textbox', { name: 'Reps' }).first().fill('10');
    await page.getByRole('textbox', { name: 'Weight (kg)' }).first().fill(String(weight));
    await page.getByRole('button', { name: 'Done', pressed: false }).first().click();
    await page.getByRole('button', { name: 'Finish workout' }).click();
  };

  await step('personal best: a heavier set than before is celebrated', async () => {
    await logSession(10);
    await page.getByText('Workout saved').first().waitFor({ timeout: 10000 });
    assert.strictEqual(await page.getByText(/New personal best/).count(), 0, 'first workout must not claim a record');
    await page.waitForTimeout(1500);
    await logSession(20);
    await page.getByText(`New personal best: ${BAITHAK}`).first().waitFor({ timeout: 10000 });
    await shot('new-best');
  });

  await step('personal best: the exercise shows the real bests', async () => {
    await page.getByRole('tab', { name: 'Exercise library' }).click();
    await page.getByRole('searchbox', { name: 'Search exercises' }).fill('baithak');
    await page.getByText(BAITHAK).first().click();
    const bests = page.locator('#exercise-bests');
    await bests.getByText('Heaviest weight').waitFor({ timeout: 10000 });
    const txt = await bests.textContent();
    assert.match(txt, /20\s*kg/, `bests: ${txt}`);
    assert.match(txt, /~26\.5\s*kg/, `estimated 1RM (20 kg x 10): ${txt}`);
    assert.match(txt, /10/, `reps: ${txt}`);
    await shot('bests');
  });

  results.forEach((r) => console.log(r));
  if (errors.length) console.log('page errors:', errors.join(' | '));
  const failed = results.filter((r) => r.startsWith('FAIL')).length;
  console.log(`${results.length - failed} of ${results.length} passed (${ENGINE})`);
  await browser.close();
  process.exit(failed || errors.length ? 1 : 0);
})();
