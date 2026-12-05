import { describe, it, expect } from 'vitest';
import { exerciseLibrary, searchTerms } from '../src/exercises/library';
import { EXERCISE_META } from '../src/exercises/extra';

describe('exercise library (Phase 3)', () => {
  const lib = exerciseLibrary();
  it('has unique ids and the new Indian and sports entries', () => {
    const ids = lib.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(lib.length).toBeGreaterThanOrEqual(110);
    expect(lib.filter((e) => e.doc.category === 'indian').length).toBeGreaterThanOrEqual(4);
    expect(lib.filter((e) => e.doc.category === 'sports').length).toBeGreaterThanOrEqual(8);
  });
  it('every exercise has a MET value in the Compendium range and says where it comes from', () => {
    for (const e of lib) {
      expect(e.doc.met, e.id).toBeGreaterThanOrEqual(1.3);
      expect(e.doc.met, e.id).toBeLessThanOrEqual(16);
      expect(['compendium', 'similar']).toContain(e.doc.metSource);
      expect(e.doc.source).toBe('seed');
      expect(e.doc.reviewStatus).toBe('pending_review');
    }
  });
  it('every MET entry belongs to a real exercise (no typos)', () => {
    const ids = new Set(lib.map((e) => e.id));
    for (const id of Object.keys(EXERCISE_META)) expect(ids.has(id), id).toBe(true);
  });
  it('search terms include other names, without accents and duplicates', () => {
    const sun = lib.find((e) => e.id === 'surya-namaskar')!;
    expect(sun.doc.searchTerms).toEqual(expect.arrayContaining(['surya', 'namaskar', 'sun', 'salutation']));
    expect(lib.find((e) => e.id === 'baithak')!.doc.searchTerms).toContain('hindu');
    expect(searchTerms('Café crème', ['café'])).toEqual(['cafe', 'creme']);
  });
});
