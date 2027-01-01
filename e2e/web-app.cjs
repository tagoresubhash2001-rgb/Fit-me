/**
 * Continue in Browser, end to end against the Emulator Suite: sign up (email; Google sign-in uses the same
 * session code and is checked on the live site by hand), onboarding, log food and water, view health and the
 * web-only notice, settings, sign out, on desktop, tablet and phone viewports.
 * Prereqs: emulators + foods seeded (functions/lib/scripts/seed-foods.js), `vite --mode emulators` on :5173.
 * Usage: node e2e/web-app.cjs [http://127.0.0.1:5173]
 */
const playwright = require('playwright');
const ENGINE = process.env.BROWSER || 'chromium';
const assert = require('assert');
require('fs').mkdirSync('docs/screenshots/site-raw', { recursive: true });
const { signUp, onboard, tap } = require('./helpers.cjs');

const BASE = (process.argv[2] || 'http://127.0.0.1:5173').replace(/\/$/, '');
// Firefox has no isMobile emulation; touch is enough there.
const touch = ENGINE === 'firefox' ? { hasTouch: true } : { isMobile: true, hasTouch: true };
const VIEWPORTS = (process.env.WIDTHS || '1440,1024,768,390,360').split(',').map((w) => {
  const width = Number(w);
  return [`${width}px`, { width, height: width < 768 ? 844 : 900 }, width < 1024 ? touch : {}];
});

(async () => {
  const browser = await playwright[ENGINE].launch();
  for (const [name, viewport, extra] of VIEWPORTS) {
    const ctx = await browser.newContext({ viewport, ...extra, locale: 'en-IN', timezoneId: 'Asia/Kolkata' });
    const page = await ctx.newPage();
    const errors = [];
    // WebKit reports requests that a page navigation cancels (Firestore's open listen/write channels, a script still
    // loading) as page errors; they are the test moving on, not app failures. Everything else counts.
    const navigationAbort = /google\.firestore\.v1\.Firestore\/(Listen|Write)\/channel.*access control checks|^(TypeError: )?Importing a module script failed\.$|^(TypeError: )?error loading dynamically imported module: /;
    page.on('pageerror', (e) => !(ENGINE === 'webkit' && navigationAbort.test(e.message)) && errors.push(e.message));
    const email = `web-${name}-${Date.now()}@example.test`;
    process.on('unhandledRejection', () => undefined);
    globalThis.__page = page;
    globalThis.__name = name;

    // Website -> Continue in browser -> sign-up at /app/
    await page.goto(`${BASE}/`, { waitUntil: 'load' });
    await page.locator('#cta-browser').click();
    await page.waitForURL(/\/app\/$/);
    await signUp(page, BASE, email, 'Asha');
    await onboard(page);
    assert(page.url().includes('/app'), `${name}: member app should stay under /app (${page.url()})`);

    // Food
    await page.goto(`${BASE}/app/food`);
    await page.locator('#slot-breakfast').getByRole('button', { name: 'Add' }).click();
    await page.getByPlaceholder('Search foods, for example dosa or oatmeal').last().fill('idli');
    await page.getByText('Idli', { exact: true }).first().waitFor({ timeout: 20000 });
    await tap(page, page.getByText('Idli', { exact: true }).first());
    await tap(page, page.getByRole('button', { name: 'Add food' }).last());
    await page.locator('#slot-breakfast').getByText('Idli').first().waitFor();

    // Water
    await page.goto(`${BASE}/app/water`);
    await page.getByRole('group', { name: 'Quick amounts' }).getByRole('button', { name: /^250 ml/ }).click();
    await page.getByText(/250 ml/).first().waitFor();

    // Steps screen lets you view and add steps by hand; Health overview shows the web device notice
    await page.goto(`${BASE}/app/steps`);
    await page.locator('#step-trends').waitFor();
    await page.goto(`${BASE}/app/health`);
    await page.locator('#web-device-notice').waitFor();

    // Persistence: reload home and see the food
    await page.goto(`${BASE}/app/`);
    await page.locator('#card-calories').waitFor();
    await page.waitForTimeout(1200);
    const home = (await page.locator('#card-calories').textContent()).replace(/,/g, '');
    assert(/Eaten\s*[1-9]\d*/.test(home), `${name}: home should show eaten calories, got ${home}`);

    // Planner and workouts open (desktop and phone layouts)
    for (const route of ['/app/planner', '/app/workouts']) {
      await page.goto(`${BASE}${route}`);
      await page.locator('main h1').first().waitFor({ timeout: 20000 });
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert(over <= 1, `${name}: horizontal scroll on ${route} (${over}px)`);
    }

    // Settings and sign out
    await page.goto(`${BASE}/app/settings`);
    await page.getByRole('button', { name: 'Sign out' }).first().click();
    const confirm = page.getByRole('dialog').getByRole('button', { name: 'Sign out' });
    if (await confirm.count()) await confirm.click();
    await page.getByRole('button', { name: 'Continue with email' }).waitFor({ timeout: 20000 });
    assert(page.url().includes('/app'), `${name}: signed-out screen should be the /app sign-in`);
    // Audit S7: the signed-out user's offline cache is deleted (the restart clears the mark once it is done).
    await page.waitForFunction(() => localStorage.getItem('fitme_clear_local_data') === null, null, { timeout: 10000 });

    // Overflow check on the main screens
    const sw = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert(sw <= 1, `${name}: horizontal scroll ${sw}`);
    assert.deepStrictEqual(errors, [], `${name}: page errors ${errors.join(' | ')}`);
    console.log(`web app OK: ${ENGINE} ${name}`);
    await ctx.close();
  }
  await browser.close();
})().catch(async (e) => {
  console.error(e);
  await globalThis.__page?.screenshot({ path: `docs/screenshots/site-raw/FAILED-web-app-${globalThis.__name}.png` }).catch(() => undefined);
  process.exit(1);
});
