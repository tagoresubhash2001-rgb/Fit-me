import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, Timestamp, collection, getDocs, addDoc, serverTimestamp } from 'firebase/firestore';

let env: RulesTestEnvironment;

const now = Timestamp.now();
const record = (uid: string, id: string, extra: Record<string, unknown> = {}) => ({
  id,
  uid,
  createdAt: now,
  updatedAt: now,
  date: '2026-11-14',
  tz: 'Asia/Kolkata',
  source: 'manual',
  status: 'active',
  ...extra,
});

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-fitmeai',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
});
afterAll(async () => env.cleanup());
beforeEach(async () => env.clearFirestore());

const alice = () => env.authenticatedContext('alice').firestore();
const bob = () => env.authenticatedContext('bob').firestore();
const anon = () => env.unauthenticatedContext().firestore();

describe('users/{uid} profile', () => {
  it('owner can create, read and update own profile', async () => {
    await assertSucceeds(setDoc(doc(alice(), 'users/alice'), { uid: 'alice', name: 'Alice' }));
    await assertSucceeds(getDoc(doc(alice(), 'users/alice')));
    await assertSucceeds(updateDoc(doc(alice(), 'users/alice'), { name: 'Al' }));
  });
  it('other users and signed-out users cannot read or write it', async () => {
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'users/alice'), { uid: 'alice' }));
    await assertFails(getDoc(doc(bob(), 'users/alice')));
    await assertFails(getDoc(doc(anon(), 'users/alice')));
    await assertFails(setDoc(doc(bob(), 'users/alice'), { uid: 'alice' }));
  });
  it('client cannot grant itself a plan or role', async () => {
    await assertFails(setDoc(doc(alice(), 'users/alice'), { uid: 'alice', plan: 'pro' }));
    await assertFails(setDoc(doc(alice(), 'users/alice'), { uid: 'alice', role: 'admin' }));
  });
  it('uid field must match the document id', async () => {
    await assertFails(setDoc(doc(alice(), 'users/alice'), { uid: 'bob' }));
  });
});

describe('health records', () => {
  it('owner can create a valid food log, read, update and delete it', async () => {
    const ref = doc(alice(), 'users/alice/foodLogs/f1');
    await assertSucceeds(setDoc(ref, record('alice', 'f1', { calories: 220 })));
    await assertSucceeds(getDoc(ref));
    await assertSucceeds(updateDoc(ref, { calories: 230, updatedAt: Timestamp.now() }));
    await assertSucceeds(deleteDoc(ref));
  });
  it('rejects records missing required fields or with a bad date / source', async () => {
    const ref = doc(alice(), 'users/alice/waterLogs/w1');
    const { tz: _tz, ...noTz } = record('alice', 'w1');
    await assertFails(setDoc(ref, noTz));
    await assertFails(setDoc(ref, record('alice', 'w1', { date: '14/11/2026' })));
    await assertFails(setDoc(ref, record('alice', 'w1', { source: 'hacker' })));
    await assertFails(setDoc(ref, record('alice', 'other-id')));
  });
  it('cannot write records into another user or with another uid', async () => {
    await assertFails(setDoc(doc(bob(), 'users/alice/foodLogs/f1'), record('alice', 'f1')));
    await assertFails(setDoc(doc(alice(), 'users/alice/foodLogs/f1'), record('bob', 'f1')));
  });
  it('cannot change uid or createdAt on update', async () => {
    const ref = doc(alice(), 'users/alice/weightLogs/x');
    await assertSucceeds(setDoc(ref, record('alice', 'x', { kg: 70 })));
    await assertFails(updateDoc(ref, { createdAt: Timestamp.fromMillis(0) }));
  });
  it('favourite foods: only the owner, only complete records, immutable owner', async () => {
    const ref = doc(alice(), 'users/alice/favoriteFoods/x');
    await assertSucceeds(setDoc(ref, record('alice', 'x', { name: 'Idli', servings: 2 })));
    await assertSucceeds(getDocs(collection(alice(), 'users/alice/favoriteFoods')));
    await assertSucceeds(updateDoc(ref, { status: 'deleted', updatedAt: Timestamp.now() }));
    await assertFails(updateDoc(ref, { uid: 'bob' }));
    await assertFails(getDoc(doc(bob(), 'users/alice/favoriteFoods/x')));
    await assertFails(getDocs(collection(bob(), 'users/alice/favoriteFoods')));
    await assertFails(setDoc(doc(bob(), 'users/alice/favoriteFoods/y'), record('alice', 'y')));
    await assertFails(setDoc(doc(alice(), 'users/alice/favoriteFoods/z'), { name: 'Idli' }));
  });
  it('unknown subcollections are denied', async () => {
    await assertFails(setDoc(doc(alice(), 'users/alice/secrets/x'), record('alice', 'x')));
  });
  it('other users cannot list my logs', async () => {
    await assertFails(getDocs(collection(bob(), 'users/alice/foodLogs')));
    await assertSucceeds(getDocs(collection(alice(), 'users/alice/foodLogs')));
  });
});

describe('AI threads', () => {
  it('client can read but not write messages', async () => {
    await assertSucceeds(getDocs(collection(alice(), 'users/alice/aiThreads/t1/messages')));
    await assertFails(setDoc(doc(alice(), 'users/alice/aiThreads/t1/messages/m1'), { text: 'hi' }));
    await assertFails(getDocs(collection(bob(), 'users/alice/aiThreads/t1/messages')));
  });
});

