/**
 * Phase 9 care team in a real browser (emulators), with separate test accounts per role:
 *  - a super admin assigns a nutritionist to a client from the user page;
 *  - the nutritionist sees the client as "waiting for consent" and cannot open the records;
 *  - the client switches sharing on in Settings -> Care team;
 *  - the nutritionist opens the records (food diary yes, workouts no), adds a follow-up note, and the view is logged;
 *  - the client switches sharing off and the nutritionist is refused again;
 *  - a coach who is not assigned sees no clients; the nutritionist has no Users, Finance or Logs sections.
 */
const playwright = require('playwright');
const ENGINE = process.env.BROWSER || 'chromium';
const assert = require('assert');
const fs = require('fs');
const { signUp, onboard, signIn, path } = require('./helpers.cjs');
const BASE = process.argv[2] || 'http://127.0.0.1:5173';
const OUT = path.join(__dirname, '..', 'docs', 'screenshots', 'phase-9');
fs.mkdirSync(OUT, { recursive: true });
process.env.FIREBASE_AUTH_EMULATOR_HOST ??= '127.0.0.1:9099';
process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080';
const req = require('module').createRequire(path.join(__dirname, '..', 'functions', 'package.json'));
const { initializeApp } = req('firebase-admin/app');
const { getAuth } = req('firebase-admin/auth');
const { getFirestore, FieldValue } = req('firebase-admin/firestore');
initializeApp({ projectId: 'demo-fitmeai' });

const results = [];
const step = async (name, fn) => {
  try {
    await fn();
    results.push(`PASS ${name}`);
  } catch (e) {
    results.push(`FAIL ${name}: ${e.message.split('\n')[0]}`);
  }
};

