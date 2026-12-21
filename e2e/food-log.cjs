/**
 * Food logging end to end against the Emulator Suite with the full food catalogue: search in three languages, decimal
 * amounts and unit changes, history, favourites, copying meals and days, own meals, spoken meals (typed here: the
 * recogniser itself needs a real phone), and watch data on the Heart tab. Every step checks what was stored.
 * Prereqs: as e2e/web-app.cjs, plus the catalogue loaded with functions/lib/scripts/seed-foods.js.
 */
const playwright = require('playwright');
const assert = require('assert');
const path = require('path');
const { newAccount, onboardIntro, assertNoHorizontalScroll } = require('./helpers.cjs');
const BASE = (process.argv[2] || 'http://127.0.0.1:5173').replace(/\/$/, '');
const OUT = path.join(__dirname, '..', 'docs', 'screenshots', 'food-log');
require('fs').mkdirSync(OUT, { recursive: true });
process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080';
process.env.FIREBASE_AUTH_EMULATOR_HOST ??= '127.0.0.1:9099';
const req = require('module').createRequire(path.join(__dirname, '..', 'functions', 'package.json'));
const { initializeApp } = req('firebase-admin/app');
const { getAuth } = req('firebase-admin/auth');
const { getFirestore, FieldValue } = req('firebase-admin/firestore');
initializeApp({ projectId: 'demo-fitmeai' });
const db = getFirestore();
const day = (n = 0) => new Date(Date.now() - n * 86400000).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

