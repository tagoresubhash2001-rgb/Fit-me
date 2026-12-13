/**
 * Phase 10 QC: long walks with the GPS route tracker in a phone-sized browser (emulators), using Playwright's clock
 * so 50 minutes of walking take about a minute. Checks:
 *  - walk 20 min with a 5 min pause (pause freezes the time, resume continues), the app closed and reopened in the
 *    middle (the walk comes back), then finish: saved as a 20 min walk;
 *  - walk 30 min while another tab is in front (the web stand-in for a locked phone), then finish: saved as 30 min.
 * Distance is checked by e2e/route-gps.cjs (real-time GPS fixes); here only the time matters.
 * A real phone with the screen locked is AWAITING HARDWARE VERIFICATION (docs/FITME_DEVICE_TEST_REPORT.md).
 */
const playwright = require('playwright');
const assert = require('assert');
const path = require('path');
const { onboardIntro, newAccount } = require('./helpers.cjs');
const BASE = (process.argv[2] || 'http://127.0.0.1:5173').replace(/\/$/, '');
const ENGINE = process.env.BROWSER || 'chromium';
process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080';
const req = require('module').createRequire(path.join(__dirname, '..', 'functions', 'package.json'));
const { initializeApp } = req('firebase-admin/app');
const { getFirestore } = req('firebase-admin/firestore');
initializeApp({ projectId: 'demo-fitmeai' });

const MIN = 60_000;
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
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 }, hasTouch: true, locale: 'en-IN', timezoneId: 'Asia/Kolkata',
    permissions: ['geolocation'], geolocation: { latitude: 17.385, longitude: 78.4867, accuracy: 8 },
  });
  const page = await ctx.newPage();
  const errors = [];
  const navigationAbort = /google\.firestore\.v1\.Firestore\/(Listen|Write)\/channel.*access control checks|^(TypeError: )?Importing a module script failed\.$|^(TypeError: )?error loading dynamically imported module: /;
  page.on('pageerror', (e) => navigationAbort.test(e.message) || errors.push(e.message));
  await page.clock.install();
  const time = () => page.locator('#route-time').innerText();
  let lat = 17.385;
  /** Walk for `min` minutes: a GPS fix every 30 s of (fake) time. */
  const walk = async (min) => {
    for (let i = 0; i < min * 2; i++) {
      lat += 0.0003;
      await ctx.setGeolocation({ latitude: lat, longitude: 78.4867, accuracy: 6 });
      await page.clock.fastForward(30_000);
    }
  };
  const openTracker = async () => {
    await page.goto(`${BASE}/app/workouts`);
    const tracker = page.locator('#route-tracker');
    await page.locator('#open-route').or(tracker).first().waitFor({ timeout: 30000 });
    if (!(await tracker.isVisible())) await page.locator('#open-route').click();
    await tracker.waitFor({ timeout: 20000 });
  };
  const walks = async () => (await getFirestore().collectionGroup('workoutLogs').where('activity', '==', 'walk').get()).docs.map((d) => d.data());
  /** Wait until a new walk is saved (more walks than `before`) and return it. */
  const newWalk = async (before) => {
    for (let i = 0; i < 40; i++) {
      const w = await walks();
      if (w.length > before) return w.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0))[0];
      await new Promise((r) => setTimeout(r, 500));
    }
    throw new Error('no new walk saved');
  };
  const pauseBtn = () => page.locator('#route-tracker').getByRole('button', { name: 'Pause' });
  const resume = async () => {
    await page.locator('#route-tracker').getByRole('button', { name: 'Resume' }).click();
    await pauseBtn().waitFor({ timeout: 20000 });
  };

  await newAccount(page, BASE);
  await onboardIntro(page);
  await page.locator('#onboarding-skip').click();
  await page.locator('#home-general-targets').waitFor({ timeout: 30000 });

  await step('walk 20 min: start, 10 min walking', async () => {
    await openTracker();
    await page.locator('#route-start').click();
    await pauseBtn().waitFor({ timeout: 20000 });
    await walk(10);
    assert.match(await time(), /^(09:5\d|10:0\d)$/, `time after 10 min: ${await time()}`);
  });
  await step('walk 20 min: pause for 5 min freezes the time', async () => {
    await pauseBtn().click();
    const t0 = await time();
    await page.clock.fastForward(5 * MIN);
    assert.strictEqual(await time(), t0, 'time moved while paused');
  });
  await step('walk 20 min: resume, 5 min, close and reopen the app: the walk comes back', async () => {
    await resume();
    await walk(5);
    await page.reload();
    await openTracker();
    await page.locator('#route-recovered').waitFor({ timeout: 20000 });
    assert.match(await time(), /^1[45]:\d\d$/, `time after reopening: ${await time()}`);
  });
  await step('walk 20 min: resume for the last 5 min and finish: saved as 20 min', async () => {
    await resume();
    await walk(5);
    const before = (await walks()).length;
    await page.locator('#route-finish').click();
    const w = await newWalk(before);
    assert(w.durationMin >= 19 && w.durationMin <= 21, `saved ${w.durationMin} min`);
    results.push(`  saved walk: ${w.durationMin} min, ${w.caloriesEst} kcal (estimated)`);
  });
  await step('walk 30 min with another tab in front (screen-off stand-in), then finish: saved as 30 min', async () => {
    await openTracker();
    await page.locator('#route-start').click();
    await pauseBtn().waitFor({ timeout: 20000 });
    const other = await ctx.newPage();
    await other.goto('about:blank');
    await other.bringToFront();
    await walk(30);
    await page.bringToFront();
    assert.match(await time(), /^(29:5\d|30:0\d)$/, `time: ${await time()}`);
    const before = (await walks()).length;
    await page.locator('#route-finish').click();
    const w = await newWalk(before);
    assert(w.durationMin === 30, `saved ${w.durationMin} min`);
    results.push(`  saved walk: ${w.durationMin} min, ${w.caloriesEst} kcal (estimated)`);
    await other.close();
  });

  results.forEach((r) => console.log(r));
  if (errors.length) console.log('page errors:', errors.slice(0, 5).join(' | '));
  await browser.close();
  if (results.some((r) => r.startsWith('FAIL'))) process.exit(1);
})().catch((e) => {
  console.error('FAIL', e.message.split('\n')[0]);
  process.exit(1);
});
