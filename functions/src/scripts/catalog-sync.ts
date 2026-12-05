/**
 * Exercise catalogue sync (Phase 3). Run by .github/workflows/deploy.yml after Firestore rules:
 *   node lib/scripts/catalog-sync.js --project fit-me1 [--dry-run]
 * Production-safe (owner master rule 11): it only ADDS.
 * - An exercise that does not exist yet is created from the library.
 * - An existing exercise gets only the new fields it does not have yet (met, metSource, aliases, searchTerms,
 *   source). Its name, instructions, review status and anything staff changed are never touched, and nothing is
 *   ever deleted. Documents edited by staff (source: 'admin') are skipped entirely.
 * Prints counts only. Never fails the deploy.
 */
import { appendFileSync } from 'node:fs';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { exerciseLibrary } from '../exercises/library';

const arg = (n: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const project = arg('project') ?? process.env.GCLOUD_PROJECT ?? 'fit-me1';
const dry = process.argv.includes('--dry-run');
const NEW_FIELDS = ['met', 'metSource', 'aliases', 'searchTerms', 'source'] as const;

async function main() {
  const lines: string[] = [`## Exercise catalogue sync: ${project}${dry ? ' (dry run)' : ''}`];
  try {
    if (!getApps().length) initializeApp({ projectId: project });
    const db = getFirestore();
    const existing = new Map((await db.collection('exercises').get()).docs.map((d) => [d.id, d.data()]));
    let created = 0;
    let extended = 0;
    let skippedAdmin = 0;
    let unchanged = 0;
    const batch = db.batch();
    for (const { id, doc } of exerciseLibrary()) {
      const cur = existing.get(id);
      if (!cur) {
        created++;
        batch.create(db.doc(`exercises/${id}`), doc);
        continue;
      }
      if (cur.source === 'admin') {
        skippedAdmin++;
        continue;
      }
      const add: Record<string, string | number | string[]> = {};
      for (const k of NEW_FIELDS) if (cur[k] === undefined) add[k] = doc[k];
      if (Object.keys(add).length) {
        extended++;
        batch.update(db.doc(`exercises/${id}`), add);
      } else unchanged++;
    }
    if (!dry && created + extended > 0) await batch.commit();
    lines.push(`- Before: ${existing.size} exercises. Library: ${exerciseLibrary().length}.`);
    lines.push(
      `- Created: ${created}. New fields added: ${extended}. Staff-edited (skipped): ${skippedAdmin}. Unchanged: ${unchanged}. Deleted: 0.`,
    );
  } catch (e) {
    lines.push(`- BLOCKED: ${(e as Error).message.slice(0, 200)}`);
  }
  console.log(lines.join('\n'));
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${lines.join('\n')}\n`);
}

void main();
