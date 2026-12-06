/**
 * Care team actions (Phase 9) on the shared adminAction callable.
 *
 * - Admins (section 'users') assign a nutritionist or coach to a user. The user is told in their inbox and decides in
 *   Settings -> Care team whether that role may see their data.
 * - Care staff (section 'clients', roles nutritionist / coach only) list their clients and open one client's data.
 *   The server shows data only with the assignment AND the user's consent, only the record types of that role
 *   (lib/careTeam.ts), and writes every view to careAccessLogs.
 * - Super admins and admins (section 'logs') read the access log.
 */
import { HttpsError } from 'firebase-functions/v2/https';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { z } from 'zod';
import { db } from '../lib/admin';
import { logAdmin, type Actor } from '../lib/staff';
import { isCareRole, type CareRole } from '../lib/adminRoles';
import { ageFrom, CARE_PROFILE_FIELDS, CARE_SCOPES, canViewClient, type CareAssignment, type CareConsent } from '../lib/careTeam';
import type { AdminSection } from '../lib/adminRoles';
import { deliverNotification } from './notify';

type Define = <T extends z.ZodTypeAny>(name: string, section: AdminSection, schema: T, run: (actor: Actor, input: z.infer<T>) => Promise<unknown>) => void;

const Uid = z.string().min(6).max(128);
const CareRoleZ = z.enum(['nutritionist', 'coach']);
const DAY = 86_400_000;
const ms = (v: unknown) => (v instanceof Timestamp ? v.toMillis() : typeof v === 'number' ? v : null);
const plainData = (d: Record<string, unknown>) => Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v instanceof Timestamp ? v.toMillis() : v]));

function careRoleOf(actor: Actor): CareRole {
  if (!isCareRole(actor.role)) throw new HttpsError('permission-denied', 'care_staff_only');
  return actor.role;
}

async function load(uid: string) {
  const [a, c] = await Promise.all([db().doc(`careAssignments/${uid}`).get(), db().doc(`users/${uid}/settings/careConsent`).get()]);
  return { assignment: (a.data() ?? null) as CareAssignment | null, consent: (c.data() ?? null) as CareConsent | null };
}

/** Throws unless this staff member is assigned to this client and the client said yes for that role. */
export async function requireClient(actor: Actor, uid: string): Promise<CareRole> {
  const role = careRoleOf(actor);
  const { assignment, consent } = await load(uid);
  if (!canViewClient(actor.uid, role, assignment, consent)) throw new HttpsError('permission-denied', 'no_consent');
  return role;
}

