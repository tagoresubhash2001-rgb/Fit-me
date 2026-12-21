/**
 * Phase 10 QC: food photo from the gallery, in a phone-sized browser against the Emulator Suite.
 * The AI scan runs only in Cloud Functions with the Gemini key from Secret Manager. Here (and live while billing is
 * off) the function cannot answer, so this checks that the app is honest about it:
 *  - choosing a real photo from the gallery shows a clear error and NO food items (no made-up result);
 *  - a file that is not a picture is refused with its own message;
 *  - the food diary stays empty (nothing saved without the user confirming).
 * A real AI answer is checked once billing and the key are on (FITME_QC_REPORT.md: BLOCKED).
 */
const playwright = require('playwright');
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { onboardIntro, newAccount } = require('./helpers.cjs');
const BASE = (process.argv[2] || 'http://127.0.0.1:5173').replace(/\/$/, '');
const ENGINE = process.env.BROWSER || 'chromium';
process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080';
const req = require('module').createRequire(path.join(__dirname, '..', 'functions', 'package.json'));
const { initializeApp } = req('firebase-admin/app');
const { getFirestore } = req('firebase-admin/firestore');
initializeApp({ projectId: 'demo-fitmeai' });

const PHOTO = path.join(__dirname, '..', 'public', 'icons', 'icon-512.png');
const results = [];
const step = async (name, fn) => {
  try {
    await fn();
    results.push(`PASS ${name}`);
  } catch (e) {
    results.push(`FAIL ${name}: ${String(e.message).split('\n')[0]}`);
  }
};

(async () => {
  const browser = await playwright[ENGINE].launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, locale: 'en-IN', timezoneId: 'Asia/Kolkata' });
  const page = await ctx.newPage();
  const errors = [];
  const navigationAbort = /google\.firestore\.v1\.Firestore\/(Listen|Write)\/channel.*access control checks|^(TypeError: )?Importing a module script failed\.$|^(TypeError: )?error loading dynamically imported module: /;
  page.on('pageerror', (e) => navigationAbort.test(e.message) || errors.push(e.message));
  await newAccount(page, BASE);
  await onboardIntro(page);
  await page.locator('#onboarding-skip').click();
  await page.locator('#home-general-targets').waitFor({ timeout: 30000 });
  const foodLogs = async () => (await getFirestore().collectionGroup('foodLogs').get()).size;
  const before = await foodLogs();

  const openScan = async () => {
    await page.goto(`${BASE}/app/food`);
    await page.locator('#slot-breakfast').getByRole('button', { name: 'Add' }).click();
    await page.locator('#open-scan').click({ timeout: 20000 });
    await page.locator('#scan-food').waitFor({ timeout: 20000 });
  };
  const pick = async (file) => {
    const chooser = page.waitForEvent('filechooser');
    await page.locator('#scan-choose').click();
    await (await chooser).setFiles(file);
  };

  await step('gallery photo: clear error, no made-up food items', async () => {
    await openScan();
    await pick(PHOTO);
    await page.locator('#scan-error').waitFor({ timeout: 90000 });
    const msg = await page.locator('#scan-error').innerText();
    results.push(`  message: ${msg.replace(/\s+/g, ' ').slice(0, 140)}`);
    assert(!(await page.locator('#review-items').count()), 'food items shown without an AI answer');
  });
  await step('a file that is not a picture is refused', async () => {
    const bad = path.join(os.tmpdir(), `fitme-not-a-photo-${Date.now()}.jpg`);
    fs.writeFileSync(bad, 'this is not an image');
    await openScan();
    await pick(bad);
    await page.locator('#scan-error').waitFor({ timeout: 30000 });
    results.push(`  message: ${(await page.locator('#scan-error').innerText()).replace(/\s+/g, ' ').slice(0, 140)}`);
    assert(!(await page.locator('#review-items').count()), 'food items shown for a non-image');
    fs.unlinkSync(bad);
  });
  await step('nothing was saved to the food diary', async () => {
    const after = await foodLogs();
    assert.strictEqual(after, before, `${after - before} food logs saved`);
  });

  results.forEach((r) => console.log(r));
  if (errors.length) console.log('page errors:', errors.slice(0, 5).join(' | '));
  await browser.close();
  if (results.some((r) => r.startsWith('FAIL'))) process.exit(1);
})().catch((e) => {
  console.error('FAIL', e.message.split('\n')[0]);
  process.exit(1);
});