describe('server-only collections', () => {
  it('entitlements: owner reads, nobody writes', async () => {
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'entitlements/alice'), { plan: 'free' }));
    await assertSucceeds(getDoc(doc(alice(), 'entitlements/alice')));
    await assertFails(getDoc(doc(bob(), 'entitlements/alice')));
    await assertFails(setDoc(doc(alice(), 'entitlements/alice'), { plan: 'pro' }));
  });
  it('foods, exercises, appConfig: signed-in read only', async () => {
    for (const c of ['foods', 'exercises', 'appConfig']) {
      await assertSucceeds(getDoc(doc(alice(), `${c}/x`)));
      await assertFails(getDoc(doc(anon(), `${c}/x`)));
      await assertFails(setDoc(doc(alice(), `${c}/x`), { a: 1 }));
    }
  });
  it('Phase 1: accountCountry, usage counters and App Check metrics are server-only', async () => {
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'accountCountry/alice'), { uid: 'alice', country: 'IN' }));
    for (const p of ['accountCountry/alice', 'usage/alice_coachChat_20261205', 'metrics/appCheck_20261205']) {
      await assertFails(getDoc(doc(alice(), p)));
      await assertFails(setDoc(doc(alice(), p), { uid: 'alice', country: 'US' }));
    }
  });
  it('unknown top-level collections are denied', async () => {
    await assertFails(getDoc(doc(alice(), 'anything/x')));
    await assertFails(setDoc(doc(alice(), 'anything/x'), { a: 1 }));
  });
});

describe('premium micronutrients', () => {
  it('only active Premium / Pro users can read foodMicros', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const d = ctx.firestore();
      await setDoc(doc(d, 'foodMicros/usda-1'), { sodiumMg: 1 });
      await setDoc(doc(d, 'entitlements/alice'), { plan: 'premium', expiresAt: Timestamp.fromMillis(Date.now() + 86400000) });
      await setDoc(doc(d, 'entitlements/bob'), { plan: 'pro', expiresAt: Timestamp.fromMillis(Date.now() - 1000) });
    });
    await assertSucceeds(getDoc(doc(alice(), 'foodMicros/usda-1')));
    await assertFails(getDoc(doc(bob(), 'foodMicros/usda-1'))); // expired
    await assertFails(getDoc(doc(env.authenticatedContext('carol').firestore(), 'foodMicros/usda-1'))); // free
    await assertFails(setDoc(doc(alice(), 'foodMicros/usda-1'), { sodiumMg: 0 }));
  });
  it('trial and cancelled entitlements keep access until they end; expired never does', async () => {
    const soon = Timestamp.fromMillis(Date.now() + 86400000);
    await env.withSecurityRulesDisabled(async (ctx) => {
      const d = ctx.firestore();
      await setDoc(doc(d, 'foodMicros/usda-2'), { sodiumMg: 1 });
      await setDoc(doc(d, 'entitlements/dan'), { plan: 'pro', status: 'trialing', expiresAt: soon });
      await setDoc(doc(d, 'entitlements/eve'), { plan: 'premium', status: 'cancelled', expiresAt: soon });
      await setDoc(doc(d, 'entitlements/fay'), { plan: 'premium', status: 'expired', expiresAt: soon });
    });
    const as = (u: string) => env.authenticatedContext(u).firestore();
    await assertSucceeds(getDoc(doc(as('dan'), 'foodMicros/usda-2')));
    await assertSucceeds(getDoc(doc(as('eve'), 'foodMicros/usda-2')));
    await assertFails(getDoc(doc(as('fay'), 'foodMicros/usda-2')));
  });
});

describe('billing records', () => {
  it('billing/{uid} (trial history, store events) is server-only', async () => {
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'billing/alice'), { trialUsedAt: now }));
    await assertFails(getDoc(doc(alice(), 'billing/alice')));
    await assertFails(setDoc(doc(alice(), 'billing/alice'), { trialUsedAt: null }));
    await assertFails(setDoc(doc(alice(), 'entitlements/alice'), { plan: 'pro', status: 'trialing' }));
  });
});

describe('plan interest', () => {
  it('owner records interest in a paid plan only, with allowed fields', async () => {
    const ok = { uid: 'alice', plan: 'pro', currency: 'INR', country: 'IN', updatedAt: now };
    await assertSucceeds(setDoc(doc(alice(), 'planInterest/alice'), ok));
    await assertSucceeds(setDoc(doc(alice(), 'planInterest/alice'), { ...ok, plan: 'premium' }));
    await assertSucceeds(setDoc(doc(alice(), 'planInterest/alice'), { ...ok, period: 'yearly' }));
    await assertFails(setDoc(doc(alice(), 'planInterest/alice'), { ...ok, period: 'weekly' }));
    await assertFails(setDoc(doc(alice(), 'planInterest/alice'), { ...ok, plan: 'free' }));
    await assertFails(setDoc(doc(alice(), 'planInterest/alice'), { ...ok, paid: true }));
    await assertFails(setDoc(doc(bob(), 'planInterest/alice'), ok));
    await assertFails(getDoc(doc(bob(), 'planInterest/alice')));
  });
});

describe('store waitlist', () => {
  it('owner can join once with allowed fields only', async () => {
    await assertSucceeds(setDoc(doc(alice(), 'storeWaitlist/alice'), { uid: 'alice', createdAt: now, country: 'IN', language: 'te' }));
    await assertFails(setDoc(doc(alice(), 'storeWaitlist/bob'), { uid: 'bob', createdAt: now }));
    await assertFails(setDoc(doc(bob(), 'storeWaitlist/bob'), { uid: 'bob', createdAt: now, email: 'x' }));
  });
});

// ---------------------------------------------------------------- Added with the access lifecycle, admin and testimonials
const DAYMS = 86_400_000;
const staffCtx = (uid: string, role: string) => env.authenticatedContext(uid, { role }).firestore();
const seed = (path: string, data: Record<string, unknown>) => env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), path), data));
const accessDoc = (signUpMs: number) => ({
  uid: 'alice',
  createdAt: Timestamp.fromMillis(signUpMs),
  welcomeEndsAt: Timestamp.fromMillis(signUpMs + 7 * DAYMS),
  trialEndsAt: Timestamp.fromMillis(signUpMs + 37 * DAYMS),
  welcomePlan: 'pro',
  trialPlan: 'premium',
  eligible: true,
  configVersion: 1,
});

