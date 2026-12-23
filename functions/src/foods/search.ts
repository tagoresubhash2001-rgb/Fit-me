/**
 * Food search engine (server side). Case- and accent-insensitive, alias-aware, tolerant of transliteration
 * variants (idly/idli, dosai/dosa, vadai/wada), plurals, synonyms (penne -> pasta) and typos (Damerau-
 * Levenshtein), with partial-word matching anywhere in the name. Results are ranked and paged; nothing
 * is cut off silently. Pure and synchronous so it is unit-tested without Firebase.
 */

export interface SearchFood {
  id: string;
  name: string;
  names?: Record<string, string>;
  aliases?: string[];
  /** Weaker search words (e.g. regional names from IFCT): matched, but without phrase bonuses. */
  keywords?: string[];
  brand?: string;
  category?: string;
  cuisine?: string;
  countries?: string[];
  source: string;
  dataset?: string;
  rank?: number;
  per100g: { calories: number; proteinG: number; carbsG: number; fatG: number; fiberG: number };
  servings: Array<{ label: string; labels?: Record<string, string>; grams: number }>;
  reviewStatus?: string;
  confidence?: string;
  state?: string;
}

export interface SearchOptions {
  country?: string;
  language?: string;
  offset?: number;
  limit?: number;
}

export interface SearchResult {
  items: SearchFood[];
  total: number;
  /** True only when no food matched every word, so all results miss one word of the query. */
  partial: boolean;
}

const STOP = new Set(['with', 'and', 'of', 'the', 'in', 'a', 'an', 'or', 'on', 'without', 'de', 'la', 'le', 'e', 'y', 'con', 'com', 'mit', 'und']);