(async () => {
  const browser = await playwright[ENGINE].launch();
  const errors = [];
  const navigationAbort = /google\.firestore\.v1\.Firestore\/(Listen|Write)\/channel.*access control checks|^(TypeError: )?Importing a module script failed\.$|^(TypeError: )?error loading dynamically imported module: /;
  const stamp = Date.now();
  const ctxOpts = { viewport: { width: 1280, height: 900 }, locale: 'en-IN', timezoneId: 'Asia/Kolkata' };
  /** A fresh account (onboarded); with a role it also gets the claim and a staff record, as adminSetRole does. */
  const account = async (kind, role) => {
    const email = `fitme-care-${kind}-${stamp}@example.test`;
    const ctx = await browser.newContext(ctxOpts);
    const p = await ctx.newPage();
    await signUp(p, BASE, email, kind === 'client' ? 'Asha' : kind);
    await onboard(p);
    await p.locator('#card-calories').waitFor({ timeout: 30000 });
    const uid = (await getAuth().getUserByEmail(email)).uid;
    if (!role) return { email, uid, ctx, page: p };
    await ctx.close();
    await getAuth().setCustomUserClaims(uid, { role });
    await getFirestore().doc(`staff/${uid}`).set({ uid, email, role, grantedBy: 'e2e', at: FieldValue.serverTimestamp() });
    const ctx2 = await browser.newContext(ctxOpts);
    const page = await ctx2.newPage();
    page.on('pageerror', (e) => navigationAbort.test(e.message) || errors.push(`${kind}: ${e.message}`));
    await signIn(page, BASE, email);
    await page.goto(`${BASE}/admin`, { waitUntil: 'domcontentloaded' });
    await page.locator('#admin-app').waitFor({ timeout: 30000 });
    return { email, uid, ctx: ctx2, page };
  };

  const client = await account('client');
  client.page.on('pageerror', (e) => navigationAbort.test(e.message) || errors.push(`client: ${e.message}`));
  // Some records to share: a food log and a workout (server-written here; the app writes the same shape).
  const today = new Date().toISOString().slice(0, 10);
  const rec = (id, extra) => ({ id, uid: client.uid, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(), date: today, tz: 'Asia/Kolkata', source: 'manual', status: 'active', ...extra });
  await getFirestore().doc(`users/${client.uid}/foodLogs/f1`).set(rec('f1', { name: 'Idli', slot: 'breakfast', foodId: null, servingLabel: '1 piece', servings: 2, grams: 80, nutrients: { calories: 120, proteinG: 4, carbsG: 24, fatG: 1, fiberG: 1 } }));
  await getFirestore().doc(`users/${client.uid}/workoutLogs/w1`).set(rec('w1', { name: 'Walk', durationMin: 30, sets: [], caloriesEst: 110, activity: 'walk' }));

  const nut = await account('nutritionist', 'nutritionist');
  const coach = await account('coach', 'coach');
  const sup = await account('super', 'superAdmin');

  await step('nutritionist: only "My clients" in the menu; no Users, Finance or Logs', async () => {
    const l = [...new Set(await nut.page.$$eval('#admin-app aside nav a', (as) => as.map((a) => a.getAttribute('href'))))];
    assert.deepStrictEqual(l, ['/admin/clients'], `menu: ${l.join(',')}`);
    await nut.page.goto(`${BASE}/admin/users`, { waitUntil: 'domcontentloaded' });
    await nut.page.waitForTimeout(1500);
    assert(!(await nut.page.locator('#admin-users').count()), 'nutritionist opened Users');
  });

  await step('super admin assigns the nutritionist from the user page', async () => {
    const p = sup.page;
    await p.goto(`${BASE}/admin/users`, { waitUntil: 'domcontentloaded' });
    await p.locator('#admin-user-search').fill(client.email);
    const row = p.getByRole('row', { name: new RegExp(client.email.replace(/[.+]/g, '\\$&')) });
    await row.getByRole('button').last().click({ timeout: 20000 });
    const sel = p.locator('#care-assign-nutritionist');
    await sel.waitFor({ timeout: 20000 });
    await sel.selectOption(nut.uid);
    await p.getByText('Waiting for the person to agree.').waitFor({ timeout: 20000 });
    await p.screenshot({ path: path.join(OUT, 'admin-assign.png') });
    const a = (await getFirestore().doc(`careAssignments/${client.uid}`).get()).data();
    assert.strictEqual(a.nutritionistUid, nut.uid);
  });

  await step('nutritionist sees the client as waiting, without their name, and cannot open the records', async () => {
    const p = nut.page;
    await p.goto(`${BASE}/admin/clients`, { waitUntil: 'domcontentloaded' });
    await p.locator('#clients-list').getByText('Waiting for their consent').waitFor({ timeout: 20000 });
    assert(!(await p.locator('#clients-list').getByText('Asha').count()), 'name shown before consent');
    assert(!(await p.locator('#clients-list').getByRole('button', { name: 'Open' }).count()), 'open button before consent');
  });

  await step('client switches sharing on in Settings -> Care team', async () => {
    const p = client.page;
    await p.goto(`${BASE}/app/settings#care-team`, { waitUntil: 'domcontentloaded' });
    const sw = p.locator('#care-nutritionist');
    await sw.waitFor({ timeout: 20000 });
    assert(!(await p.locator('#care-coach').count()), 'coach switch shown without a coach');
    await sw.click();
    await p.getByText('Sharing is on').first().waitFor({ timeout: 15000 });
    await p.locator('#care-team').screenshot({ path: path.join(OUT, 'settings-care-team.png') });
  });

  await step('nutritionist opens the records: food yes, workouts no; the view is logged', async () => {
    const p = nut.page;
    await p.goto(`${BASE}/admin/clients`, { waitUntil: 'domcontentloaded' });
    await p.locator('#clients-list').getByText('Asha').waitFor({ timeout: 20000 });
    await p.locator('#clients-list').getByRole('button', { name: 'Open' }).click();
    await p.locator('#client-foodLogs').getByText('Idli').waitFor({ timeout: 20000 });
    assert(!(await p.locator('#client-workoutLogs').count()), 'nutritionist sees workouts');
    const logs = await getFirestore().collection('careAccessLogs').where('clientUid', '==', client.uid).get();
    assert(logs.size >= 1, 'view not logged');
    assert.strictEqual(logs.docs[0].get('staffUid'), nut.uid);
  });

  await step('nutritionist adds a follow-up note and marks it done', async () => {
    const p = nut.page;
    await p.locator('#note-kind').selectOption('followUp');
    await p.locator('#note-due').fill(today);
    await p.locator('#note-text').fill('Add one more serving of dal at lunch.');
    await p.locator('#note-add').click();
    await p.locator('#client-notes').getByText('Add one more serving of dal at lunch.').waitFor({ timeout: 15000 });
    await p.locator('#client-notes').getByRole('button', { name: 'Mark as done' }).click();
    await p.locator('#client-notes').getByText('Done', { exact: true }).waitFor({ timeout: 15000 });
    await p.screenshot({ path: path.join(OUT, 'admin-client.png'), fullPage: true });
  });

  await step('super admin sees the view in the care team access log', async () => {
    const p = sup.page;
    await p.goto(`${BASE}/admin/logs`, { waitUntil: 'domcontentloaded' });
    await p.locator('#care-access-log').getByText('food diary', { exact: false }).first().waitFor({ timeout: 20000 });
  });

  await step('client switches sharing off: the nutritionist is refused at once', async () => {
    await client.page.locator('#care-nutritionist').click();
    await client.page.getByText('Sharing is off').first().waitFor({ timeout: 15000 });
    const p = nut.page;
    await p.goto(`${BASE}/admin/clients`, { waitUntil: 'domcontentloaded' });
    await p.locator('#clients-list').getByText('Waiting for their consent').waitFor({ timeout: 20000 });
  });

  await step('a coach who is not assigned sees no clients', async () => {
    const p = coach.page;
    await p.goto(`${BASE}/admin/clients`, { waitUntil: 'domcontentloaded' });
    await p.getByText('No clients are assigned to you yet.').waitFor({ timeout: 20000 });
  });

  results.forEach((r) => console.log(r));
  if (errors.length) console.log('page errors:', errors.join(' | '));
  await browser.close();
  if (results.some((r) => r.startsWith('FAIL')) || errors.length) process.exit(1);
})().catch((e) => {
  console.error('FAIL', e.message.split('\n')[0]);
  process.exit(1);
});