describe('access/{uid} free stages', () => {
  it('the owner can read but never write their access record', async () => {
    await seed('access/alice', accessDoc(Date.now()));
    await assertSucceeds(getDoc(doc(alice(), 'access/alice')));
    await assertFails(getDoc(doc(bob(), 'access/alice')));
    await assertFails(setDoc(doc(alice(), 'access/alice'), accessDoc(Date.now() + 1000 * DAYMS)));
    await assertFails(updateDoc(doc(alice(), 'access/alice'), { eligible: true }));
  });
  it.each([
    ['Day 1', 0, true],
    ['Day 7', 6.5, true],
    ['Day 8', 7.5, true],
    ['Day 37', 36.5, true],
    ['Day 38', 37.5, false],
  ])('%s: premium micronutrients readable = %s', async (_label, daysAgo, allowed) => {
    await seed('access/alice', accessDoc(Date.now() - (daysAgo as number) * DAYMS));
    await seed('foodMicros/x', { ironMg: 1 });
    const read = getDoc(doc(alice(), 'foodMicros/x'));
    await (allowed ? assertSucceeds(read) : assertFails(read));
  });
  it('someone who already had free stages (eligible false) gets nothing from them', async () => {
    await seed('access/alice', { ...accessDoc(Date.now()), eligible: false });
    await seed('foodMicros/x', { ironMg: 1 });
    await assertFails(getDoc(doc(alice(), 'foodMicros/x')));
  });
});

describe('profile photo URL', () => {
  it('may only point at the user own profile file', async () => {
    const own = 'https://firebasestorage.googleapis.com/v0/b/fit-me1.firebasestorage.app/o/users%2Falice%2Fprofile%2Favatar-1794900000000.jpg?alt=media&token=abc';
    await assertSucceeds(setDoc(doc(alice(), 'users/alice'), { uid: 'alice', photoURL: own, photoPath: 'users/alice/profile/avatar-1794900000000.jpg' }));
    await assertSucceeds(updateDoc(doc(alice(), 'users/alice'), { photoURL: null, photoPath: null }));
    await assertFails(updateDoc(doc(alice(), 'users/alice'), { photoURL: own.replace('users%2Falice', 'users%2Fbob') }));
    await assertFails(updateDoc(doc(alice(), 'users/alice'), { photoURL: 'https://evil.example.com/x.jpg' }));
    await assertFails(updateDoc(doc(alice(), 'users/alice'), { photoPath: 'users/bob/profile/avatar-1794900000000.jpg' }));
  });
});

describe('device summaries (healthDaily)', () => {
  it('owner can create and update a daily summary; others cannot read it', async () => {
    const ref = doc(alice(), 'users/alice/healthDaily/device-2026-11-21');
    await assertSucceeds(setDoc(ref, record('alice', 'device-2026-11-21', { source: 'device', steps: 8000, heartRateAvg: 72 })));
    await assertSucceeds(updateDoc(ref, { steps: 9000, updatedAt: Timestamp.now() }));
    await assertFails(getDoc(doc(bob(), 'users/alice/healthDaily/device-2026-11-21')));
  });
  it('accepts the watch details of 2.13 from the owner only', async () => {
    const full = { source: 'device', hourlyHr: [{ hour: 7, avg: 68, min: 60, max: 90 }], bpSys: 118, bpDia: 76, bpAt: 1, latestHr: 77, latestHrAt: 1, heightCm: 172 };
    await assertSucceeds(setDoc(doc(alice(), 'users/alice/healthDaily/device-2026-12-21'), record('alice', 'device-2026-12-21', full)));
    await assertFails(setDoc(doc(bob(), 'users/alice/healthDaily/device-2026-12-20'), record('alice', 'device-2026-12-20', full)));
    await assertFails(updateDoc(doc(bob(), 'users/alice/healthDaily/device-2026-12-21'), { latestHr: 200 }));
    await assertSucceeds(setDoc(doc(alice(), 'users/alice/settings/devices'), { health: { sources: [{ app: 'com.garmin', name: 'Garmin', types: ['steps'], lastAt: 1 }] } }, { merge: true }));
    await assertFails(getDoc(doc(bob(), 'users/alice/settings/devices')));
  });
});

describe('testimonials', () => {
  beforeEach(async () => {
    await seed('testimonials/t1', { id: 't1', uid: 'alice', status: 'pending', testimonial: 'x' });
    await seed('publicTestimonials/t2', { id: 't2', displayName: 'Ravi', testimonial: 'Great' });
  });
  it('pending submissions: the author and staff only, never public', async () => {
    await assertSucceeds(getDoc(doc(alice(), 'testimonials/t1')));
    await assertSucceeds(getDoc(doc(staffCtx('mod', 'moderator'), 'testimonials/t1')));
    await assertFails(getDoc(doc(bob(), 'testimonials/t1')));
    await assertFails(getDoc(doc(anon(), 'testimonials/t1')));
    await assertFails(getDocs(collection(anon(), 'testimonials')));
  });
  it('nobody writes submissions from a client (Cloud Functions validate and publish)', async () => {
    await assertFails(setDoc(doc(alice(), 'testimonials/t3'), { uid: 'alice', status: 'approved' }));
    await assertFails(updateDoc(doc(alice(), 'testimonials/t1'), { status: 'approved' }));
    await assertFails(setDoc(doc(staffCtx('adm', 'admin'), 'publicTestimonials/t9'), { id: 't9' }));
  });
  it('approved copies are public', async () => {
    await assertSucceeds(getDoc(doc(anon(), 'publicTestimonials/t2')));
    await assertSucceeds(getDocs(collection(anon(), 'publicTestimonials')));
  });
});

