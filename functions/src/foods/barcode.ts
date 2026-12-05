import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions';
import { z } from 'zod';
import { db } from '../lib/admin';
import { callableOptions, requireAuth } from '../lib/callable';
import { featureAllowed, requireFeature } from '../lib/entitlements';
import { offFoods, type OffProduct } from './catalog';
import { consume } from '../lib/rateLimit';

export const BARCODE_DAILY_LIMIT = 200;

const Input = z.object({ code: z.string().regex(/^\d{8,14}$/) });
const FIELDS = 'code,product_name,brands,countries_tags,categories_tags,serving_size,serving_quantity,nutriments,image_front_small_url,unique_scans_n';

/** Food as the app's search returns it, built from an Open Food Facts product (null when values are missing). */
export function barcodeFood(p: OffProduct, withMicros: boolean): Record<string, unknown> | null {
  const [f] = offFoods([p]);
  if (!f) return null;
  const { micros, rank: _rank, reviewStatus: _r, license: _l, ...rest } = f;
  void _rank;
  void _r;
  void _l;
  return withMicros && Object.keys(micros).length ? { ...rest, per100g: { ...rest.per100g, ...micros } } : rest;
}

/**
 * Barcode lookup (Premium, checked here). First the FitMe food database (`foods/off-<code>`), then the public Open
 * Food Facts product API. Returns { food } or { found: false }; the app shows the food for review and the user
 * chooses the amount before anything is saved.
 */
export const lookupBarcode = onCall(callableOptions({ timeoutSeconds: 20 }), async (req) => {
  const uid = await requireAuth(req);
  const parsed = Input.safeParse(req.data);
  if (!parsed.success) throw new HttpsError('invalid-argument', 'invalid_barcode');
  const { code } = parsed.data;
  await requireFeature(uid, 'barcodeScan');
  // Daily cap per user (each lookup can call Open Food Facts and write foods/off-*): generous for real use.
  await consume(uid, 'barcode', BARCODE_DAILY_LIMIT);
  const micros = await featureAllowed(uid, 'micronutrients');

  const doc = await db().doc(`foods/off-${code}`).get();
  if (doc.exists && doc.get('status') !== 'hidden') {
    const data = doc.data() as Record<string, unknown>;
    let per100g = data.per100g as Record<string, number>;
    if (micros) {
      const m = await db().doc(`foodMicros/off-${code}`).get();
      if (m.exists) per100g = { ...per100g, ...(m.data() as Record<string, number>) };
    }
    const { searchTokens: _s, keywords: _k, rank: _rk, ...rest } = data;
    void _s;
    void _k;
    void _rk;
    return { found: true, food: { ...rest, id: doc.id, per100g } };
  }

  try {
    const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}?fields=${FIELDS}`, {
      headers: { 'User-Agent': 'FitMe/2.1 (https://fit-me1.web.app)' },
      signal: AbortSignal.timeout(10000),
    });
    if (res.status === 404) return { found: false };
    if (!res.ok) throw new Error(`off ${res.status}`);
    const body = (await res.json()) as { status?: number; product?: OffProduct };
    const food = body.status === 1 && body.product ? barcodeFood({ ...body.product, code }, micros) : null;
    return food ? { found: true, food } : { found: false };
  } catch (e) {
    logger.warn('barcode lookup failed', { error: (e as Error).message });
    throw new HttpsError('unavailable', 'lookup_unavailable');
  }
});