export function registerCareActions(action: Define) {
  // ------------------------------------------------------------------ admins: who is on the care team
  action('care.staff', 'users', z.object({}), async () => {
    const snap = await db().collection('staff').where('role', 'in', ['nutritionist', 'coach']).get();
    return { rows: snap.docs.map((d) => ({ uid: d.id, email: d.get('email') ?? null, role: d.get('role') })) };
  });

  action('care.assignment', 'users', z.object({ uid: Uid }), async (_a, { uid }) => {
    const { assignment, consent } = await load(uid);
    return {
      nutritionistUid: assignment?.nutritionistUid ?? null,
      coachUid: assignment?.coachUid ?? null,
      consent: { nutritionist: consent?.nutritionist?.allowed === true, coach: consent?.coach?.allowed === true },
    };
  });

  action('care.assign', 'users', z.object({ uid: Uid, role: CareRoleZ, staffUid: Uid.nullable(), reason: z.string().trim().min(3).max(300) }), async (actor, { uid, role, staffUid, reason }) => {
    if (staffUid) {
      const s = await db().doc(`staff/${staffUid}`).get();
      if (s.get('role') !== role) throw new HttpsError('failed-precondition', 'not_care_staff');
    }
    const user = await db().doc(`users/${uid}`).get();
    if (!user.exists) throw new HttpsError('not-found', 'not_found');
    const ref = db().doc(`careAssignments/${uid}`);
    const before = (await ref.get()).data() ?? null;
    const field = role === 'nutritionist' ? 'nutritionistUid' : 'coachUid';
    await ref.set({ uid, [field]: staffUid, updatedAt: FieldValue.serverTimestamp(), updatedBy: actor.uid }, { merge: true });
    await logAdmin(actor, staffUid ? 'care.assign' : 'care.unassign', { type: 'user', id: uid }, before, { role, staffUid }, reason);
    if (staffUid) {
      // Tell the user; nothing is shared until they say yes in Settings -> Care team.
      const n = db().collection('notifications').doc();
      await n.set({
        audience: 'user', value: uid, push: true, sendAt: null, status: 'sending', createdBy: actor.uid, createdAt: FieldValue.serverTimestamp(),
        title: { en: role === 'nutritionist' ? 'A nutritionist can help you' : 'A fitness coach can help you' },
        body: { en: 'Nothing is shared until you say yes. Open Settings, then Care team, to choose.' },
      });
      await deliverNotification(n.id).catch(() => undefined);
    }
    return { ok: true };
  });

  // ------------------------------------------------------------------ care staff: their clients
  action('care.clients', 'clients', z.object({}), async (actor) => {
    const role = careRoleOf(actor);
    const field = role === 'nutritionist' ? 'nutritionistUid' : 'coachUid';
    const snap = await db().collection('careAssignments').where(field, '==', actor.uid).limit(500).get();
    const rows = await Promise.all(
      snap.docs.map(async (d) => {
        const consent = (await db().doc(`users/${d.id}/settings/careConsent`).get()).data() as CareConsent | undefined;
        const allowed = consent?.[role]?.allowed === true;
        // Without consent the staff member sees only that a client is waiting, not who it is.
        const name = allowed ? (((await db().doc(`users/${d.id}`).get()).get('name') as string | undefined) ?? null) : null;
        return { uid: d.id, consent: allowed, name };
      }),
    );
    return { role, rows };
  });

  action('care.client', 'clients', z.object({ uid: Uid, days: z.number().int().min(1).max(90).default(30) }), async (actor, { uid, days }) => {
    const role = await requireClient(actor, uid);
    const since = new Date(Date.now() - days * DAY).toISOString().slice(0, 10);
    const scopes = CARE_SCOPES[role];
    const profileSnap = await db().doc(`users/${uid}`).get();
    const p = profileSnap.data() ?? {};
    const profile: Record<string, unknown> = { age: ageFrom(p.birthDate) ?? (typeof p.birthYear === 'number' ? new Date().getUTCFullYear() - p.birthYear : null) };
    for (const f of CARE_PROFILE_FIELDS) if (p[f] !== undefined) profile[f] = p[f];
    const data: Record<string, unknown[]> = {};
    await Promise.all(
      scopes.map(async (c) => {
        const isDated = !['mealPlans', 'fitnessPlans', 'yogaRoutines'].includes(c);
        const q = isDated ? db().collection(`users/${uid}/${c}`).where('date', '>=', since).orderBy('date', 'desc').limit(300) : db().collection(`users/${uid}/${c}`).limit(20);
        const snap = await q.get();
        data[c] = snap.docs.filter((d) => d.get('status') !== 'deleted').map((d) => ({ id: d.id, ...plainData(d.data()) }));
      }),
    );
    await db().collection('careAccessLogs').add({ staffUid: actor.uid, role, clientUid: uid, scopes, days, at: FieldValue.serverTimestamp() });
    return { role, profile, data, days };
  });

  action('care.notes', 'clients', z.object({ uid: Uid }), async (actor, { uid }) => {
    const role = await requireClient(actor, uid);
    const snap = await db().collection('careNotes').where('clientUid', '==', uid).where('role', '==', role).orderBy('createdAt', 'desc').limit(100).get();
    return { rows: snap.docs.map((d) => ({ id: d.id, kind: d.get('kind'), text: d.get('text'), dueDate: d.get('dueDate') ?? null, done: !!d.get('done'), staffUid: d.get('staffUid'), createdAt: ms(d.get('createdAt')) })) };
  });

  action(
    'care.addNote',
    'clients',
    z.object({ uid: Uid, kind: z.enum(['consultation', 'followUp', 'coaching', 'session']), text: z.string().trim().min(1).max(2000), dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish() }),
    async (actor, { uid, kind, text, dueDate }) => {
      const role = await requireClient(actor, uid);
      const ref = await db().collection('careNotes').add({ clientUid: uid, staffUid: actor.uid, role, kind, text, dueDate: dueDate ?? null, done: false, createdAt: FieldValue.serverTimestamp() });
      return { id: ref.id };
    },
  );

  action('care.noteDone', 'clients', z.object({ uid: Uid, id: z.string().min(1).max(64), done: z.boolean() }), async (actor, { uid, id, done }) => {
    const role = await requireClient(actor, uid);
    const ref = db().doc(`careNotes/${id}`);
    const s = await ref.get();
    if (!s.exists || s.get('clientUid') !== uid || s.get('role') !== role) throw new HttpsError('not-found', 'not_found');
    await ref.update({ done, doneAt: done ? FieldValue.serverTimestamp() : null });
    return { ok: true };
  });

  // ------------------------------------------------------------------ audit: who looked at whose data
  action('care.accessLog', 'logs', z.object({ clientUid: Uid.nullish(), staffUid: Uid.nullish(), limit: z.number().int().min(1).max(500).default(100) }), async (_a, f) => {
    let q: FirebaseFirestore.Query = db().collection('careAccessLogs');
    if (f.clientUid) q = q.where('clientUid', '==', f.clientUid);
    if (f.staffUid) q = q.where('staffUid', '==', f.staffUid);
    const snap = await q.orderBy('at', 'desc').limit(f.limit).get();
    return { rows: snap.docs.map((d) => ({ id: d.id, staffUid: d.get('staffUid'), role: d.get('role'), clientUid: d.get('clientUid'), scopes: d.get('scopes'), at: ms(d.get('at')) })) };
  });
}