describe('admin data', () => {
  it('activity log: super admin, admin and finance read, nobody writes, changes or deletes', async () => {
    await seed('adminLogs/l1', { action: 'x' });
    await assertSucceeds(getDoc(doc(staffCtx('sa', 'superAdmin'), 'adminLogs/l1')));
    await assertFails(getDoc(doc(staffCtx('mod', 'moderator'), 'adminLogs/l1')));
    await assertFails(getDoc(doc(alice(), 'adminLogs/l1')));
    await assertFails(setDoc(doc(staffCtx('sa', 'superAdmin'), 'adminLogs/l2'), { action: 'forged' }));
    await assertFails(updateDoc(doc(staffCtx('sa', 'superAdmin'), 'adminLogs/l1'), { action: 'changed' }));
    await assertFails(deleteDoc(doc(staffCtx('sa', 'superAdmin'), 'adminLogs/l1')));
  });
  it('a made-up role claim gives no staff access', async () => {
    await seed('adminLogs/l1', { action: 'x' });
    await assertFails(getDoc(doc(staffCtx('x', 'owner'), 'adminLogs/l1')));
  });
  it('config, staff list, suggestions: staff read only; config writes only through Functions', async () => {
    await seed('staff/s1', { role: 'admin' });
    await seed('foodSuggestions/f1', { status: 'pending' });
    await assertSucceeds(getDoc(doc(staffCtx('mod', 'moderator'), 'staff/s1')));
    await assertSucceeds(getDoc(doc(staffCtx('mod', 'moderator'), 'foodSuggestions/f1')));
    await assertFails(getDoc(doc(alice(), 'foodSuggestions/f1')));
    await assertFails(setDoc(doc(staffCtx('sa', 'superAdmin'), 'appConfig/pricing'), { version: 99 }));
    await assertFails(setDoc(doc(staffCtx('sa', 'superAdmin'), 'staff/alice'), { role: 'superAdmin' }));
  });
  it('trial registry and user status cannot be written by clients', async () => {
    await assertFails(setDoc(doc(alice(), 'trialRegistry/abc'), { uid: 'alice' }));
    await assertFails(setDoc(doc(alice(), 'userStatus/alice'), { disabled: false }));
    await seed('userStatus/alice', { disabled: true });
    await assertSucceeds(getDoc(doc(alice(), 'userStatus/alice')));
  });
  it('wearable links and server config are server-only (no client read or write, not even staff)', async () => {
    await seed('wearableLinks/alice', { uid: 'alice', owUserId: 'ow-1' });
    await seed('serverConfig/openWearables', { baseUrl: 'https://ow.example' });
    await assertFails(getDoc(doc(alice(), 'wearableLinks/alice')));
    await assertFails(setDoc(doc(alice(), 'wearableLinks/alice'), { owUserId: 'other' }));
    await assertFails(getDoc(doc(staffCtx('sa', 'superAdmin'), 'serverConfig/openWearables')));
    await assertFails(setDoc(doc(alice(), 'serverConfig/openWearables'), { baseUrl: 'https://evil.example' }));
  });
  it('cloud wearable days are readable only by their owner', async () => {
    await seed('users/alice/healthDaily/cloud-2026-11-20', { uid: 'alice', steps: 9000 });
    await assertSucceeds(getDoc(doc(alice(), 'users/alice/healthDaily/cloud-2026-11-20')));
    await assertFails(getDoc(doc(bob(), 'users/alice/healthDaily/cloud-2026-11-20')));
  });
});

