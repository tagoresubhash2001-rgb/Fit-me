/**
 * Phase 7 (2.9.0): personal meal and fitness plans in a browser against the Emulator Suite.
 * Checks: a 7-day meal plan is built from FitMe recipes for the guest's diet (vegetarian) with the dietitian
 * disclaimer; daily totals are shown against the target; servings and swap edit the plan; the plan is saved and
 * comes back after a reload; a meal can be logged to the food diary. The fitness plan applies the health limits
 * (no running or intervals with a knee limit), shows the clinician's note first, includes walks after meals for
 * the diabetes goal, has 4 weeks, saves, and "Start" opens the right timer.
 * Screenshots: docs/screenshots/phase-7/web-*.png.
 * Usage: node e2e/plans.cjs [http://127.0.0.1:5173]
 */
const playwright = require('playwright');
const assert = require('assert');
const path = require('path');
const fs = require('fs');
const { onboardIntro, newAccount } = require('./helpers.cjs');

const BASE = (process.argv[2] || 'http://127.0.0.1:5173').replace(/\/$/, '');
const ENGINE = process.env.BROWSER || 'chromium';
const OUT = 'docs/screenshots/phase-7';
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
      results.push(`FAIL ${name}: ${String(e.message).split('\n').slice(0, 4).join(' | ')}`);
      await shot(`fail-${name.replace(/\W+/g, '-')}`).catch(() => undefined);
    }
  };
  const kcalOf = async () => Number(((await page.locator('[data-total="calories"] dd').textContent()) || '').split('/')[0].replace(/[^\d]/g, ''));

  await newAccount(page, BASE);
  await onboardIntro(page);
  await page.locator('#onboarding-skip').click();
  await page.locator('#home-general-targets').waitFor({ timeout: 30000 });

  await step('meals: a 7-day plan from FitMe recipes with the dietitian disclaimer', async () => {
    await page.goto(`${BASE}/app/planner`);
    await page.locator('#open-plan-builder').click();
    await page.waitForURL(/\/planner\/create/);
    await page.locator('#mp-disclaimer').getByText(/not a replacement for a clinical dietitian/).waitFor({ timeout: 20000 });
    await page.locator('#mp-cuisines').getByRole('checkbox', { name: 'South Indian' }).click();
    await page.locator('#mp-budget').click();
    await page.locator('#mp-create').click();
    const plan = page.locator('#mp-plan');
    await plan.waitFor({ timeout: 10000 });
    assert.strictEqual(await plan.getByRole('tab').count(), 7);
    for (const slot of ['breakfast', 'lunch', 'snack', 'dinner']) assert.ok((await plan.locator(`[data-meal="${slot}"] [data-item]`).count()) >= 1, slot);
    // Guest default diet is vegetarian: no meat or fish dish anywhere in the week.
    const ids = [];
    for (let i = 0; i < 7; i++) {
      await plan.getByRole('tab').nth(i).click();
      ids.push(...(await plan.locator('[data-item]').evaluateAll((els) => els.map((e) => e.getAttribute('data-item')))));
    }
    assert.ok(!ids.some((id) => /chicken|mutton|fish|prawn|egg|keema|beef|pork/.test(id)), ids.join(','));
    await plan.getByRole('tab').first().click();
    assert.match(await page.locator('[data-total="calories"]').textContent(), /kcal/);
    await shot('meal-plan');
  });

  await step('meals: more servings and swap edit the plan', async () => {
    const before = await kcalOf();
    const lunch = page.locator('[data-meal="lunch"] [data-item]').first();
    const firstId = await lunch.getAttribute('data-item');
    await lunch.locator('[data-action="more"]').click();
    await page.waitForFunction((b) => Number((document.querySelector('[data-total="calories"] dd')?.textContent || '').split('/')[0].replace(/[^\d]/g, '')) > b, before);
    await page.locator('[data-meal="lunch"] [data-item]').first().locator('[data-action="swap"]').click();
    await page.waitForFunction((id) => document.querySelector('[data-meal="lunch"] [data-item]')?.getAttribute('data-item') !== id, firstId);
  });

  await step('meals: saved plan comes back after a reload; a meal goes to the food diary', async () => {
    await page.locator('#mp-save').click();
    await page.getByText('Plan saved').first().waitFor({ timeout: 10000 });
    const breakfastId = await page.locator('[data-meal="breakfast"] [data-item]').first().getAttribute('data-item');
    await page.reload();
    await page.locator('#mp-plan').getByText('Your saved plan').waitFor({ timeout: 20000 });
    assert.strictEqual(await page.locator('[data-meal="breakfast"] [data-item]').first().getAttribute('data-item'), breakfastId);
    const name = (await page.locator('[data-meal="breakfast"] [data-item] p').first().textContent()).trim();
    await page.locator('[data-meal="breakfast"] [data-action="log"]').click();
    await page.getByText('Added to your food diary').first().waitFor({ timeout: 10000 });
    // In-app navigation (no reload), like a user tapping through: the write is not lost mid-flight.
    await page.evaluate(() => {
      history.pushState({}, '', '/app/food');
      dispatchEvent(new PopStateEvent('popstate'));
    });
    await page.waitForURL(/\/app\/food$/);
    await page.getByText(name, { exact: false }).first().waitFor({ timeout: 20000 });
  });

  await step('fitness: health limits, clinician note first, after-meal walks, 4 weeks', async () => {
    await page.goto(`${BASE}/app/workouts`);
    await page.locator('#open-fitness-plan').click();
    await page.waitForURL(/tab=fitness/);
    await page.locator('#fp-disclaimer').waitFor({ timeout: 20000 });
    await page.locator('#fp-goal').getByRole('radio', { name: 'Diabetes lifestyle tracking' }).click();
    await page.getByRole('tab', { name: '4 weeks' }).click();
    await page.locator('#fp-limits').getByRole('checkbox', { name: /knee/i }).click();
    await page.locator('#fp-note').fill('No running. Keep effort light.');
    await page.locator('#fp-create').click();
    const plan = page.locator('#fp-plan');
    await plan.waitFor({ timeout: 10000 });
    assert.match(await page.locator('#fp-clinician').textContent(), /No running\. Keep effort light\./);
    // The clinician note is the first thing in the plan card after the header.
    assert.ok(await page.evaluate(() => {
      const card = document.querySelector('#fp-plan');
      const note = document.querySelector('#fp-clinician');
      const firstNotice = card.querySelector('[data-notice]');
      return !!note && (!firstNotice || note.compareDocumentPosition(firstNotice) & Node.DOCUMENT_POSITION_FOLLOWING);
    }));
    await plan.locator('[data-notice="limits"]').waitFor();
    await plan.locator('[data-notice="diabetes"]').waitFor();
    assert.strictEqual(await plan.getByRole('tab').count(), 4);
    for (let w = 0; w < 4; w++) {
      await plan.getByRole('tab').nth(w).click();
      assert.strictEqual(await plan.locator('[data-session="run"], [data-session="intervals"]').count(), 0, `week ${w + 1}`);
      assert.strictEqual(await plan.locator('[data-day]').count(), 7);
    }
    assert.ok((await plan.getByText('10 minutes after a meal').count()) >= 7);
    await plan.getByRole('tab').first().click();
    await shot('fitness-plan');
  });

  await step('fitness: saved, and Start opens the planned timer', async () => {
    await page.locator('#fp-save').click();
    await page.getByText('Plan saved').first().waitFor({ timeout: 10000 });
    const start = page.locator('#fp-plan [data-action="start"]').first();
    if ((await start.count()) === 0) {
      // Today may be a day off in this plan: the saved plan still has to come back after a reload.
      await page.reload();
      await page.locator('#fp-plan').getByText('Your saved plan').waitFor({ timeout: 20000 });
      return;
    }
    await start.click();
    await page.waitForURL(/\/(workouts\?timer=|yoga\?session=)/);
    if (/timer=/.test(page.url())) {
      await page.locator('#timer-panel').waitFor({ timeout: 10000 });
      await page.locator('#timer-panel [role="radio"][aria-checked="true"]').waitFor();
    } else {
      await page.getByRole('dialog').waitFor({ timeout: 10000 });
    }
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