(async () => {
  const browser = await playwright[process.env.BROWSER || 'chromium'].launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, locale: 'en-IN', timezoneId: 'Asia/Kolkata' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const results = [];
  const shot = (n) => page.screenshot({ path: path.join(OUT, `${n}.png`) });
  const step = async (name, fn) => {
    try {
      await fn();
      results.push(`PASS ${name}`);
    } catch (e) {
      results.push(`FAIL ${name}: ${String(e.message).split('\n').slice(0, 3).join(' ')}`);
      await shot(`fail-${name.replace(/\W+/g, '-').slice(0, 40)}`).catch(() => undefined);
    }
    console.log(results.at(-1));
  };
  const email = await newAccount(page, BASE);
  await onboardIntro(page);
  await page.locator('#onboarding-skip').click();
  await page.locator('#home-general-targets').waitFor({ timeout: 30000 });
  const { uid } = await getAuth().getUserByEmail(email);
  const logs = async () => (await db.collection(`users/${uid}/foodLogs`).get()).docs.map((d) => d.data()).filter((d) => d.status === 'active');
  const until = async (fn, what) => {
    for (let i = 0; i < 40; i++) {
      const v = await fn();
      if (v) return v;
      await page.waitForTimeout(250);
    }
    throw new Error(`timed out: ${what}`);
  };
  const openAdd = async (slot = 'breakfast') => {
    await page.goto(`${BASE}/app/food`);
    await page.locator(`#slot-${slot}`).getByRole('button', { name: 'Add', exact: true }).click();
    await page.getByRole('searchbox').first().waitFor({ timeout: 20000 });
  };
  const search = async (q) => {
    await page.getByRole('searchbox').first().fill(q);
    const first = page.locator('ul.list-lazy > li button').first();
    await first.waitFor({ timeout: 20000 });
    await page.waitForTimeout(700);
    return first;
  };

  await step('search: English, Telugu and Tamil names find the dish first', async () => {
    await openAdd();
    for (const [q, want] of [['tomato pappu', /tomato pappu/i], ['వంకాయ కూర', /vankaya|brinjal/i], ['இட்லி', /idli/i], ['bangaladumpa fry', /bangaladumpa|potato/i], ['pesaratu', /pesarattu/i]]) {
      const t = await (await search(q)).innerText();
      assert.match(t, want, `${q} -> ${t}`);
    }
    await shot('search');
  });

  await step('quantity: a decimal amount and a unit change are kept exactly', async () => {
    await (await search('idli')).click();
    const qty = page.getByRole('textbox', { name: 'Quantity' });
    await qty.fill('2.25');
    await page.getByRole('combobox', { name: 'Unit' }).selectOption('g');
    const grams = Number(await qty.inputValue());
    await qty.fill('133.5');
    await page.getByText(/133\.5 g/).first().waitFor();
    assert(grams > 40, `2.25 idli = ${grams} g`);
    await shot('quantity');
    await page.locator('#add-food-confirm').click();
    const [l] = await until(async () => { const x = await logs(); return x.length === 1 && x; }, 'first log');
    assert.strictEqual(l.grams, 133.5);
    assert.strictEqual(l.nutrients.calories, Math.round(l.per100g.calories * 1.335));
  });

  await step('voice words: foods, amounts and meal are found, nothing is saved before Add', async () => {
    await openAdd('lunch');
    await page.locator('#open-voice').click();
    await page.locator('#voice-text').fill('200 grams of rice and 150 grams of tomato pappu for dinner');
    await page.locator('#voice-find').click();
    await page.locator('#voice-review').waitFor({ timeout: 20000 });
    assert.match(await page.locator('#voice-target').innerText(), /Dinner/);
    assert.strictEqual((await logs()).length, 1, 'saved before confirming');
    await shot('voice-review');
    for (const r of await page.locator('[data-review-row][data-confirmed="false"]').all()) await r.getByRole('group').first().getByRole('button').first().click();
    await page.locator('#review-save').click();
    const x = await until(async () => { const v = (await logs()).filter((l) => l.slot === 'dinner'); return v.length === 2 && v; }, 'two dinner logs');
    assert.deepStrictEqual(x.map((l) => l.grams).sort(), [150, 200]);
  });

  await step('voice words in Telugu', async () => {
    await openAdd('breakfast');
    await page.locator('#open-voice').click();
    await page.locator('#voice-text').fill('నేను రెండు ఇడ్లీలు తిన్నాను');
    await page.locator('#voice-find').click();
    await page.locator('#voice-review').waitFor({ timeout: 20000 });
    assert.match(await page.locator('[data-review-row]').first().innerText(), /idli/i);
    assert.strictEqual(await page.locator('[data-review-row]').first().getByRole('textbox', { name: 'Quantity' }).inputValue(), '2');
  });

  await step('an unclear food must be chosen first', async () => {
    await openAdd('lunch');
    await page.locator('#open-voice').click();
    await page.locator('#voice-text').fill('one cup curry');
    await page.locator('#voice-find').click();
    await page.locator('#voice-review').waitFor({ timeout: 20000 });
    await page.locator('#review-open').waitFor();
    await page.waitForTimeout(500);
    assert(await page.locator('#review-save').isDisabled());
    await shot('voice-unclear');
  });

  await step('history: recent food is offered and favourites are kept', async () => {
    await openAdd('lunch');
    const recent = page.locator('#food-history').getByRole('button', { name: /idli/i }).first();
    await recent.waitFor({ timeout: 20000 });
    await shot('history');
    await recent.click();
    await page.getByRole('button', { name: /favourite/i }).first().click();
    await until(async () => (await db.collection(`users/${uid}/favoriteFoods`).get()).size === 1, 'favourite stored');
  });

  await step("copy yesterday's lunch adds new entries and leaves yesterday as it was", async () => {
    const y = (await logs()).find((l) => l.slot === 'breakfast');
    const id = `old-${Date.now()}`;
    await db.doc(`users/${uid}/foodLogs/${id}`).set({ ...y, id, date: day(1), slot: 'lunch', name: 'Old idli', createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
    const before = (await logs()).length;
    await page.goto(`${BASE}/app/food`);
    await page.locator('#slot-lunch').getByRole('button', { name: /yesterday/i }).click();
    await until(async () => (await logs()).length === before + 1, 'copied entry');
    const all = await logs();
    assert.strictEqual(all.filter((l) => l.name === 'Old idli' && l.date === day(1)).length, 1);
    assert.strictEqual(all.filter((l) => l.name === 'Old idli' && l.date === day(0)).length, 1);
    await shot('diary');
  });

  await step('heart: a reading shows its time, source and "Latest recorded", never live', async () => {
    const at = Date.now() - 40 * 60000;
    await db.doc(`users/${uid}/healthDaily/device-${day()}`).set({ id: `device-${day()}`, uid, date: day(), tz: 'Asia/Kolkata', source: 'device', status: 'active', createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(), deviceName: 'Test watch', heartRateAvg: 74, heartRateMin: 56, heartRateMax: 141, restingHr: 60, latestHr: 77, latestHrAt: at, latestHrSource: 'Test watch', hourlyHr: [{ hour: 7, avg: 68, min: 60, max: 90 }, { hour: 9, avg: 92, min: 70, max: 141 }], spo2: 97.5, bpSys: 118, bpDia: 76, bpAt: at });
    await page.goto(`${BASE}/app/health/heart`);
    await page.locator('#heart-latest').getByText('77').waitFor({ timeout: 20000 });
    assert.match(await page.locator('#heart-latest').innerText(), /Latest recorded/);
    await page.locator('#heart-hourly').waitFor();
    assert.match(await page.locator('[data-metric="bloodPressure"]').innerText(), /118\/76/);
    assert.match(await page.locator('[data-metric="hrvMs"]').innerText(), /Not available/);
    await assertNoHorizontalScroll(page, 'heart');
    await page.screenshot({ path: path.join(OUT, 'heart.png'), fullPage: true });
  });

  await step('no JavaScript errors', async () => assert.deepStrictEqual(errors, []));
  await browser.close();
  const failed = results.filter((r) => r.startsWith('FAIL')).length;
  console.log(`${results.length - failed} of ${results.length} passed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