describe('v4 admin and member collections', () => {
  it('section matrix: finance cannot read testimonials; content cannot read the admin log; support reads food suggestions', async () => {
    await seed('testimonials/t1', { uid: 'zed', status: 'pending' });
    await seed('adminLogs/l1', { action: 'x' });
    await seed('foodSuggestions/f1', { status: 'pending' });
    await assertFails(getDoc(doc(staffCtx('fin', 'finance'), 'testimonials/t1')));
    await assertSucceeds(getDoc(doc(staffCtx('ed', 'content'), 'testimonials/t1')));
    await assertFails(getDoc(doc(staffCtx('ed', 'content'), 'adminLogs/l1')));
    await assertSucceeds(getDoc(doc(staffCtx('fin', 'finance'), 'adminLogs/l1')));
    await assertSucceeds(getDoc(doc(staffCtx('sup', 'support'), 'foodSuggestions/f1')));
  });
  it('payments, coupons, notifications, contact messages, diagnostics, webhook logs: no client access at all', async () => {
    for (const c of ['payments/p1', 'coupons/SAVE10', 'notifications/n1', 'contactMessages/m1', 'diagnostics/d1', 'webhookLogs/w1']) {
      await seed(c, { uid: 'alice' });
      await assertFails(getDoc(doc(alice(), c)));
      await assertFails(getDoc(doc(staffCtx('sa', 'superAdmin'), c)));
      await assertFails(setDoc(doc(alice(), c), { uid: 'alice' }));
    }
  });
  it('grants: owner reads, nobody writes', async () => {
    await seed('grants/alice', { plan: 'pro', expiresAtMs: null });
    await assertSucceeds(getDoc(doc(alice(), 'grants/alice')));
    await assertFails(getDoc(doc(bob(), 'grants/alice')));
    await assertFails(setDoc(doc(alice(), 'grants/alice'), { plan: 'pro' }));
  });
  it('inbox: owner reads and only marks read', async () => {
    await seed('users/alice/inbox/i1', { title: { en: 'Hi' }, readAt: null });
    await assertSucceeds(getDoc(doc(alice(), 'users/alice/inbox/i1')));
    await assertSucceeds(updateDoc(doc(alice(), 'users/alice/inbox/i1'), { readAt: new Date() }));
    await assertFails(updateDoc(doc(alice(), 'users/alice/inbox/i1'), { title: { en: 'changed' } }));
    await assertFails(setDoc(doc(alice(), 'users/alice/inbox/i2'), { title: { en: 'fake' } }));
    await assertFails(getDoc(doc(bob(), 'users/alice/inbox/i1')));
  });
  it('inbox: the app may keep a reminder it showed, but cannot forge a message from FitMe', async () => {
    const local = { kind: 'local', category: 'water', title: { en: 'Time for water' }, body: { en: 'A glass now keeps you on track.' }, createdAt: serverTimestamp(), shownAt: new Date(Date.now() - 60000), readAt: null };
    await assertSucceeds(setDoc(doc(alice(), 'users/alice/inbox/local-1'), local));
    await assertFails(setDoc(doc(alice(), 'users/alice/inbox/x1'), { ...local, kind: 'admin' }));
    await assertFails(setDoc(doc(alice(), 'users/alice/inbox/x2'), { ...local, kind: 'support' }));
    await assertFails(setDoc(doc(alice(), 'users/alice/inbox/x3'), { ...local, link: 'https://example.com' }));
    await assertFails(setDoc(doc(alice(), 'users/alice/inbox/x4'), { ...local, shownAt: new Date(Date.now() + 3600000) }));
    await assertFails(setDoc(doc(bob(), 'users/alice/inbox/x5'), local));
    await assertSucceeds(deleteDoc(doc(alice(), 'users/alice/inbox/local-1')));
  });
  it('points: the owner reads the ledger and balance; no app can write a point', async () => {
    await seed('users/alice/points/_balance', { kind: 'balance', balance: 10, lifetime: 10 });
    await seed('users/alice/points/food_logged-2026-12-23', { kind: 'earn', rule: 'food_logged', points: 5, date: '2026-12-23' });
    await assertSucceeds(getDoc(doc(alice(), 'users/alice/points/_balance')));
    await assertSucceeds(getDoc(doc(alice(), 'users/alice/points/food_logged-2026-12-23')));
    await assertFails(setDoc(doc(alice(), 'users/alice/points/_balance'), { kind: 'balance', balance: 99999, lifetime: 99999 }));
    await assertFails(updateDoc(doc(alice(), 'users/alice/points/_balance'), { balance: 99999 }));
    await assertFails(setDoc(doc(alice(), 'users/alice/points/water_goal-2026-12-23'), { kind: 'earn', rule: 'water_goal', points: 500, date: '2026-12-23' }));
    await assertFails(deleteDoc(doc(alice(), 'users/alice/points/food_logged-2026-12-23')));
    await assertFails(getDoc(doc(bob(), 'users/alice/points/_balance')));
    await assertFails(setDoc(doc(bob(), 'users/alice/points/x'), { kind: 'earn', points: 5 }));
  });
  it('published pages are public; drafts are not; public config readable before sign-in', async () => {
    await seed('pages/faq-1', { published: true, title: { en: 'Q' } });
    await seed('pages/draft', { published: false });
    const anon = env.unauthenticatedContext().firestore();
    await assertSucceeds(getDoc(doc(anon, 'pages/faq-1')));
    await assertFails(getDoc(doc(anon, 'pages/draft')));
    await seed('appConfig/strings', { strings: {} });
    await seed('appConfig/billing', { mode: 'interest' });
    await assertSucceeds(getDoc(doc(anon, 'appConfig/strings')));
    await assertFails(getDoc(doc(anon, 'appConfig/billing')));
    await assertFails(setDoc(doc(staffCtx('sa', 'superAdmin'), 'pages/faq-1'), { published: false }));
  });
});

describe('public website collections', () => {
  const msg = (extra: Record<string, unknown> = {}) => ({
    name: 'Asha',
    email: 'asha@example.com',
    subject: 'Hello',
    message: 'A question about the app.',
    createdAt: serverTimestamp(),
    status: 'new',
    source: 'website',
    locale: 'en-IN',
    ...extra,
  });
  it('contact_messages: anyone can send a well-formed message, nobody else can read it', async () => {
    await assertSucceeds(setDoc(doc(anon(), 'contact_messages/m1'), msg()));
    await assertFails(setDoc(doc(anon(), 'contact_messages/m2'), msg({ email: 'not-an-email' })));
    await assertFails(setDoc(doc(anon(), 'contact_messages/m3'), msg({ message: 'short' })));
    await assertFails(setDoc(doc(anon(), 'contact_messages/m4'), msg({ status: 'handled' })));
    await assertFails(setDoc(doc(anon(), 'contact_messages/m5'), msg({ admin: true })));
    await assertFails(getDoc(doc(anon(), 'contact_messages/m1')));
    await assertFails(getDoc(doc(alice(), 'contact_messages/m1')));
    await assertSucceeds(getDoc(doc(staffCtx('s1', 'support'), 'contact_messages/m1')));
    await assertFails(updateDoc(doc(anon(), 'contact_messages/m1'), { status: 'spam' }));
  });
  it('app_config: release info is public, only super admin and admin change it', async () => {
    await seed('app_config/android', { latestVersionName: '2.0.1' });
    await assertSucceeds(getDoc(doc(anon(), 'app_config/android')));
    await assertSucceeds(getDoc(doc(anon(), 'app_config/ios')));
    await assertFails(getDoc(doc(anon(), 'app_config/secret')));
    await assertFails(setDoc(doc(alice(), 'app_config/android'), { apkUrl: 'https://evil.example/x.apk' }));
    await assertFails(setDoc(doc(staffCtx('c1', 'content'), 'app_config/android'), { apkUrl: 'x' }));
    await assertSucceeds(setDoc(doc(staffCtx('a1', 'admin'), 'app_config/ios'), { testflightUrl: 'https://testflight.apple.com/join/x' }));
  });
  it('ios_waitlist: public create only; staff read', async () => {
    await assertSucceeds(setDoc(doc(anon(), 'ios_waitlist/w1'), { email: 'a@b.co', createdAt: serverTimestamp(), source: 'download_page' }));
    await assertFails(setDoc(doc(anon(), 'ios_waitlist/w2'), { email: 'a@b.co', createdAt: serverTimestamp(), extra: 1 }));
    await assertFails(getDoc(doc(anon(), 'ios_waitlist/w1')));
    await assertSucceeds(getDoc(doc(staffCtx('s1', 'support'), 'ios_waitlist/w1')));
  });
  it('deletion_requests: public create only; app_downloads: server only', async () => {
    await assertSucceeds(addDoc(collection(anon(), 'deletion_requests'), { email: 'a@b.co', reason: '', requestedAt: serverTimestamp(), status: 'pending' }));
    await assertFails(addDoc(collection(anon(), 'deletion_requests'), { email: 'a@b.co', reason: '', requestedAt: serverTimestamp(), status: 'done' }));
    await assertFails(addDoc(collection(anon(), 'app_downloads'), { at: 1 }));
    // Support staff change only the handling fields, never the request itself.
    await seed('deletion_requests/d1', { email: 'a@b.co', reason: '', status: 'pending' });
    await assertSucceeds(updateDoc(doc(staffCtx('s1', 'support'), 'deletion_requests/d1'), { status: 'done', handledBy: 's1' }));
    await assertFails(updateDoc(doc(staffCtx('s1', 'support'), 'deletion_requests/d1'), { email: 'other@b.co' }));
  });
});