export function normalize(s: string): string {
  return s
    .normalize('NFKD')
    .replace(/\p{M}+/gu, (m) => (/[ऀ-෿؀-ۿ]/.test(m) ? m : ''))
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function words(s: string): string[] {
  return normalize(s)
    .split(' ')
    .filter((w) => w && !STOP.has(w));
}

/**
 * Phonetic folding for Latin-script words, applied to both the index and the query, so spelling variants of
 * transliterated dishes meet: idly -> idli, dosai/dose -> dosa, vadai/wada -> vada, iddli -> idli, zeera -> jeera.
 */
export function fold(w: string): string {
  if (!/^[a-z0-9]+$/.test(w)) return w;
  let s = w;
  if (s.length >= 4 && s.endsWith('s') && !s.endsWith('ss') && !s.endsWith('aas')) s = s.slice(0, -1);
  s = s
    .replace(/ee/g, 'i')
    .replace(/oo/g, 'u')
    .replace(/aa/g, 'a')
    .replace(/ph/g, 'f')
    .replace(/([bdgkst])h/g, '$1')
    .replace(/ck/g, 'k')
    .replace(/q/g, 'k')
    .replace(/w/g, 'v')
    .replace(/z/g, 'j')
    .replace(/(.)\1+/g, '$1');
  if (s.length >= 4) s = s.replace(/ai$/, 'a').replace(/y$/, 'i').replace(/e$/, 'a');
  return s;
}

/**
 * Indian scripts share one layout (each Unicode block is 0x80 wide, with the same letter at the same offset), so one
 * table romanises Devanagari, Telugu, Tamil, Kannada and Malayalam. "బీరకాయ" becomes "beerakaaya" and then folds to
 * the same token as a typed "beerakaya", and native-script typing gets the same typo tolerance as Latin typing.
 */
const CONSONANTS: Record<number, string> = {
  0x15: 'k', 0x16: 'kh', 0x17: 'g', 0x18: 'gh', 0x19: 'n', 0x1a: 'ch', 0x1b: 'ch', 0x1c: 'j', 0x1d: 'jh', 0x1e: 'n',
  0x1f: 't', 0x20: 'th', 0x21: 'd', 0x22: 'dh', 0x23: 'n', 0x24: 't', 0x25: 'th', 0x26: 'd', 0x27: 'dh', 0x28: 'n', 0x29: 'n',
  0x2a: 'p', 0x2b: 'ph', 0x2c: 'b', 0x2d: 'bh', 0x2e: 'm', 0x2f: 'y', 0x30: 'r', 0x31: 'r', 0x32: 'l', 0x33: 'l', 0x34: 'zh',
  0x35: 'v', 0x36: 'sh', 0x37: 'sh', 0x38: 's', 0x39: 'h',
};
const VOWELS: Record<number, string> = {
  0x05: 'a', 0x06: 'aa', 0x07: 'i', 0x08: 'i', 0x09: 'u', 0x0a: 'u', 0x0b: 'ru', 0x0d: 'e', 0x0e: 'e', 0x0f: 'e', 0x10: 'ai', 0x11: 'o', 0x12: 'o', 0x13: 'o', 0x14: 'au',
};
const VOWEL_SIGNS: Record<number, string> = {
  0x3e: 'aa', 0x3f: 'i', 0x40: 'i', 0x41: 'u', 0x42: 'u', 0x43: 'ru', 0x45: 'e', 0x46: 'e', 0x47: 'e', 0x48: 'ai', 0x49: 'o', 0x4a: 'o', 0x4b: 'o', 0x4c: 'au',
};
const TAMIL_VOICED: Record<number, string> = { 0x15: 'g', 0x1f: 'd', 0x24: 'd', 0x2a: 'b' };
/** U+0D7A to U+0D7F: ൺ ൻ ർ ൽ ൾ ൿ. */
const CHILLU = ['n', 'n', 'r', 'l', 'l', 'k'];
const INDIC = /[\u0900-\u097f\u0b80-\u0d7f]/;

/** Romanises one word written in an Indian script; other words come back unchanged. */
export function romanize(word: string): string {
  if (!INDIC.test(word)) return word;
  const chars = [...word.normalize('NFC')];
  let out = '';
  chars.forEach((ch, i) => {
    const cp = ch.codePointAt(0)!;
    if (cp < 0x900 || cp > 0xd7f) {
      out += ch === '\u200c' || ch === '\u200d' ? '' : ch;
      return;
    }
    // Malayalam chillu letters: a consonant with no vowel, written as one sign (സാമ്പാർ ends in ർ = r).
    if (cp >= 0xd7a && cp <= 0xd7f) {
      out += CHILLU[cp - 0xd7a];
      return;
    }
    const at = cp & 0x7f;
    const next = i + 1 < chars.length ? chars[i + 1].codePointAt(0)! & 0x7f : -1;
    if (at === 0x02 || at === 0x01) out += [0x2a, 0x2b, 0x2c, 0x2d, 0x2e].includes(next) ? 'm' : 'n';
    else if (CONSONANTS[at]) {
      // Tamil writes one letter for k/g, t/d and p/b; after a nasal it is the voiced sound (வெண்டை = vendai).
      // Malayalam says the same letters voiced after a nasal (സാമ്പാർ = sambar, ചെമ്പ = chemba).
      const afterNasal = ((cp >= 0xb80 && cp < 0xc00) || (cp >= 0xd00 && cp < 0xd80)) && i > 1 && (chars[i - 1].codePointAt(0)! & 0x7f) === 0x4d && [0x19, 0x1e, 0x23, 0x28, 0x29, 0x2e].includes(chars[i - 2].codePointAt(0)! & 0x7f);
      out += (afterNasal && TAMIL_VOICED[at]) || CONSONANTS[at];
      // The built-in "a" is silent before a vowel sign, a virama or a nukta, and at the end of a Hindi word.
      const hindiEnd = cp < 0x980 && i === chars.length - 1;
      if (!VOWEL_SIGNS[next] && next !== 0x4d && next !== 0x3c && !hindiEnd) out += 'a';
    } else if (VOWELS[at]) out += VOWELS[at];
    else if (VOWEL_SIGNS[at]) out += VOWEL_SIGNS[at];
  });
  return out;
}

/** The forms of one word that are indexed and searched: as written, and romanised when it is in an Indian script. */
const forms = (w: string): string[] => (INDIC.test(w) ? [w, fold(romanize(w))] : [fold(w)]);

/** Groups of words that mean the same food (folded forms are compared). */
const SYNONYMS: string[][] = [
  ['pasta', 'penne', 'spaghetti', 'fusilli', 'macaroni', 'linguine', 'fettuccine', 'rigatoni', 'farfalle'],
  ['idli', 'idly', 'idlee'],
  ['dosa', 'dosai', 'dose', 'dosha'],
  ['roti', 'chapati', 'chapathi', 'phulka', 'fulka'],
  ['curd', 'yogurt', 'yoghurt', 'dahi', 'thayir', 'perugu', 'mosaru'],
  ['brinjal', 'eggplant', 'aubergine', 'baingan', 'vankaya', 'kathirikai'],
  ['okra', 'bhindi', 'ladyfinger', 'bendakaya', 'vendakkai'],
  ['chickpea', 'chana', 'chole', 'garbanzo', 'kabuli'],
  ['prawn', 'shrimp', 'jhinga', 'royyalu', 'eral'],
  ['coriander', 'cilantro', 'kothimbir', 'dhania', 'kothamalli'],
  ['capsicum', 'bellpepper', 'pepper'],
  ['potato', 'aloo', 'alu', 'batata', 'urulai'],
  ['cauliflower', 'gobi', 'gobhi'],
  ['paneer', 'cottage'],
  ['peas', 'matar', 'mutter'],
  ['spinach', 'palak', 'palakura', 'keerai'],
  ['buttermilk', 'chaas', 'majjiga', 'mor', 'chhach'],
  ['fries', 'chips'],
  ['zucchini', 'courgette'],
  ['cookie', 'biscuit'],
  ['mince', 'keema', 'kheema', 'ground'],
  ['mutton', 'goat', 'lamb'],
  ['tea', 'chai', 'chaya'],
  ['coffee', 'kaapi', 'kapi'],
  ['egg', 'anda', 'muttai', 'guddu'],
  ['chicken', 'murgh', 'kodi', 'kozhi'],
  ['fish', 'machli', 'meen', 'chepa'],
  ['rice', 'chawal', 'annam', 'sadam', 'arroz', 'nasi'],
  ['lentil', 'dal', 'daal', 'dhal', 'pappu', 'paruppu'],
  ['oats', 'oatmeal', 'porridge'],
  ['semolina', 'rava', 'sooji', 'suji'],
  ['vermicelli', 'semiya', 'sevai', 'seviyan'],
  ['tomato', 'tamata', 'thakkali', 'tamatar'],
  ['drumstick', 'munakkaya', 'munagakaya', 'mulakkada', 'murungakkai', 'nuggekai', 'sahjan'],
  ['sorakaya', 'anapakaya', 'lauki', 'suraikkai', 'sorekai', 'dudhi'],
  ['beerakaya', 'turai', 'peerkangai', 'heerekai'],
  ['kakarakaya', 'karela', 'pavakkai', 'hagalakai'],
  ['dondakaya', 'tindora', 'kovakkai', 'tondekai', 'kundru'],
  ['pumpkin', 'gummadikaya', 'kaddu', 'parangikai', 'mathanga'],
  ['onion', 'ullipaya', 'vengayam', 'pyaz', 'eerulli'],
  ['coconut', 'kobbari', 'thengai', 'nariyal'],
  ['ginger', 'allam', 'inji', 'adrak'],
  ['curry', 'kura', 'sabzi', 'kari'],
  ['fry', 'vepudu', 'varuval'],
  ['poriyal', 'palya', 'thoran'],
  ['pachadi', 'chutney', 'thogayal', 'thuvaiyal'],
  ['rasam', 'charu', 'saaru'],
];

/**
 * Words that say how a food is prepared or what kind of dish it is, not which food it is. A result may miss one of
 * these, but never the food word itself: "sorakaya curry" must not answer with "Prawn curry".
 */
const KIND_WORDS = new Set(
  [
    'curry', 'kura', 'koora', 'sabzi', 'kari', 'fry', 'fried', 'vepudu', 'varuval', 'roast', 'poriyal', 'palya', 'thoran', 'kootu', 'kuzhambu', 'pulusu', 'gravy', 'masala', 'pachadi', 'chutney', 'thokku', 'pickle',
    'rasam', 'charu', 'saaru', 'sambar', 'dal', 'pappu', 'paruppu', 'soup', 'salad', 'juice', 'cooked', 'boiled', 'raw', 'plain', 'fresh', 'home', 'homemade', 'andhra', 'south', 'north', 'indian', 'style', 'special', 'roti', 'rotte', 'bath', 'sadam', 'annam',
  ].map((w) => fold(w)),
);
const SYN = new Map<string, Set<string>>();
for (const group of SYNONYMS) {
  const folded = new Set(group.map(fold));
  for (const w of folded) SYN.set(w, new Set([...(SYN.get(w) ?? []), ...folded]));
}

/** Damerau-Levenshtein distance with an early exit above `max`. */
export function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const n = a.length;
  const m = b.length;
  let prev2: number[] = [];
  let prev = Array.from({ length: m + 1 }, (_, j) => j);
  for (let i = 1; i <= n; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= m; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur.push(v);
      rowMin = Math.min(rowMin, v);
    }
    if (rowMin > max) return max + 1;
    prev2 = prev;
    prev = cur;
  }
  return prev[m];
}

