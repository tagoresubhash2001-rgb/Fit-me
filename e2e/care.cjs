/**
 * Phase 6 (2.8.0): glucose and medicines in a browser against the Emulator Suite.
 * Checks: a manual reading is saved and labelled; the user's own target marks it "In target"; a very low reading
 * shows urgent-care guidance with the emergency number; mmol/L display converts; CSV and PDF export download;
 * a medicine is added exactly as prescribed, its dose can be marked taken (adherence 100 %), the monthly PDF
 * downloads, and medicine reminders have their own switch.
 * Screenshots: docs/screenshots/phase-6/web-*.png.
 * Usage: node e2e/care.cjs [http://127.0.0.1:5173]
 */
const playwright = require('playwright');
const assert = require('assert');
const path = require('path');
const fs = require('fs');
const { onboardIntro, newAccount } = require('./helpers.cjs');

const BASE = (process.argv[2] || 'http://127.0.0.1:5173').replace(/\/$/, '');
const ENGINE = process.env.BROWSER || 'chromium';
const OUT = 'docs/screenshots/phase-6';
fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const browser = await playwright[ENGINE].launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: ENGINE !== 'firefox', hasTouch: true, locale: 'en-IN', timezoneId: 'Asia/Kolkata', acceptDownloads: true });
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
      results.push(`FAIL ${name}: ${String(e.message).split('\n').slice(0, 4).join(' | ')}`);
      await shot(`fail-${name.replace(/\W+/g, '-')}`).catch(() => undefined);
    }
  };
  const closeSheet = () => page.getByRole('button', { name: 'Close' }).last().click();
  const addReading = async (value, context) => {
    await page.locator('#glucose-add').click();
    await page.locator('#glucose-value').fill(value);
    await page.locator('#glucose-context').getByRole('radio', { name: context }).click();
    await page.locator('#glucose-save').click();
  };
  // Local time now in India, minus 5 minutes, so the dose is "due".
  const dueTime = () => {
    const d = new Date(Date.now() + 5.5 * 3600_000 - 5 * 60_000);
    return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
  };

  await newAccount(page, BASE);
  await onboardIntro(page);
  await page.locator('#onboarding-skip').click();
  await page.locator('#home-general-targets').waitFor({ timeout: 30000 });

  await step('glucose: opens from Health, disclaimer visible, a reading is saved as manual', async () => {
    await page.goto(`${BASE}/app/health`);
    await page.locator('#open-glucose').click();
    await page.waitForURL(/\/glucose$/);
    await page.locator('#glucose-disclaimer').waitFor();
    await addReading('110', 'Fasting');
    await page.locator('#glucose-history [data-glucose-row]').first().waitFor({ timeout: 10000 });
    await page.locator('#glucose-history [data-provenance="manual"]').first().waitFor();
    assert.match(await page.locator('#glucose-summary').textContent(), /110/);
  });

  await step('glucose: the doctor target marks the reading in target', async () => {
    await page.locator('#glucose-targets').click();
    const row = page.locator('[data-target="fasting"]');
    await row.getByRole('textbox', { name: 'From' }).fill('80');
    await row.getByRole('textbox', { name: 'To' }).fill('130');
    await page.locator('#glucose-targets-save').click();
    await page.locator('#glucose-history').getByText('In target').first().waitFor({ timeout: 10000 });
    await page.locator('[data-stat="inRange"]').getByText('100%').waitFor();
    await shot('glucose');
  });

  await step('glucose: a very low reading shows urgent-care guidance', async () => {
    await addReading('45', 'Any time');
    const urgent = page.locator('#glucose-urgent').first();
    await urgent.waitFor({ timeout: 10000 });
    const txt = await urgent.textContent();
    assert.match(txt, /very low/);
    assert.match(txt, /112/);
    assert.doesNotMatch(txt, /\b(units?|mg of|dose)\b/i, 'no dose advice');
    await shot('urgent');
    await closeSheet();
  });

  await step('glucose: mmol/L display and CSV / PDF export', async () => {
    await page.locator('#glucose-targets').click();
    await page.getByRole('tab', { name: 'mmol/L' }).last().click();
    await page.locator('#glucose-targets-save').click();
    await page.locator('#glucose-history').getByText('6.1').first().waitFor({ timeout: 10000 }); // 110 mg/dL
    const [csv] = await Promise.all([page.waitForEvent('download'), page.locator('#glucose-csv').click()]);
    const body = fs.readFileSync(await csv.path(), 'utf8');
    assert.match(body, /^Date,Time,Reading,Unit,When,Source,Notes/);
    assert.match(body, /6\.1,mmol\/L,Fasting,Manual entry/);
    const [pdf] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.locator('#glucose-pdf').click()]);
    assert.ok(fs.readFileSync(await pdf.path()).subarray(0, 4).toString() === '%PDF');
  });

  // The notification primer opens asynchronously after saving (slower in Firefox): wait for it, then "Not now".
  const dismissPrimer = async () => {
    const notNow = page.getByRole('button', { name: 'Not now' });
    await notNow
      .waitFor({ state: 'visible', timeout: 6000 })
      .then(() => notNow.click())
      .then(() => notNow.waitFor({ state: 'hidden', timeout: 5000 }))
      .catch(() => undefined);
  };

  await step('medicines: add exactly as prescribed and mark the dose taken', async () => {
    await page.goto(`${BASE}/app/health`);
    await page.locator('#open-medicines').click();
    await page.waitForURL(/\/medicines$/);
    await page.locator('#meds-disclaimer').waitFor();
    await page.locator('#meds-add').click();
    await page.locator('#meds-name').fill('Metformin');
    await page.locator('#meds-strength').fill('500 mg');
    await page.locator('#meds-dosage').fill('1 tablet');
    await page.locator('#meds-form').getByLabel('Time 1').fill(dueTime());
    await page.locator('#meds-form').getByRole('radio', { name: 'After food' }).click();
    await shot('medicine-form');
    await page.locator('#meds-save').click();
    // Notification permission is asked in context the first time (FitMe's explanation first).
    await dismissPrimer();
    const dose = page.locator('#meds-today [data-dose]').first();
    await dose.waitFor({ timeout: 10000 });
    assert.match(await dose.textContent(), /Metformin 500 mg/);
    assert.match(await dose.textContent(), /1 tablet · After food/);
    assert.strictEqual(await dose.getAttribute('data-state'), 'due');
    await dose.locator('[data-action="taken"]').click();
    await page.waitForFunction(() => document.querySelector('#meds-today [data-dose]')?.getAttribute('data-state') === 'taken', null, { timeout: 10000 });
    await page.locator('[data-adherence="week"]').getByText('100%').waitFor({ timeout: 10000 });
    await shot('medicines');
  });

  await step('medicines: monthly PDF report and reminder switch', async () => {
    await dismissPrimer();
    const [pdf] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.locator('#meds-report').click()]);
    assert.ok(fs.readFileSync(await pdf.path()).subarray(0, 4).toString() === '%PDF');
    await page.goto(`${BASE}/app/settings#reminders`);
    await page.locator('#rem-medication').waitFor({ timeout: 20000 });
    assert.strictEqual(await page.locator('#rem-medication').getAttribute('aria-checked'), 'true');
    await page.locator('#rem-glucose').waitFor();
  });

  results.forEach((r) => console.log(r));
  if (errors.length) console.log('page errors:', errors.join(' | '));
  const failed = results.filter((r) => r.startsWith('FAIL')).length;
  console.log(`${results.length - failed} of ${results.length} passed (${ENGINE})`);
  await browser.close();
  process.exit(failed || errors.length ? 1 : 0);
})();