describe('progress photos (records)', () => {
  it('owner creates a record that points at their own file; others cannot read it', async () => {
    const ref = doc(alice(), 'users/alice/progressPhotos/abcdefghij12');
    await assertSucceeds(setDoc(ref, record('alice', 'abcdefghij12', { pose: 'front', path: 'users/alice/progressPhotos/abcdefghij12.jpg', width: 900, height: 1600, bytes: 200000, weightKg: 70 })));
    await assertFails(getDoc(doc(bob(), 'users/alice/progressPhotos/abcdefghij12')));
    await assertSucceeds(updateDoc(ref, { status: 'deleted', updatedAt: Timestamp.now() }));
    await assertSucceeds(deleteDoc(ref));
  });
  it('a record cannot point at another file or user, or use an unknown pose', async () => {
    await assertFails(setDoc(doc(alice(), 'users/alice/progressPhotos/abcdefghij12'), record('alice', 'abcdefghij12', { pose: 'front', path: 'users/bob/progressPhotos/abcdefghij12.jpg' })));
    await assertFails(setDoc(doc(alice(), 'users/alice/progressPhotos/abcdefghij12'), record('alice', 'abcdefghij12', { pose: 'front', path: 'users/alice/progressPhotos/other.jpg' })));
    await assertFails(setDoc(doc(alice(), 'users/alice/progressPhotos/abcdefghij12'), record('alice', 'abcdefghij12', { pose: 'top', path: 'users/alice/progressPhotos/abcdefghij12.jpg' })));
  });
});

describe('reminder and privacy settings', () => {
  it('owner reads and writes notifications and privacy settings; others cannot', async () => {
    await assertSucceeds(setDoc(doc(alice(), 'users/alice/settings/notifications'), { reminders: { enabled: true } }));
    await assertSucceeds(setDoc(doc(alice(), 'users/alice/settings/privacy'), { blurProgressPhotos: true }));
    await assertFails(getDoc(doc(bob(), 'users/alice/settings/notifications')));
    await assertFails(setDoc(doc(alice(), 'users/alice/settings/other'), { x: 1 }));
  });
});

describe('yoga (Phase 4)', () => {
  it('owner saves routines and the private safety check; nobody else can read them', async () => {
    const ref = doc(alice(), 'users/alice/yogaRoutines/r1');
    await assertSucceeds(setDoc(ref, record('alice', 'r1', { name: 'Morning', restSec: 10, steps: [{ item: 'tadasana', sec: 30 }] })));
    await assertFails(getDoc(doc(bob(), 'users/alice/yogaRoutines/r1')));
    await assertFails(setDoc(doc(bob(), 'users/alice/yogaRoutines/r2'), record('alice', 'r2', { name: 'x' })));
    await assertFails(setDoc(doc(alice(), 'users/alice/yogaRoutines/r3'), { name: 'missing record fields' }));
    await assertSucceeds(setDoc(doc(alice(), 'users/alice/settings/yogaSafety'), { flags: ['pregnancy'] }));
    await assertFails(getDoc(doc(bob(), 'users/alice/settings/yogaSafety')));
    await assertFails(getDoc(doc(anon(), 'users/alice/settings/yogaSafety')));
  });
});

describe('glucose and medicines (Phase 6)', () => {
  it('owner-only, with checked shapes', async () => {
    const g = doc(alice(), 'users/alice/glucoseLogs/g1');
    await assertSucceeds(setDoc(g, record('alice', 'g1', { mgdl: 110, context: 'fasting', minutes: 420 })));
    await assertFails(getDoc(doc(bob(), 'users/alice/glucoseLogs/g1')));
    await assertFails(getDoc(doc(anon(), 'users/alice/glucoseLogs/g1')));
    await assertFails(setDoc(doc(alice(), 'users/alice/glucoseLogs/g2'), record('alice', 'g2', { mgdl: 5000, context: 'fasting', minutes: 420 })));
    await assertFails(setDoc(doc(alice(), 'users/alice/glucoseLogs/g3'), record('alice', 'g3', { mgdl: 110, context: 'lunch', minutes: 420 })));
    const m = doc(alice(), 'users/alice/medications/m1');
    await assertSucceeds(setDoc(m, record('alice', 'm1', { name: 'Metformin', dosage: '1 tablet', frequency: 'daily', times: [480] })));
    await assertFails(setDoc(doc(alice(), 'users/alice/medications/m2'), record('alice', 'm2', { name: 'X', frequency: 'daily', times: [480] })));
    await assertFails(getDoc(doc(bob(), 'users/alice/medications/m1')));
    const d = doc(alice(), 'users/alice/medicationDoses/m1-2026-12-01-0480');
    await assertSucceeds(setDoc(d, record('alice', 'm1-2026-12-01-0480', { medId: 'm1', slot: 480, outcome: 'taken' })));
    await assertFails(setDoc(doc(alice(), 'users/alice/medicationDoses/x'), record('alice', 'x', { medId: 'm1', slot: 480, outcome: 'doubled' })));
    await assertSucceeds(setDoc(doc(alice(), 'users/alice/settings/glucose'), { unit: 'mmol', targets: { fasting: { low: 80, high: 130 } } }));
    await assertFails(getDoc(doc(bob(), 'users/alice/settings/glucose')));
  });
});

