import { onCall } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions/v2';
import { db, adminAuth, bucket } from '../lib/admin';
import { callableOptions, requireAuth } from '../lib/callable';
import { unpublishTestimonial } from '../testimonials/testimonials';

/**
 * In-app account deletion (App Store 5.1.1(v), Google Play, GDPR, DPDP).
 * Deletes every user document, uploaded file and the auth account. Irreversible.
 * The client asks the user to confirm (and re-authenticate) before calling.
 */
/** Server documents keyed by the user's uid that are deleted with the account. */
export const DELETED_USER_DOCS = ['entitlements', 'storeWaitlist', 'planInterest', 'accountCountry', 'access', 'grants', 'userStatus', 'wearableLinks', 'careAssignments'] as const;
/** Server collections whose documents point at the user (collection, uid field); deleted with the account. */
export const DELETED_USER_QUERIES = [
  ['usage', 'uid'],
  ['aiUsage', 'uid'],
  ['diagnostics', 'uid'],
  ['contactMessages', 'uid'],
  ['careNotes', 'clientUid'],
  ['testimonials', 'uid'],
] as const;
/**
 * Kept on purpose (no health data in any of them):
 *  - payments, billingOrders, couponRedemptions: tax and payment records the law requires us to keep;
 *  - trialRegistry: a one-way hash that stops the free trial being repeated with a new account;
 *  - adminLogs, careAccessLogs: the audit record of what staff did and looked at (who, when, which record types).
 */
export const KEPT_AFTER_DELETE = ['payments', 'billingOrders', 'couponRedemptions', 'trialRegistry', 'adminLogs', 'careAccessLogs'] as const;

/** Deletes every document and file of one user, then the auth account. Shared with the guest clean-up. */
export async function deleteUserData(uid: string) {
  const firestore = db();
  await firestore.recursiveDelete(firestore.doc(`users/${uid}`));
  await firestore.recursiveDelete(firestore.doc(`billing/${uid}`));
  await Promise.all(DELETED_USER_DOCS.map((c) => firestore.doc(`${c}/${uid}`).delete()));
  for (const [c, field] of DELETED_USER_QUERIES) {
    const snap = await firestore.collection(c).where(field, '==', uid).get();
    // A published testimonial is taken off the website (text and photos) before its private copy goes.
    if (c === 'testimonials') await Promise.all(snap.docs.map((d) => unpublishTestimonial(d.id)));
    await Promise.all(snap.docs.map((d) => firestore.recursiveDelete(d.ref)));
  }
  // Own files: everything under users/{uid}/ and the private testimonial photos under testimonials/{uid}/.
  for (const prefix of [`users/${uid}/`, `testimonials/${uid}/`]) {
    try {
      await bucket().deleteFiles({ prefix });
    } catch (e) {
      logger.warn('storage cleanup failed', { prefix: prefix.split('/')[0], error: (e as Error).message });
    }
  }
  await adminAuth().deleteUser(uid);
}

export const deleteAccount = onCall(callableOptions({ timeoutSeconds: 300 }), async (req) => {
  const uid = await requireAuth(req);
  await deleteUserData(uid);
  logger.info('account deleted', { uid });
  return { deleted: true };
});
