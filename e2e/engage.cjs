/**
 * Notification centre and FitMe Points, end to end on the emulators.
 * Usage: node e2e/engage.cjs [base]
 */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const { signUp, onboard, DEVICES, tap } = require('./helpers.cjs');
const BASE = (process.argv[2] || 'http://127.0.0.1:5173').replace(/\/$/, '');
const OUT = path.join(__dirname, '..', 'docs', 'screenshots', 'engage');
fs.mkdirSync(OUT, { recursive: true });
process.env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
process.env.FIREBASE_AUTH_EMULATOR_HOST = process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099';
const req = require('module').createRequire(path.join(__dirname, '..', 'functions', 'package.json'));
const { initializeApp } = req('firebase-admin/app');
const { getFirestore, FieldValue } = req('firebase-admin/firestore');
const { getAuth } = req('firebase-admin/auth');
initializeApp({ projectId: 'demo-fitmeai' });

const results = [];
async function step(name, fn, page) {
  try {
    await fn();
    results.push(`PASS ${name}`);
  } catch (e) {
    results.push(`FAIL ${name}: ${e.message.split('\n')[0]}`);
    if (page) await page.screenshot({ path: path.join(OUT, `fail-${name.replace(/[^a-z0-9]+/gi, '-').slice(0, 40)}.png`) }).catch(() => undefined);
  }
  console.log(results.at(-1));
}

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...DEVICES['pixel-7'], locale: 'en-IN', timezoneId: 'Asia/Kolkata' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const email = `fitme-e2e-engage-${Date.now()}@example.com`;
  await signUp(page, BASE, email);
  await onboard(page);
  const { uid } = await getAuth().getUserByEmail(email);
  const db = getFirestore();
  const sheet = page.getByRole('dialog');

  await step('bell: always shown, with a helpful empty state', async () => {
    await page.locator('#inbox-button').click();
    await sheet.locator('#inbox-empty').waitFor();
    await sheet.getByText('No notifications yet').waitFor();
    await page.screenshot({ path: path.join(OUT, 'inbox-empty.png') });
    await page.keyboard.press('Escape');
  }, page);

  await step('bell: a message and a shown reminder are listed, marked read on opening, and kept', async () => {
    await db.doc(`users/${uid}/inbox/admin-1`).set({ kind: 'admin', title: { en: 'Welcome to FitMe' }, body: { en: 'Thank you for joining.' }, createdAt: FieldValue.serverTimestamp(), readAt: null });
    await db.doc(`users/${uid}/inbox/local-1`).set({ kind: 'local', category: 'water', title: { en: 'Time for water' }, body: { en: 'A glass now keeps you on track.' }, createdAt: FieldValue.serverTimestamp(), shownAt: new Date(Date.now() - 3600000), readAt: null });
    await page.locator('#inbox-unread').waitFor({ timeout: 15000 });
    await page.locator('#inbox-button').click();
    await sheet.getByText('Welcome to FitMe').waitFor();
    await sheet.getByText('Time for water').waitFor();
    await sheet.getByText('Reminder', { exact: true }).waitFor();
    await page.screenshot({ path: path.join(OUT, 'inbox-list.png') });
    await page.keyboard.press('Escape');
    await page.locator('#inbox-unread').waitFor({ state: 'detached', timeout: 15000 });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.locator('#inbox-button').click();
    await sheet.getByText('Time for water').waitFor({ timeout: 20000 });
    if (await page.locator('#inbox-unread').count()) throw new Error('still unread after reload');
  }, page);

  await step('bell: delete one, then clear all asks first', async () => {
    await sheet.getByRole('button', { name: 'Delete notification' }).first().click();
    await sheet.locator('#inbox-list li').nth(1).waitFor({ state: 'detached' });
    await sheet.locator('#inbox-clear').click();
    if ((await db.collection(`users/${uid}/inbox`).get()).size !== 1) throw new Error('cleared without confirmation');
    await sheet.locator('#inbox-clear-confirm').click();
    await sheet.locator('#inbox-empty').waitFor();
    if ((await db.collection(`users/${uid}/inbox`).get()).size !== 0) throw new Error('not deleted in the database');
  }, page);

  await step('bell: reminder settings opens Settings', async () => {
    await sheet.locator('#inbox-settings').click();
    await page.locator('#reminders').waitFor({ timeout: 20000 });
  }, page);

  await step('points: zero at first, with an explanation', async () => {
    await page.goto(`${BASE}/app/`, { waitUntil: 'domcontentloaded' });
    await page.locator('#card-points').waitFor({ timeout: 20000 });
    if ((await page.locator('#points-balance').innerText()).trim() !== '0') throw new Error('balance not 0');
    await page.locator('#card-points').click();
    await sheet.getByText('How to earn points').waitFor();
    await sheet.getByText('No points yet').waitFor();
    await page.screenshot({ path: path.join(OUT, 'points-empty.png') });
    await page.keyboard.press('Escape');
  }, page);

  await step('points: adding water up to the goal earns 5 points once, shown without a reload', async () => {
    const target = (await db.doc(`users/${uid}`).get()).get('targets').waterMl;
    const total = async () => (await db.collection(`users/${uid}/waterLogs`).get()).docs.reduce((x, d) => x + d.get('ml'), 0);
    for (let i = 0; i < 40 && (await total()) < target; i++) {
      await tap(page, page.locator('#card-water').getByRole('button', { name: /Add/ }));
      await page.waitForTimeout(500);
    }
    await page.waitForFunction(() => document.querySelector('#points-balance')?.textContent?.trim() === '5', null, { timeout: 30000 });
    // More water after the goal must not pay again.
    await tap(page, page.locator('#card-water').getByRole('button', { name: /Add/ }));
    await page.waitForTimeout(7000);
    if ((await page.locator('#points-balance').innerText()).trim() !== '5') throw new Error('paid twice');
    const ledger = await db.collection(`users/${uid}/points`).get();
    if (ledger.size !== 2) throw new Error(`ledger has ${ledger.size} documents, expected balance + 1 award`);
    await page.locator('#card-points').click();
    await sheet.locator('#points-ledger li').first().waitFor();
    await sheet.locator('[data-rule="water_goal"][data-done]').waitFor();
    await page.screenshot({ path: path.join(OUT, 'points-earned.png') });
    await page.keyboard.press('Escape');
  }, page);

  await step('points: the app cannot write itself points', async () => {
    // The same request the app would send, with this person's own sign-in, straight to the database.
    const signIn = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'a-long-test-password', returnSecureToken: true }),
    });
    const token = (await signIn.json()).idToken;
    if (!token) throw new Error('could not sign in for the direct request');
    const res = await fetch(`http://127.0.0.1:8080/v1/projects/demo-fitmeai/databases/(default)/documents/users/${uid}/points/_balance`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: { kind: { stringValue: 'balance' }, balance: { integerValue: '99999' }, lifetime: { integerValue: '99999' } } }),
    });
    const r = res.status === 403 ? 'permission-denied' : `HTTP ${res.status}`;
    const own = await fetch(`http://127.0.0.1:8080/v1/projects/demo-fitmeai/databases/(default)/documents/users/${uid}/points/_balance`, { headers: { Authorization: `Bearer ${token}` } });
    if (own.status !== 200) throw new Error(`the owner could not read the balance: HTTP ${own.status}`);
    if (r !== 'permission-denied') throw new Error(`expected permission-denied, got ${r}`);
    if ((await db.doc(`users/${uid}/points/_balance`).get()).get('balance') !== 5) throw new Error('balance changed');
  }, page);

  await step('no JavaScript errors', async () => {
    if (errors.length) throw new Error(errors.slice(0, 3).join(' | '));
  });
  await browser.close();
  const failed = results.filter((r) => r.startsWith('FAIL')).length;
  console.log(`${results.length - failed} of ${results.length} passed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