describe('meal and fitness plans (Phase 7)', () => {
  it('owner-only, bounded days, short clinician note', async () => {
    const day = { date: '2026-12-07', meals: [] };
    const m = doc(alice(), 'users/alice/mealPlans/p1');
    await assertSucceeds(setDoc(m, record('alice', 'p1', { days: [day], calories: 1800, proteinG: 80 })));
    await assertFails(getDoc(doc(bob(), 'users/alice/mealPlans/p1')));
    await assertFails(setDoc(doc(alice(), 'users/alice/mealPlans/p2'), record('alice', 'p2', { days: Array(8).fill(day), calories: 1800 })));
    await assertFails(setDoc(doc(alice(), 'users/alice/mealPlans/p3'), record('alice', 'p3', { days: [day], calories: 100 })));
    const f = doc(alice(), 'users/alice/fitnessPlans/f1');
    await assertSucceeds(setDoc(f, record('alice', 'f1', { days: Array(28).fill({ date: '2026-12-07', sessions: [] }), goal: 'diabetes', clinicianNote: 'No running' })));
    await assertFails(getDoc(doc(bob(), 'users/alice/fitnessPlans/f1')));
    await assertFails(setDoc(doc(alice(), 'users/alice/fitnessPlans/f2'), record('alice', 'f2', { days: [day], goal: 'superhuman' })));
    await assertFails(setDoc(doc(alice(), 'users/alice/fitnessPlans/f3'), record('alice', 'f3', { days: [day], goal: 'lose', clinicianNote: 'x'.repeat(501) })));
  });
});

describe('planner items (schedule)', () => {
  it('owner plans, completes and skips items', async () => {
    const ref = doc(alice(), 'users/alice/schedule/s1');
    await assertSucceeds(setDoc(ref, record('alice', 's1', { status: 'planned', title: 'Run', kind: 'workout', timeMinutes: 420, repeat: 'none' })));
    await assertSucceeds(updateDoc(ref, { status: 'completed', updatedAt: Timestamp.now() }));
    await assertSucceeds(updateDoc(ref, { status: 'skipped', updatedAt: Timestamp.now() }));
    await assertFails(getDoc(doc(bob(), 'users/alice/schedule/s1')));
  });
});

describe('website purchases are server-only', () => {
  it('users can never write their own entitlement, orders, payments or sign-in links', async () => {
    await assertFails(setDoc(doc(alice(), 'entitlements/alice'), { plan: 'pro', status: 'active' }));
    await assertFails(setDoc(doc(alice(), 'billingOrders/fm_pm_alice_1'), { uid: 'alice', status: 'paid' }));
    await assertFails(setDoc(doc(alice(), 'payments/cf_fm_pm_alice_1'), { uid: 'alice', status: 'paid' }));
    await assertFails(getDoc(doc(alice(), 'billingOrders/fm_pm_alice_1')));
    await assertFails(getDoc(doc(alice(), 'webLinks/abcdefghijklmnopqrstuvwxyz')));
    await assertFails(setDoc(doc(alice(), 'webLinks/abcdefghijklmnopqrstuvwxyz'), { uid: 'alice' }));
    await assertFails(setDoc(doc(alice(), 'appConfig/billing'), { cashfreeMode: 'live' }));
  });
});

describe('guest (anonymous) accounts', () => {
  // Firebase Anonymous Auth: a normal uid, sign_in_provider "anonymous", no email.
  const guest = (uid: string) => env.authenticatedContext(uid, { firebase: { sign_in_provider: 'anonymous' } }).firestore();

  it('a guest creates and reads their own profile, consent record and logs', async () => {
    const g = guest('guestA');
    await assertSucceeds(setDoc(doc(g, 'users/guestA'), { uid: 'guestA', name: '', targetsSource: 'general' }));
    await assertSucceeds(getDoc(doc(g, 'users/guestA')));
    await assertSucceeds(setDoc(doc(g, 'users/guestA/settings/consents'), { uid: 'guestA', health: true, privacy: true, version: '2026-12' }));
    await assertSucceeds(setDoc(doc(g, 'users/guestA/waterLogs/w1'), record('guestA', 'w1', { ml: 250 })));
    await assertSucceeds(getDoc(doc(g, 'users/guestA/waterLogs/w1')));
  });

  it('guest A cannot read or write guest B (profile, logs, consents, list)', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'users/guestB'), { uid: 'guestB', name: '' });
      await setDoc(doc(ctx.firestore(), 'users/guestB/waterLogs/w1'), record('guestB', 'w1', { ml: 250 }));
      await setDoc(doc(ctx.firestore(), 'users/guestB/settings/consents'), { uid: 'guestB', health: true });
    });
    const a = guest('guestA');
    await assertFails(getDoc(doc(a, 'users/guestB')));
    await assertFails(getDoc(doc(a, 'users/guestB/waterLogs/w1')));
    await assertFails(getDocs(collection(a, 'users/guestB/waterLogs')));
    await assertFails(getDoc(doc(a, 'users/guestB/settings/consents')));
    await assertFails(setDoc(doc(a, 'users/guestB/waterLogs/w2'), record('guestB', 'w2', { ml: 250 })));
    await assertFails(updateDoc(doc(a, 'users/guestB'), { name: 'x' }));
    await assertFails(deleteDoc(doc(a, 'users/guestB')));
    // A registered user cannot read a guest either, and the other way round.
    await assertFails(getDoc(doc(alice(), 'users/guestB')));
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'users/alice'), { uid: 'alice' }));
    await assertFails(getDoc(doc(a, 'users/alice')));
  });

  it('optional contact email: a valid address only, and never marked verified by the client', async () => {
    const g = guest('guestA');
    await assertSucceeds(setDoc(doc(g, 'users/guestA'), { uid: 'guestA', contactEmail: 'me@example.com', emailVerified: false }));
    await assertFails(setDoc(doc(g, 'users/guestA'), { uid: 'guestA', contactEmail: 'me@example.com', emailVerified: true }));
    await assertFails(setDoc(doc(g, 'users/guestA'), { uid: 'guestA', contactEmail: 'not an email' }));
    await assertSucceeds(setDoc(doc(g, 'users/guestA'), { uid: 'guestA', contactEmail: null }));
  });

  it('a guest cannot grant itself a plan, role or admin flag', async () => {
    const g = guest('guestA');
    for (const bad of [{ plan: 'pro' }, { role: 'superAdmin' }, { isAdmin: true }, { entitlement: 'pro' }])
      await assertFails(setDoc(doc(g, 'users/guestA'), { uid: 'guestA', ...bad }));
    await assertFails(setDoc(doc(g, 'entitlements/guestA'), { plan: 'pro' }));
    await assertFails(setDoc(doc(g, 'access/guestA'), { eligible: true }));
  });
});

