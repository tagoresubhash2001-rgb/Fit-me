/**
 * Phase 8 (2.10.0): leaving FitMe when Cloud Functions cannot be reached. The callable functions are blocked in the
 * browser (HTTP 404, like a project where they are not deployed), so the app must export and delete by itself.
 * Checks: the "Leaving FitMe" checklist and guest notice; JSON and CSV downloads hold the user's saved meal plan;
 * "Delete account" removes the user's documents (checked in the Firestore emulator) and signs the user out.
 * Usage: node e2e/offboarding.cjs [http://127.0.0.1:5173]
 */
const playwright = require('playwright');
const assert = require('assert');
const fs = require('fs');
const { onboardIntro, newAccount } = require('./helpers.cjs');

const BASE = (process.argv[2] || 'http://127.0.0.1:5173').replace(/\/$/, '');
const ENGINE = process.env.BROWSER || 'chromium';
const FIRESTORE = 'http://127.0.0.1:8080/v1/projects/demo-fitmeai/databases/(default)/documents';
const OUT = 'docs/screenshots/phase-8';
fs.mkdirSync(OUT, { recursive: true });

const docs = async (path) => {
  const r = await fetch(`${FIRESTORE}/${path}`, { headers: { Authorization: 'Bearer owner' } });
  if (r.status === 404) return [];
  const j = await r.json();
  return j.documents ?? (j.fields ? [j] : []);
};

(async () => {
  const browser = await playwright[ENGINE].launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: ENGINE !== 'firefox', hasTouch: true, locale: 'en-IN', timezoneId: 'Asia/Kolkata', acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  const navigationAbort = /google\.firestore\.v1\.Firestore\/(Listen|Write)\/channel.*access control checks|^(TypeError: )?Importing a module script failed\.$|^(TypeError: )?error loading dynamically imported module: /;
  page.on('pageerror', (e) => !(ENGINE === 'webkit' && navigationAbort.test(e.message)) && errors.push(e.message));
  // Cloud Functions are not reachable: every callable answers 404.
  await page.route(/:5001\/.*\/(exportData|deleteAccount)$/, (r) => r.fulfill({ status: 404, contentType: 'text/plain', body: 'Not Found' }));
  const results = [];
  const step = async (name, fn) => {
    try {
      await fn();
      results.push(`PASS ${name}`);
    } catch (e) {
      results.push(`FAIL ${name}: ${String(e.message).split('\n').slice(0, 4).join(' | ')}`);
      await page.screenshot({ path: `${OUT}/web-fail-${name.replace(/\W+/g, '-')}.png` }).catch(() => undefined);
    }
  };

  await newAccount(page, BASE);
  await onboardIntro(page);
  await page.locator('#onboarding-skip').click();
  await page.locator('#home-general-targets').waitFor({ timeout: 30000 });
  // Some data to export and delete: a saved meal plan.
  await page.goto(`${BASE}/app/planner/create`);
  await page.locator('#mp-create').click();
  await page.locator('#mp-plan').waitFor({ timeout: 15000 });
  await page.locator('#mp-save').click();
  await page.getByText('Plan saved').first().waitFor({ timeout: 10000 });
  let uid = '';

  await step('privacy: privacy & data controls (no guest notice for a real account)', async () => {
    await page.evaluate(() => {
      history.pushState({}, '', '/app/settings#privacy');
      dispatchEvent(new PopStateEvent('popstate'));
    });
    await page.locator('#privacy').waitFor({ timeout: 20000 });
    await page.locator('#your-data-sharing').waitFor({ timeout: 10000 });
    assert.strictEqual(await page.locator('#guest-lifecycle').count(), 0, 'guest notice shown to a real account');
    await page.locator('#privacy').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${OUT}/web-leaving.png` });
  });

  await step('export: JSON without Cloud Functions has the saved plan', async () => {
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.locator('#export-json').click()]);
    assert.match(dl.suggestedFilename(), /^fitme-data-\d{4}-\d{2}-\d{2}\.json$/);
    const data = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
    assert.strictEqual(data.exportedBy, 'app');
    assert.ok(data.uid && data.profile, 'uid and profile');
    assert.strictEqual(data.mealPlans.length, 1);
    assert.ok(Array.isArray(data.foodLogs) && data.settings && 'consents' in data.settings);
    uid = data.uid;
  });

  await step('export: CSV has one row per field', async () => {
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.locator('#export-csv').click()]);
    assert.match(dl.suggestedFilename(), /\.csv$/);
    const csv = fs.readFileSync(await dl.path(), 'utf8').replace(/^﻿/, '');
    assert.ok(csv.startsWith('collection,id,date,field,value'));
    assert.ok(/\r\nmealPlans,[^,]+,[^,]*,days,/.test(csv), 'meal plan days row');
    assert.ok(csv.includes(`\r\nprofile,${uid},`), 'profile rows');
  });

  await step('delete: removes the data without Cloud Functions and signs out', async () => {
    assert.ok(uid, 'uid from export');
    assert.strictEqual((await docs(`users/${uid}/mealPlans`)).length, 1);
    await page.locator('#privacy').getByRole('button', { name: 'Delete account' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Type DELETE to confirm').fill('DELETE');
    await dialog.getByRole('button', { name: 'Delete account' }).click();
    // Signed out: the app restarts on the welcome screen.
    await page.getByRole('button', { name: 'Continue with email' }).waitFor({ timeout: 30000 });
    assert.strictEqual((await docs(`users/${uid}/mealPlans`)).length, 0, 'meal plans left');
    assert.strictEqual((await docs(`users/${uid}/settings`)).length, 0, 'settings left');
    assert.strictEqual((await docs(`users/${uid}`)).length, 0, 'profile left');
  });

  results.forEach((r) => console.log(r));
  if (errors.length) console.log('page errors:', errors.join(' | '));
  const failed = results.filter((r) => r.startsWith('FAIL')).length;
  console.log(`${results.length - failed} of ${results.length} passed (${ENGINE})`);
  await browser.close();
  process.exit(failed || errors.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
