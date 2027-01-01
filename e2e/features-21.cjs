/**
 * FitMe 2.1 features end to end in a browser against the Emulator Suite (same setup as e2e/web-app.cjs):
 * reminder settings saved to Firestore, progress photo upload + timeline + compare + blur, weekly PDF report
 * (preview and download), Nova Bar during a workout, the Plans screen without prices, /pricing with INR prices and
 * the checkout summary. Screenshots: docs/screenshots/release-2.1/web-*.png.
 * Usage: node e2e/features-21.cjs [http://127.0.0.1:5173]
 */
const playwright = require('playwright');
const assert = require('assert');
const path = require('path');
const fs = require('fs');
const { signUp, onboard, tap, verifyEmailAndSignIn } = require('./helpers.cjs');

const BASE = (process.argv[2] || 'http://127.0.0.1:5173').replace(/\/$/, '');
const ENGINE = process.env.BROWSER || 'chromium';
const OUT = 'docs/screenshots/release-2.1';
fs.mkdirSync(OUT, { recursive: true });
const shot = (page, name) => page.screenshot({ path: path.join(OUT, `web-${name}.png`), fullPage: false });

(async () => {
  const browser = await playwright[ENGINE].launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: ENGINE !== 'firefox', hasTouch: true, locale: 'en-IN', timezoneId: 'Asia/Kolkata', acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const results = [];
  const step = async (name, fn) => {
    try {
      await fn();
      results.push(`PASS ${name}`);
    } catch (e) {
      results.push(`FAIL ${name}: ${String(e.message).split('\n')[0]}`);
      await shot(page, `fail-${name.replace(/\W+/g, '-')}`).catch(() => undefined);
    }
  };

  const email = `f21-${Date.now()}@example.test`;
  await signUp(page, BASE, email, 'Asha');
  await onboard(page);
  // Pro screens below (weekly report, planner, barcode) need the free stages, which start once the email is verified.
  await verifyEmailAndSignIn(page, BASE, email);

  await step('reminder settings save and follow the account', async () => {
    await page.goto(`${BASE}/app/settings#reminders`);
    await page.locator('#reminders').waitFor();
    await page.locator('#reminders-master').waitFor();
    const water = page.locator('#rem-water');
    assert.strictEqual(await water.getAttribute('aria-checked'), 'true');
    await water.click();
    await page.waitForTimeout(800);
    await page.reload();
    await page.locator('#rem-water').waitFor();
    assert.strictEqual(await page.locator('#rem-water').getAttribute('aria-checked'), 'false', 'water switch should stay off after reload');
    await page.locator('#rem-water').click();
    await page.locator('#reminders').scrollIntoViewIfNeeded();
    await shot(page, 'reminders');
  });

  await step('progress photos: upload, timeline, blur, compare', async () => {
    await page.goto(`${BASE}/app/weight`);
    await page.locator('#progress-photos').scrollIntoViewIfNeeded();
    await page.locator('#photo-add').click();
    const png = path.join(__dirname, 'fixtures', 'progress.png');
    if (!fs.existsSync(png)) {
      fs.mkdirSync(path.dirname(png), { recursive: true });
      const p = await browser.newPage();
      await p.setContent('<div style="width:600px;height:800px;background:linear-gradient(#1fa45b,#f5f7f5)"></div>');
      await p.locator('div').screenshot({ path: png });
      await p.close();
    }
    await page.locator('input[type=file]').last().setInputFiles(png);
    await page.locator('#photo-save').click();
    await page.locator('#photo-timeline img').first().waitFor({ timeout: 30000 });
    const cls = await page.locator('#photo-timeline img').first().getAttribute('class');
    assert(cls.includes('blur'), 'photos are blurred until tapped by default');
    await page.locator('#photo-timeline').scrollIntoViewIfNeeded();
    await shot(page, 'progress-photos');
  });

  await step('weekly PDF report: preview and download', async () => {
    await page.goto(`${BASE}/app/progress`);
    await page.locator('#reports').scrollIntoViewIfNeeded();
    await page.locator('#report-make').click();
    await page.locator('#report-preview img').first().waitFor({ timeout: 30000 });
    assert.strictEqual(await page.locator('#report-preview img').count(), 2);
    await shot(page, 'report-preview');
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), page.locator('#report-download').click()]);
    const file = path.join(OUT, 'sample-weekly-report.pdf');
    await dl.saveAs(file);
    assert(fs.readFileSync(file).subarray(0, 5).toString() === '%PDF-', 'download is a PDF');
    await page.keyboard.press('Escape');
  });

  await step('Nova Bar shows a running workout with pause', async () => {
    await page.goto(`${BASE}/app/workouts`);
    await page.getByRole('button', { name: /^Start/ }).first().click();
    await page.locator('#nova-bar').waitFor({ timeout: 10000 });
    await page.locator('#nova-bar').getByRole('button', { name: 'Pause' }).click();
    await page.locator('#nova-bar[data-state=paused]').waitFor();
    await shot(page, 'nova-bar');
    await page.getByRole('button', { name: 'Discard' }).click();
  });

  await step('planner: plan an item that repeats weekly and mark it done', async () => {
    await page.goto(`${BASE}/app/planner`);
    await page.locator('#plan-add').click();
    await page.locator('#plan-title').fill('Evening walk');
    await page.locator('#plan-repeat').selectOption('weekly');
    await page.locator('#plan-save').click();
    await page.locator('#day-plan').getByText('Evening walk').waitFor({ timeout: 15000 });
    await page.locator('#day-plan').getByRole('button', { name: 'Mark done' }).first().click();
    await page.locator('#day-plan li[data-status=completed]').waitFor();
    await shot(page, 'planner');
  });

  await step('Home shows today\'s plan from the planner', async () => {
    await page.goto(`${BASE}/app`);
    const card = page.locator('#home-today-plan');
    await card.getByText('1 of 1 done').waitFor({ timeout: 15000 });
    await card.scrollIntoViewIfNeeded();
    await shot(page, 'home-today-plan');
  });

  await step('barcode: typed number finds the packaged food and logs it', async () => {
    // A packaged food as the food database stores it (server-written data, seeded with the emulator owner token).
    const code = '8901063010031';
    const f = (v) => (typeof v === 'number' ? { doubleValue: v } : typeof v === 'string' ? { stringValue: v } : Array.isArray(v) ? { arrayValue: { values: v.map(f) } } : { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, f(x)])) } });
    const doc = { name: 'Marie biscuits (Britannia)', source: 'off', dataset: 'Open Food Facts', sourceId: code, countries: ['IN'], category: 'biscuits', per100g: { calories: 441, proteinG: 7.5, carbsG: 76, fatG: 12, fiberG: 2 }, servings: [{ label: '3 biscuits (20 g)', grams: 20 }] };
    const res = await fetch(`http://127.0.0.1:8080/v1/projects/demo-fitmeai/databases/(default)/documents/foods/off-${code}`, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(doc).map(([k, v]) => [k, f(v)])) }) });
    assert(res.ok, `seed food ${res.status}`);
    await page.goto(`${BASE}/app/food`);
    await page.locator('#slot-evening_snack').getByRole('button', { name: 'Add' }).click();
    await page.locator('#open-barcode').click();
    await page.locator('#barcode-number').fill(code);
    await shot(page, 'barcode');
    await page.locator('#barcode-find').click();
    const dialog = page.getByRole('dialog');
    await tap(page, dialog.getByRole('button', { name: 'Add food' }));
    await page.locator('#slot-evening_snack').getByText('Marie biscuits').first().waitFor({ timeout: 15000 });
    // Unknown barcode: clear message and a way to add the food by hand (no invented values).
    await page.locator('#slot-evening_snack').getByRole('button', { name: 'Add' }).click();
    await page.locator('#open-barcode').click();
    await page.locator('#barcode-number').fill('00000000');
    await page.locator('#barcode-find').click();
    await page.locator('#barcode-error').getByText('No food with full nutrition values').waitFor({ timeout: 20000 });
  });

  await step('Plans screen shows no prices and Free Launch pricing has no checkout', async () => {
    await page.goto(`${BASE}/app/plans`);
    await page.locator('#plans').waitFor();
    const text = await page.locator('#plans').innerText();
    const beforeAccount = text.split('Payments and receipts')[0];
    assert(!/[₹$€£]\s?\d|INR/.test(beforeAccount), 'no price outside the browser account panel');
    await shot(page, 'plans-no-prices');
    if (await page.locator('#upgrade-pro').count()) {
      await page.locator('#upgrade-pro').click();
      await page.waitForURL(/\/pricing\?plan=pro/);
    } else {
      await page.goto(`${BASE}/pricing`);
    }
  });

  await step('/pricing shows Free Launch with no checkout summary', async () => {
    await page.locator('#pricing-free-banner').waitFor({ timeout: 20000 });
    await page.locator('[data-plan-price=pro]').waitFor({ timeout: 20000 });
    assert(/Free/i.test(await page.locator('[data-plan-price=pro]').innerText()));
    assert.strictEqual(await page.locator('#checkout-summary').count(), 0, 'no paid checkout summary during Free Launch');
    await shot(page, 'pricing');
  });

  console.log(results.join('\n'));
  if (errors.length) console.log(`page errors: ${errors.slice(0, 5).join(' | ')}`);
  await browser.close();
  if (results.some((r) => r.startsWith('FAIL'))) process.exit(1);
})();