type Field = 0 | 1 | 2 | 3 | 4; // name, alias, local name, brand, keyword
const FIELD_WEIGHT = [1, 0.92, 0.9, 0.6, 0.6];

interface Entry {
  food: SearchFood;
  nameKey: string;
  /** Folded phrases with the spaces removed, so "kandipappu", "kandi pappu" and "Kandi Pappu" are one name. */
  phraseKeys: string[];
  /** The same phrases with single spaces, for "starts with". */
  phrases: string[];
  firstToken: string;
  nameLength: number;
}

/** Cuisines that get a small nudge for a speaker of the language, never enough to beat a better match. */
const HOME_CUISINE: Record<string, string[]> = {
  te: ['Andhra and Telangana'],
  ta: ['Tamil Nadu'],
  hi: ['North Indian', 'Punjabi'],
};

const phraseOf = (s: string) => words(s).map(fold).join(' ');
const keyOf = (phrase: string) => phrase.replace(/ /g, '');

export class FoodIndex {
  private entries: Entry[] = [];
  /** folded token -> entry index -> best field. */
  private postings = new Map<string, Map<number, Field>>();
  /** joined name or alias ("kandipappu") -> entries carrying it. */
  private exact = new Map<string, number[]>();
  private vocab: string[] = [];

  constructor(foods: SearchFood[]) {
    for (const f of foods) this.add(f);
    this.vocab = [...this.postings.keys()];
  }