describe('care team (Phase 9): every role, allowed and denied', () => {
  const ROLES = ['superAdmin', 'admin', 'finance', 'content', 'support', 'moderator', 'nutritionist', 'coach'];
  const seed = async () =>
    env.withSecurityRulesDisabled(async (c) => {
      const db = c.firestore();
      await setDoc(doc(db, 'users/alice'), { uid: 'alice', displayName: 'Alice' });
      await setDoc(doc(db, 'users/alice/foodLogs/f1'), record('alice', 'f1'));
      await setDoc(doc(db, 'users/alice/workoutLogs/w1'), record('alice', 'w1'));
      await setDoc(doc(db, 'users/alice/glucoseLogs/g1'), record('alice', 'g1', { mgdl: 110 }));
      await setDoc(doc(db, 'users/alice/settings/careConsent'), { nutritionist: { allowed: true, at: now }, coach: { allowed: true, at: now } });
      await setDoc(doc(db, 'careAssignments/alice'), { uid: 'alice', nutritionistUid: 'nut1', coachUid: 'coach1' });
      await setDoc(doc(db, 'careNotes/n1'), { clientUid: 'alice', staffUid: 'nut1', role: 'nutritionist', text: 'note' });
      await setDoc(doc(db, 'careAccessLogs/l1'), { clientUid: 'alice', staffUid: 'nut1', role: 'nutritionist' });
    });

  it('the user saves and changes their own consent per role', async () => {
    await assertSucceeds(setDoc(doc(alice(), 'users/alice/settings/careConsent'), { nutritionist: { allowed: true, at: now }, updatedAt: now }));
    await assertSucceeds(setDoc(doc(alice(), 'users/alice/settings/careConsent'), { nutritionist: { allowed: false, at: now }, coach: { allowed: true, at: now }, updatedAt: now }));
    await assertSucceeds(getDoc(doc(alice(), 'users/alice/settings/careConsent')));
    await assertSucceeds(deleteDoc(doc(alice(), 'users/alice/settings/careConsent')));
  });
  it('consent must have the right shape', async () => {
    await assertFails(setDoc(doc(alice(), 'users/alice/settings/careConsent'), { nutritionist: { allowed: 'yes', at: now } }));
    await assertFails(setDoc(doc(alice(), 'users/alice/settings/careConsent'), { admin: { allowed: true, at: now } }));
    await assertFails(setDoc(doc(alice(), 'users/alice/settings/careConsent'), { coach: { allowed: true, at: now, scopes: ['all'] } }));
  });
  it('another user cannot read or write someone else\'s consent', async () => {
    await seed();
    await assertFails(getDoc(doc(bob(), 'users/alice/settings/careConsent')));
    await assertFails(setDoc(doc(bob(), 'users/alice/settings/careConsent'), { coach: { allowed: true, at: now } }));
  });
  it('the user reads their care team but cannot assign anyone', async () => {
    await seed();
    await assertSucceeds(getDoc(doc(alice(), 'careAssignments/alice')));
    await assertFails(setDoc(doc(alice(), 'careAssignments/alice'), { uid: 'alice', nutritionistUid: 'bob' }));
    await assertFails(getDoc(doc(bob(), 'careAssignments/alice')));
  });
  for (const role of ROLES) {
    it(`${role}: no direct access to a user's health data, consent, care records or notes (server only, logged)`, async () => {
      await seed();
      const s = staffCtx(role === 'nutritionist' ? 'nut1' : role === 'coach' ? 'coach1' : `staff-${role}`, role);
      for (const p of ['users/alice', 'users/alice/foodLogs/f1', 'users/alice/workoutLogs/w1', 'users/alice/glucoseLogs/g1', 'users/alice/settings/careConsent', 'careAssignments/alice', 'careNotes/n1', 'careAccessLogs/l1']) {
        await assertFails(getDoc(doc(s, p)));
      }
      await assertFails(getDocs(collection(s, 'users/alice/foodLogs')));
      await assertFails(getDocs(collection(s, 'careNotes')));
      await assertFails(setDoc(doc(s, 'careAssignments/alice'), { uid: 'alice', nutritionistUid: 'x' }));
      await assertFails(addDoc(collection(s, 'careNotes'), { clientUid: 'alice', text: 'x' }));
      await assertFails(addDoc(collection(s, 'careAccessLogs'), { clientUid: 'alice' }));
      await assertFails(setDoc(doc(s, 'users/alice/settings/careConsent'), { nutritionist: { allowed: true, at: now } }));
    });
  }
  it('care roles do not get the business staff reads (testimonials, admin logs)', async () => {
    for (const role of ['nutritionist', 'coach']) {
      await assertFails(getDocs(collection(staffCtx('c1', role), 'adminLogs')));
      await assertFails(getDocs(collection(staffCtx('c1', role), 'testimonials')));
    }
  });
});
