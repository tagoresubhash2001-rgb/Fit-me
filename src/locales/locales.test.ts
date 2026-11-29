import { describe, expect, it } from 'vitest';
import { SUPPORTED_LANGUAGES } from '../domain/locale';

type Tree = { [k: string]: string | Tree };
const files = import.meta.glob<Tree>('./*.json', { eager: true, import: 'default' });
const flat = (d: Tree, p = ''): Record<string, string> =>
  Object.entries(d).reduce<Record<string, string>>((acc, [k, v]) => {
    if (k === '_meta') return acc;
    return typeof v === 'string' ? { ...acc, [p + k]: v } : { ...acc, ...flat(v, `${p}${k}.`) };
  }, {});
const vars = (s: string) => [...s.matchAll(/{{\s*(\w+)\s*}}/g)].map((m) => m[1]).sort();
const en = flat(files['./en.json']);

describe('translations', () => {
  it('has a file for every launch language', () => {
    for (const l of SUPPORTED_LANGUAGES) expect(files[`./${l}.json`], l).toBeDefined();
  });
  for (const l of SUPPORTED_LANGUAGES.filter((x) => x !== 'en')) {
    it(`${l}: only known keys, same placeholders, no emojis`, () => {
      const t = flat(files[`./${l}.json`]);
      for (const [k, v] of Object.entries(t)) {
        // Plural forms a language has and English does not (Arabic zero, two, few, many) match English "_other".
        const plural = /_(zero|one|two|few|many|other)$/.exec(k);
        const ref = en[k] ?? (plural ? en[`${k.slice(0, -plural[0].length)}_other`] : undefined);
        expect(ref, `${l}: unknown key ${k}`).toBeDefined();
        // "zero", "one" and "two" forms may spell the number out: they use no placeholder English lacks.
        if (plural && !en[k] && ['zero', 'one', 'two'].includes(plural[1])) expect(vars(v).every((x) => vars(ref!).includes(x)), `${l}: ${k}`).toBe(true);
        else expect(vars(v), `${l}: ${k}`).toEqual(vars(ref!));
        expect(/\p{Extended_Pictographic}/u.test(v), `${l}: emoji in ${k}`).toBe(false);
      }
    });
  }
  it('English has no emojis', () => {
    for (const [k, v] of Object.entries(en)) expect(/\p{Extended_Pictographic}/u.test(v), k).toBe(false);
  });
});