  get size(): number {
    return this.entries.length;
  }

  private add(food: SearchFood) {
    const i = this.entries.length;
    const natives = Object.values(food.names ?? {});
    const phrases = [food.name, ...(food.aliases ?? []), ...natives, ...natives.map((n) => normalize(n).split(' ').map(romanize).join(' '))].map(phraseOf).filter(Boolean);
    const phraseKeys = [...new Set(phrases.map(keyOf))];
    const nameWords = words(food.name);
    this.entries.push({ food, nameKey: keyOf(phraseOf(food.name)), phraseKeys, phrases, firstToken: fold(nameWords[0] ?? ''), nameLength: nameWords.length });
    for (const k of phraseKeys) this.exact.set(k, [...(this.exact.get(k) ?? []), i]);
    const put = (text: string, field: Field) => {
      for (const w of words(text))
        for (const t of forms(w)) {
          const m = this.postings.get(t) ?? new Map<number, Field>();
          const prev = m.get(i);
          if (prev === undefined || field < prev) m.set(i, field);
          this.postings.set(t, m);
        }
    };
    put(food.name, 0);
    for (const a of food.aliases ?? []) put(a, 1);
    for (const n of natives) put(n, 2);
    if (food.brand) put(food.brand, 3);
    for (const k of food.keywords ?? []) put(k, 4);
  }

  /** Vocabulary tokens matching one query word, with a match strength in (0, 1]. */
  private expand(q: string): Map<string, number> {
    const out = new Map<string, number>();
    const set = (t: string, s: number) => out.set(t, Math.max(out.get(t) ?? 0, s));
    let known = false;
    for (const fq of forms(q)) {
      if (this.postings.has(fq)) {
        set(fq, 1);
        known = true;
      }
      for (const syn of SYN.get(fq) ?? [])
        if (syn !== fq && this.postings.has(syn)) {
          set(syn, 0.85);
          known = true;
        }
    }
    for (const fq of forms(q)) {
      const latin = /^[a-z0-9]+$/.test(fq);
      // A word the catalogue knows is not a typo: do not mix in look-alikes (beerakaya must not find "Berikaya", pear).
      const maxEdit = known || !latin || fq.length < 4 ? 0 : fq.length < 7 ? 1 : 2;
      for (const t of this.vocab) {
        if (t === fq) continue;
        if (t.startsWith(fq) && fq.length >= 2) set(t, 0.78 - Math.min(0.2, (t.length - fq.length) * 0.02));
        else if (!known && fq.length >= 4 && t.includes(fq)) set(t, 0.55);
        else if (maxEdit && Math.abs(t.length - fq.length) <= maxEdit && t[0] === fq[0]) {
          const d = editDistance(fq, t, maxEdit);
          if (d <= maxEdit) set(t, d === 1 ? 0.62 : 0.45);
        }
      }
    }
    return out;
  }

