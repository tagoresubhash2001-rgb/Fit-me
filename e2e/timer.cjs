/**
 * Phase 2 (2.4.0): workout timer and route recovery in a browser against the Emulator Suite (same set-up as
 * e2e/web-app.cjs). Checks: a custom interval timer runs, survives a page reload (state from timestamps), pauses and
 * resumes, finishes, and is saved as a workout labelled "Estimated"; a route in progress comes back after a reload.
 * Screenshots: docs/screenshots/phase-2/web-*.png.
 * Usage: node e2e/timer.cjs [http://127.0.0.1:5173]
 */
const playwright = require('playwright');
const assert = require('assert');
const path = require('path');
const fs = require('fs');
const { onboardIntro, newAccount } = require('./helpers.cjs');

const BASE = (process.argv[2] || 'http://127.0.0.1:5173').replace(/\/$/, '');
const ENGINE = process.env.BROWSER || 'chromium';
const OUT = 'docs/screenshots/phase-2';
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
  const text = (sel) => page.locator(sel).textContent();

  // New account with a skipped profile (the most common new user).
  await newAccount(page, BASE);
  await onboardIntro(page);
  await page.locator('#onboarding-skip').click();
  await page.locator('#home-general-targets').waitFor({ timeout: 30000 });

  await step('timer: presets and a custom interval timer start', async () => {
    await page.goto(`${BASE}/app/workouts`);
    await page.locator('#open-timer').click();
    await page.locator('#timer-panel').waitFor();
    await page.getByText('HIIT 20 / 10').waitFor();
    await shot('timer-presets');
    await page.getByText('Custom timer').click();
    // 2 rounds of 15 s work, 5 s rest, no get-ready time (30 s of work: the shortest that can be saved).
    await page.locator('#timer-workSec').fill('15');
    await page.locator('#timer-restSec').fill('5');
    await page.locator('#timer-rounds').fill('2');
    await page.locator('#timer-prepSec').fill('0');
    await page.locator('#timer-start').click();
    await page.locator('#timer-clock').waitFor();
    assert.strictEqual(await text('#timer-phase'), 'Work');
    assert.strictEqual(await text('#timer-round'), 'Round 1 of 2');
    await shot('timer-running');
  });

  await step('timer: a reload keeps the timer at the right place', async () => {
    await page.waitForTimeout(16000); // into the rest block
    await page.reload();
    await page.locator('#timer-clock').waitFor({ timeout: 20000 });
    const phase = await text('#timer-phase');
    assert(phase === 'Rest' || phase === 'Work', `after reload the phase is ${phase}`);
    if (phase === 'Work') assert.strictEqual(await text('#timer-round'), 'Round 2 of 2');
  });

  await step('timer: pause freezes the clock, resume continues', async () => {
    await page.locator('#timer-pause').click();
    const a = await text('#timer-clock');
    await page.waitForTimeout(2000);
    assert.strictEqual(await text('#timer-clock'), a, 'clock moved while paused');
    await page.locator('#timer-resume').click();
  });

  await step('timer: finishes and saves an estimated workout', async () => {
    await page.locator('#timer-save').waitFor({ timeout: 40000 });
    assert.strictEqual(await text('#timer-phase'), 'Done');
    await shot('timer-done');
    await page.locator('#timer-save').click();
    await page.locator('#timer-panel').waitFor({ state: 'detached', timeout: 10000 });
    await page.getByRole('tab', { name: 'History' }).click();
    await page.getByText('Intervals').first().waitFor({ timeout: 10000 });
    await page.locator('[data-provenance="estimated"]').first().waitFor();
    await shot('timer-history');
  });

  await step('route: an unfinished route comes back after the app restarts', async () => {
    await page.evaluate(() =>
      localStorage.setItem(
        'fitme_active_route',
        JSON.stringify({
          activity: 'run',
          points: [
            { lat: 17.385, lng: 78.4867, accuracy: 5, t: Date.now() - 60000 },
            { lat: 17.386, lng: 78.4877, accuracy: 5, t: Date.now() - 30000 },
          ],
          movingMs: 60000,
          savedAt: Date.now(),
        }),
      ),
    );
    await page.goto(`${BASE}/app/workouts`);
    await page.locator('#route-recovered').waitFor({ timeout: 20000 });
    assert.strictEqual(await text('#route-time'), '01:00');
    await shot('route-recovered');
    await page.locator('#route-discard').click();
    assert.strictEqual(await page.evaluate(() => localStorage.getItem('fitme_active_route')), null);
  });

  results.forEach((r) => console.log(r));
  if (errors.length) console.log('page errors:', errors.join(' | '));
  const failed = results.filter((r) => r.startsWith('FAIL')).length;
  console.log(`${results.length - failed} of ${results.length} passed (${ENGINE})`);
  await browser.close();
  process.exit(failed || errors.length ? 1 : 0);
})();
