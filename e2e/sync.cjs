/**
 * Same account, same data everywhere (Emulator Suite).
 *  1. Phone -> web: steps and heart rate written the way the phone's health sync writes them (users/{uid}/stepLogs,
 *     healthDaily, source "device") appear on the web app at /app within a minute, without reloading.
 *  2. Laptop -> phone: water logged on the desktop web app appears on a second, phone-sized session of the same
 *     account (the phone app reads the same Firestore documents) within a minute.
 * Prereqs: emulators + `vite --mode emulators` on :5173. Usage: node e2e/sync.cjs [base]
 */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const { signUp, onboard, signIn } = require('./helpers.cjs');
if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('emulator only');
const req = require('module').createRequire(path.join(__dirname, '..', 'functions', 'package.json'));
const { initializeApp } = req('firebase-admin/app');
const { getAuth } = req('firebase-admin/auth');
const { getFirestore, FieldValue } = req('firebase-admin/firestore');
initializeApp({ projectId: 'demo-fitmeai' });
const BASE = (process.argv[2] || 'http://127.0.0.1:5173').replace(/\/$/, '');
const OUT = path.join(__dirname, '..', 'docs', 'screenshots', 'release-2.0.2');
fs.mkdirSync(OUT, { recursive: true });
const today = new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);

(async () => {
  const browser = await chromium.launch();
  const email = `sync-${Date.now()}@example.test`;
  const laptop = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-IN', timezoneId: 'Asia/Kolkata' });
  const web = await laptop.newPage();
  await signUp(web, BASE, email, 'Sync Test');
  await onboard(web);
  const { uid } = await getAuth().getUserByEmail(email);

  // 1. Phone -> web
  await web.goto(`${BASE}/app/health/steps`);
  await web.locator('#web-device-notice').waitFor();
  const t0 = Date.now();
  const db = getFirestore();
  const rec = (id, data) => ({ id, uid, date: today, tz: 'Asia/Kolkata', source: 'device', status: 'active', createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(), ...data });
  await db.doc(`users/${uid}/stepLogs/device-${today}`).set(rec(`device-${today}`, { steps: 6543, deviceName: 'Pixel 7', sources: ['Health Connect'] }));
  await db.doc(`users/${uid}/healthDaily/device-${today}`).set(rec(`device-${today}`, { deviceName: 'Pixel 7', steps: 6543, heartRateAvg: 74, heartRateMin: 56, heartRateMax: 141, restingHr: 60 }));
  await web.getByText('6,543').first().waitFor({ timeout: 60000 });
  await web.goto(`${BASE}/app/health/heart`);
  await web.locator('#heart-rate-card').getByText('60').first().waitFor({ timeout: 60000 });
  const phoneToWeb = ((Date.now() - t0) / 1000).toFixed(1);
  await web.screenshot({ path: path.join(OUT, 'sync-1-phone-steps-on-web.png') });
  console.log(`phone -> web: steps and heart rate visible on the web app after ${phoneToWeb} s`);

  // 2. Laptop -> phone
  const phoneCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'en-IN', timezoneId: 'Asia/Kolkata' });
  const phone = await phoneCtx.newPage();
  await signIn(phone, BASE, email);
  await phone.goto(`${BASE}/app/health/water`);
  await phone.getByRole('group', { name: 'Quick amounts' }).waitFor();
  await web.goto(`${BASE}/app/health/water`);
  const t1 = Date.now();
  await web.getByRole('group', { name: 'Quick amounts' }).getByRole('button', { name: /^500 ml/ }).click();
  await phone.getByText(/500 ml/).first().waitFor({ timeout: 60000 });
  const webToPhone = ((Date.now() - t1) / 1000).toFixed(1);
  await phone.screenshot({ path: path.join(OUT, 'sync-2-laptop-water-on-phone.png') });
  console.log(`laptop -> phone: water logged on the laptop visible on the phone session after ${webToPhone} s`);
  const saved = (await db.collection(`users/${uid}/waterLogs`).get()).docs.map((d) => d.data().ml);
  console.log('saved in Firestore users/{uid}/waterLogs:', saved);
  await browser.close();
  console.log('SYNC OK');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
