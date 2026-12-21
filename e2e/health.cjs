/**
 * Phase 5 (2.7.0): steps, health metrics and devices in a browser against the Emulator Suite.
 * The web has no Health Connect / Apple Health, so this checks the honest parts: a manual step entry is labelled
 * "Manual", trends count one source per day, every device metric says "Not available from your device" instead of
 * a number, the watch list marks brands "Awaiting hardware check", and the walk reminder can be switched on.
 * Screenshots: docs/screenshots/phase-5/web-*.png.
 * Usage: node e2e/health.cjs [http://127.0.0.1:5173]
 */
const playwright = require('playwright');
const assert = require('assert');
const path = require('path');
const fs = require('fs');
const { onboardIntro, newAccount } = require('./helpers.cjs');

const BASE = (process.argv[2] || 'http://127.0.0.1:5173').replace(/\/$/, '');
const ENGINE = process.env.BROWSER || 'chromium';
const OUT = 'docs/screenshots/phase-5';
fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const browser = await playwright[ENGINE].launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: ENGINE !== 'firefox', hasTouch: true, locale: 'en-IN', timezoneId: 'Asia/Kolkata' });
  const page = await ctx.newPage();
  const shot = (name) => page.screenshot({ path: path.join(OUT, `web-${name}.png`), fullPage: false });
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

  await newAccount(page, BASE);
  await onboardIntro(page);
  await page.locator('#onboarding-skip').click();
  await page.locator('#home-general-targets').waitFor({ timeout: 30000 });

  await step('steps: a manual entry is counted once and labelled Manual', async () => {
    await page.goto(`${BASE}/app/health/steps`);
    const trends = page.locator('#step-trends');
    await trends.waitFor({ timeout: 20000 });
    await page.getByRole('textbox', { name: 'Steps', exact: true }).fill('9000');
    await page.getByRole('button', { name: 'Save', exact: true }).last().click();
    await page.locator('[data-stat="total"]').getByText('9,000').waitFor({ timeout: 10000 });
    await page.locator('[data-provenance="manual"]').first().waitFor();
    // Distance comes from steps and height: labelled as an estimate.
    await page.locator('[data-stat="distance"] [data-provenance="estimated"]').waitFor();
    assert.match(await page.locator('#steps-hourly').textContent(), /Health Connect or Apple Health/);
    await trends.scrollIntoViewIfNeeded();
    await shot('steps');
  });

  await step('metrics: device values are never invented', async () => {
    await page.goto(`${BASE}/app/health/heart`);
    const card = page.locator('#health-metrics');
    await card.scrollIntoViewIfNeeded();
    for (const k of ['restingHr', 'hrvMs', 'spo2', 'respRate', 'activeMin', 'bodyFatPct', 'bloodPressure'])
      assert.match(await card.locator(`[data-metric="${k}"]`).textContent(), /Not available from your device/, k);
    await shot('metrics');
  });

  await step('devices: watch list is honest about hardware checks', async () => {
    await page.goto(`${BASE}/app/settings#devices`);
    const list = page.locator('#supported-watches');
    await list.waitFor({ timeout: 20000 });
    await list.locator('summary').first().click();
    for (const b of ['samsung', 'fitbit', 'garmin', 'apple', 'oura', 'noise'])
      assert.match(await list.locator(`[data-brand="${b}"]`).textContent(), /Awaiting hardware check/, b);
    assert.match(await list.locator('[data-brand="noise"]').textContent(), /Not confirmed yet/);
    await list.scrollIntoViewIfNeeded();
    await shot('watches');
  });

  await step('reminders: the walk nudge can be switched on', async () => {
    const sw = page.locator('#rem-walk');
    await sw.waitFor({ timeout: 10000 });
    const master = page.locator('#reminders-master');
    if ((await master.getAttribute('aria-checked')) !== 'true') await master.click();
    await sw.scrollIntoViewIfNeeded();
    await sw.click();
    await page.waitForFunction(() => document.querySelector('#rem-walk')?.getAttribute('aria-checked') === 'true', null, { timeout: 5000 });
    await shot('walk-reminder');
  });

  results.forEach((r) => console.log(r));
  if (errors.length) console.log('page errors:', errors.join(' | '));
  const failed = results.filter((r) => r.startsWith('FAIL')).length;
  console.log(`${results.length - failed} of ${results.length} passed (${ENGINE})`);
  await browser.close();
  process.exit(failed || errors.length ? 1 : 0);
})();