  /** Splits a word typed without its space ("dosakayapappu") when both halves are words the catalogue knows. */
  private split(w: string): string[] {
    const f = fold(romanize(w));
    if (f.length < 7 || this.postings.has(f) || SYN.has(f) || this.exact.has(f)) return [w];
    for (let i = f.length - 3; i >= 4; i--) {
      const a = f.slice(0, i);
      const b = f.slice(i);
      if (KIND_WORDS.has(b) && (this.postings.has(a) || SYN.has(a))) return [a, b];
    }
    return [w];
  }

  search(query: string, opts: SearchOptions = {}): SearchResult {
    const qWords = [...new Set(words(query).flatMap((w) => this.split(w)))].slice(0, 8);
    if (!qWords.length) return { items: [], total: 0, partial: false };
    const qPhrase = phraseOf(query);
    const qKeys = new Set([keyOf(qPhrase), keyOf(phraseOf(normalize(query).split(' ').map(romanize).join(' ')))]);
    const need = qWords.length;
    // entry -> per query word best weighted strength
    const scores = new Map<number, number[]>();
    qWords.forEach((w, qi) => {
      for (const [token, strength] of this.expand(w)) {
        for (const [entry, field] of this.postings.get(token)!) {
          const s = strength * FIELD_WEIGHT[field];
          const arr = scores.get(entry) ?? new Array<number>(need).fill(0);
          if (s > arr[qi]) arr[qi] = s;
          scores.set(entry, arr);
        }
      }
    });
    // A full name typed with or without its spaces matches every word of the query.
    for (const k of qKeys) for (const i of this.exact.get(k) ?? []) scores.set(i, new Array<number>(need).fill(1));

    const isKind = qWords.map((w) => forms(w).some((f) => KIND_WORDS.has(f)));
    const hasFoodWord = isKind.some((k) => !k);
    const rankOf = (allowMissing: 0 | 1) => {
      const out: Array<{ i: number; score: number }> = [];
      for (const [i, arr] of scores) {
        const missing = arr.flatMap((x, qi) => (x > 0 ? [] : [qi]));
        if (missing.length !== allowMissing) continue;
        // The missing word may only be a kind-of-dish word when the query also names the food.
        if (missing.length && hasFoodWord && isKind.some((k) => k) && !isKind[missing[0]]) continue;
        const e = this.entries[i];
        const quality = arr.reduce((a, b) => a + b, 0) / need;
        // Country and dataset boosts count in proportion to how well the words matched, so a weak fuzzy match
        // of a local dish never outranks an exact match from elsewhere.
        const weight = quality * quality;
        let score = quality;
        if (e.phraseKeys.some((k) => qKeys.has(k))) score += qKeys.has(e.nameKey) ? 1.5 : 1.3;
        else if (e.phrases[0].startsWith(qPhrase)) score += 0.25;
        else if (e.phrases.some((p) => p.startsWith(`${qPhrase} `))) score += 0.2;
        if (e.firstToken === fold(qWords[0])) score += 0.15;
        if (opts.country && e.food.countries?.length) score += e.food.countries.includes(opts.country) ? 0.5 * weight : -0.15;
        if (opts.language && e.food.names?.[opts.language] && normalize(e.food.names[opts.language]).includes(normalize(query))) score += 0.2;
        if (opts.language && e.food.cuisine && HOME_CUISINE[opts.language]?.includes(e.food.cuisine)) score += 0.08 * weight;
        score += ((e.food.rank ?? 50) / 250) * weight;
        score -= Math.min(0.35, e.nameLength / 28);
        out.push({ i, score });
      }
      return out.sort((a, b) => b.score - a.score || this.entries[a.i].food.name.length - this.entries[b.i].food.name.length);
    };
    const full = rankOf(0);
    // Few exact answers: also offer foods that miss one word, always after the ones that match everything.
    const ranked = full.length < 3 && need >= 2 ? [...full, ...rankOf(1)] : full;
    // Collapse foods with the same name from different datasets: the best-ranked one stays.
    const seen = new Set<string>();
    const unique: SearchFood[] = [];
    for (const { i } of ranked) {
      const e = this.entries[i];
      const key = `${e.nameKey}|${e.food.brand ?? ''}`;
      if (seen.has(key)) continue;
      seen.add(key);
      unique.push(e.food);
    }
    const offset = Math.max(0, opts.offset ?? 0);
    const limit = Math.min(100, Math.max(1, opts.limit ?? 30));
    return { items: unique.slice(offset, offset + limit), total: unique.length, partial: !full.length && unique.length > 0 };
  }
}
