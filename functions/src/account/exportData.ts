import { onCall } from 'firebase-functions/v2/https';
import { Timestamp } from 'firebase-admin/firestore';
import { bucket, db } from '../lib/admin';
import { callableOptions, requireAuth } from '../lib/callable';

/** Converts Firestore values into plain JSON (timestamps → ISO strings). */
export function toPlain(v: unknown): unknown {
  if (v instanceof Timestamp) return v.toDate().toISOString();
  if (Array.isArray(v)) return v.map(toPlain);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, toPlain(x)]));
  return v;
}

/** Data export (GDPR art. 20, DPDP): returns every document the user owns as JSON. */
export const exportData = onCall(callableOptions({ timeoutSeconds: 120 }), async (req) => {
  const uid = await requireAuth(req);
  const userRef = db().doc(`users/${uid}`);
  const out: Record<string, unknown> = { exportedAt: new Date().toISOString(), uid };
  const profile = await userRef.get();
  out.profile = profile.exists ? toPlain(profile.data()) : null;
  const collections = await userRef.listCollections();
  for (const c of collections) {
    const snap = await c.get();
    out[c.id] = snap.docs.map((d) => ({ id: d.id, ...(toPlain(d.data()) as object) }));
    if (c.id === 'aiThreads') {
      for (const t of snap.docs) {
        const msgs = await t.ref.collection('messages').orderBy('createdAt').get();
        out[`aiThreads/${t.id}/messages`] = msgs.docs.map((m) => toPlain(m.data()));
      }
    }
  }
  // Progress photos: a private link to each file, valid for 7 days (the files stay owner-only in Storage).
  const photos = out.progressPhotos as Array<{ path?: string; status?: string; fileUrl?: string | null }> | undefined;
  for (const p of photos ?? []) {
    if (!p.path?.startsWith(`users/${uid}/progressPhotos/`) || p.status === 'deleted') continue;
    try {
      [p.fileUrl] = await bucket().file(p.path).getSignedUrl({ action: 'read', expires: Date.now() + 7 * 24 * 3600 * 1000 });
    } catch {
      p.fileUrl = null; // signing not available: the photos can be saved one by one in the app
    }
  }
  const ent = await db().doc(`entitlements/${uid}`).get();
  out.entitlement = ent.exists ? toPlain(ent.data()) : null;
  for (const c of ['storeWaitlist', 'planInterest']) {
    const d = await db().doc(`${c}/${uid}`).get();
    out[c] = d.exists ? toPlain(d.data()) : null;
  }
  // Care team: who is assigned, and the notes they wrote about this person (DPDP / GDPR right of access).
  const care = await db().doc(`careAssignments/${uid}`).get();
  out.careTeam = care.exists ? toPlain(care.data()) : null;
  const notes = await db().collection('careNotes').where('clientUid', '==', uid).get();
  out.careNotes = notes.docs.map((d) => ({ id: d.id, ...(toPlain(d.data()) as Record<string, unknown>) }));
  return out;
});
