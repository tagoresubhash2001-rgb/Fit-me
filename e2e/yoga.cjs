/**
 * Phase 4 (2.6.0): yoga module in a browser against the Emulator Suite (same set-up as e2e/web-app.cjs).
 * Checks: suggestions for a beginner, the private safety check changes suggestions, advanced practices need an
 * explicit warning, pose details with safety, a custom routine is built, run by the guided player (survives a
 * reload), saved, and shown in yoga history labelled "Estimated".
 * Screenshots: docs/screenshots/phase-4/web-*.png.
 * Usage: node e2e/yoga.cjs [http://127.0.0.1:5173]
 */
const playwright = require('playwright');
const assert = require('assert');
const path = require('path');
const fs = require('fs');
const { onboardIntro, newAccount } = require('./helpers.cjs');

const BASE = (process.argv[2] || 'http://127.0.0.1:5173').replace(/\/$/, '');
const ENGINE = process.env.BROWSER || 'chromium';
const OUT = 'docs/screenshots/phase-4';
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
  const rec = page.locator('#yoga-recommended');

  await newAccount(page, BASE);
  await onboardIntro(page);
  await page.locator('#onboarding-skip').click();
  await page.locator('#home-general-targets').waitFor({ timeout: 30000 });

  await step('yoga: opens from Workouts and suggests beginner sessions only', async () => {
    await page.goto(`${BASE}/app/workouts`);
    await page.locator('#open-yoga').click();
    await page.waitForURL(/\/yoga$/);
    await rec.getByText('Beginner basics').waitFor({ timeout: 20000 });
    assert.strictEqual(await rec.getByText('Advanced flow').count(), 0, 'advanced suggested to a beginner');
    assert.strictEqual(await rec.getByText('Advanced breathing').count(), 0, 'kapalabhati suggested to a beginner');
    await shot('sessions');
  });

  await step('yoga: the safety check removes unsuitable suggestions', async () => {
    await page.locator('#yoga-safety-edit').click();
    await page.locator('#yoga-safety-form').getByText('Pregnancy', { exact: true }).click();
    await page.locator('#yoga-safety-save').click();
    await page.locator('#yoga-safety-card').getByText('Pregnancy').waitFor({ timeout: 10000 });
    await rec.getByText('Breathing basics').waitFor();
    // Beginner basics has bridge pose, which is not suggested in pregnancy.
    await page.waitForFunction(() => !document.querySelector('#yoga-recommended [data-sequence="beginner-basics"]'), null, { timeout: 10000 });
    await shot('safety');
  });

  await step('yoga: advanced practice needs an explicit warning', async () => {
    await page.locator('[data-sequence="breathing-advanced"]').last().click();
    await page.locator('#yoga-caution').waitFor();
    assert.match(await page.locator('#yoga-caution').textContent(), /Pregnancy/);
    assert.strictEqual((await page.locator('#yoga-start').textContent()).trim(), 'I understand, start');
    await shot('caution');
    await page.getByRole('button', { name: 'Close' }).last().click();
  });

  await step('yoga: pose details show breathing and safety', async () => {
    await page.getByRole('tab', { name: 'Poses' }).click();
    await page.locator('#yoga-pose-search').fill('kapalabhati');
    await page.getByText('Skull-shining breath (advanced)').click();
    const d = page.locator('#yoga-pose-detail');
    await d.getByRole('alert').waitFor();
    assert.match(await d.textContent(), /Do not do it if you are pregnant/);
    await page.getByRole('button', { name: 'Close' }).last().click();
  });

  await step('yoga: build a routine and run it with the guided player', async () => {
    await page.getByRole('tab', { name: 'Routines' }).click();
    await page.locator('#yoga-routine-new').click();
    await page.locator('#yoga-routine-name').fill('Quick test');
    await page.locator('#yoga-routine-rest').fill('0');
    await page.locator('#yoga-routine-pick').selectOption('tadasana');
    await page.locator('#yoga-routine-add').click();
    await page.locator('#yoga-routine-pick').selectOption('sukhasana');
    await page.locator('#yoga-routine-add').click();
    const secs = page.getByRole('textbox', { name: 'Seconds', exact: true });
    await secs.nth(0).fill('31');
    await secs.nth(1).fill('31');
    await shot('builder');
    await page.locator('#yoga-routine-save').click();
    await page.getByText('Quick test').waitFor({ timeout: 10000 });
    await page.getByRole('button', { name: 'Start', exact: true }).first().click();
    await page.locator('#yoga-start').click();
    await page.locator('#yoga-player').waitFor();
    await page.locator('#yoga-skip').click(); // skip get-ready
    await page.locator('#yoga-pose').getByText('Mountain pose').waitFor();
    await shot('player');
    await page.waitForTimeout(3000);
    await page.reload();
    await page.locator('#yoga-player').waitFor({ timeout: 20000 });
    assert.match(await page.locator('#yoga-pose').textContent(), /Mountain pose|Easy seated pose/);
  });

  await step('yoga: the session is saved and listed in yoga history as an estimate', async () => {
    await page.locator('#yoga-save').waitFor({ timeout: 90000 });
    await page.locator('#yoga-save').click();
    await page.locator('#yoga-player').waitFor({ state: 'detached', timeout: 10000 });
    await page.getByRole('tab', { name: 'History' }).click();
    await page.locator('#yoga-history').getByText('Quick test').waitFor({ timeout: 10000 });
    await page.locator('#yoga-history [data-provenance="estimated"]').first().waitFor();
    await shot('history');
  });

  results.forEach((r) => console.log(r));
  if (errors.length) console.log('page errors:', errors.join(' | '));
  const failed = results.filter((r) => r.startsWith('FAIL')).length;
  console.log(`${results.length - failed} of ${results.length} passed (${ENGINE})`);
  await browser.close();
  process.exit(failed || errors.length ? 1 : 0);
})();
