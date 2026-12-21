import type { MealSlot } from './models';
import type { GenericUnit } from './quantity';

/**
 * Reads a spoken or typed meal in English, Telugu, Tamil or Hindi: which foods, how much of each, which meal and which
 * day. Pure word rules, no AI, so nothing leaves the phone and the same sentence always gives the same result. It only
 * proposes: every food is looked up in the food database and confirmed by the person before anything is saved.
 */
export type SpokenUnit = Extract<GenericUnit, 'g' | 'ml' | 'cup' | 'bowl' | 'katori' | 'glass' | 'tbsp' | 'tsp' | 'piece' | 'slice' | 'serving'>;

export interface SpokenFood {
  /** The words heard for the food. */
  heard: string;
  /** What to search for, best first: as heard, then without grammatical endings. */
  queries: string[];
  /** Null when no amount was said: the person has to check it. */
  quantity: number | null;
  unit: SpokenUnit | null;
}
export interface SpokenMeal {
  language: 'en' | 'te' | 'ta' | 'hi';
  foods: SpokenFood[];
  meal: Exclude<MealSlot, 'other'> | null;
  yesterday: boolean;
}

const split = (s: string) => s.split(/\s+/).filter(Boolean);

const NUMBERS: Record<string, number> = Object.fromEntries(
  (
    [
      [0.25, 'quarter పావు కాల్ கால் पाव'],
      [0.5, 'half అర సగం அரை பாதி आधा आधी ½ ara arai aadha'],
      [0.75, 'ముప్పావు முக்கால் पौन ¾'],
      [1, 'one ఒక ఒకటి ఓ ஒரு ஒன்று ஒண்ணு एक oka okati oru ondru ek'],
      [1.5, 'ఒకటిన్నర ஒன்றரை ஒன்னரை डेढ़ okatinnara'],
      [2, 'two couple రెండు இரண்டு ரெண்டு दो rendu irandu'],
      [2.5, 'రెండున్నర இரண்டரை ரெண்டரை ढाई'],
      [3, 'three మూడు மூன்று மூணு तीन moodu mudu moonu teen'],
      [4, 'four నాలుగు నాల్గు நான்கு நாலு चार nalugu naalugu naalu char'],
      [5, 'five ఐదు అయిదు ஐந்து அஞ்சு पांच पाँच aidu anju paanch'],
      [6, 'six ఆరు ஆறு छह छः aaru'],
      [7, 'seven ఏడు ஏழு सात'],
      [8, 'eight ఎనిమిది எட்டு आठ'],
      [9, 'nine తొమ్మిది ஒன்பது नौ'],
      [10, 'ten పది பத்து दस padi pathu'],
      [12, 'twelve dozen పన్నెండు பன்னிரண்டு बारह'],
      [15, 'fifteen పదిహేను பதினைந்து पंद्रह'],
      [20, 'twenty ఇరవై இருபது बीस'],
      [25, 'ఇరవైఐదు पच्चीस'],
      [30, 'thirty ముప్పై முப்பது तीस'],
      [40, 'forty నలభై நாற்பது चालीस'],
      [50, 'fifty యాభై ఏభై ஐம்பது पचास'],
      [60, 'sixty అరవై அறுபது साठ'],
      [70, 'seventy డెబ్బై எழுபது सत्तर'],
      [75, 'पचहत्तर'],
      [80, 'eighty ఎనభై எண்பது अस्सी'],
      [90, 'ninety తొంభై தொண்ணூறு नब्बे'],
      [100, 'hundred వంద వందల నూరు నూట நூறு நூற்று सौ'],
      [200, 'రెండువందల இருநூறு இருநூற்று'],
      [300, 'మూడువందల முந்நூறு முன்னூறு'],
      [500, 'ఐదువందల ஐநூறு ஐந்நூறு'],
    ] as Array<[number, string]>
  ).flatMap(([n, ws]) => split(ws).map((w) => [w, n])),
);

/** Unit words by their beginning, so any case ending matches ("గ్రాముల", "கிராமில்"). Factor converts to g or ml. */
const UNITS: Array<[RegExp, SpokenUnit, number]> = [
  [/^(kg|kgs|kilo|kilos|kilograms?|కేజీ.*|కిలో.*|கிலோ.*|किलो.*)$/, 'g', 1000],
  [/^(g|gm|gms|gr|grams?|గ్రా.*|கிராம.*|கிராம்|ग्राम.*)$/, 'g', 1],
  [/^(ml|mls|millilit(er|re)s?|మిల్లీ.*|మి\.?లీ.*|மில்லி.*|मिली.*)$/, 'ml', 1],
  [/^(l|lit(er|re)s?|లీటర.*|లీటరు|லிட்டர.*|लीटर)$/, 'ml', 1000],
  [/^(tbsps?|tablespoons?|மேசைக்கரண்டி|கரண்டி|बड़ाचम्मच)$/, 'tbsp', 1],
  [/^(tsps?|teaspoons?|spoons?|స్పూన.*|చెంచా.*|చెంచె.*|టీస్పూన.*|ஸ்பூன.*|தேக்கரண்டி|டீஸ்பூன.*|चम्मच)$/, 'tsp', 1],
  [/^(cups?|కప్పు.*|కప్|கப்.*|கோப்பை|कप)$/, 'cup', 1],
  [/^(bowls?|బౌల.*|గిన్నె.*|கிண்ண.*|बाउल)$/, 'bowl', 1],
  [/^(katoris?|కటోరి.*|कटोरी)$/, 'katori', 1],
  [/^(glass|glasses|tumblers?|గ్లాసు?.*|గ్లాస్|டம்ளர.*|டம்ளர்|கிளாஸ்|கிளாஸ.*|गिलास|ग्लास)$/, 'glass', 1],
  [/^(slices?|స్లైస.*|ஸ்லைஸ.*|स्लाइस)$/, 'slice', 1],
  [/^(pieces?|pcs?|nos?|ముక్క.*|துண்டு.*|पीस|टुकड़.*)$/, 'piece', 1],
  [/^(plates?|servings?|portions?|ప్లేట.*|பிளேட்.*|தட்டு|प्लेट)$/, 'serving', 1],
];

/** Written before a unit: "టీ స్పూన్", "table spoon". */
const JOIN: Array<[RegExp, string]> = [
  [/\btable\s+spoons?\b/g, 'tablespoon'],
  [/\btea\s+spoons?\b/g, 'teaspoon'],
  [/టీ\s+స్పూన్\S*/g, 'teaspoon'],
  [/టేబుల్\s+స్పూన్\S*/g, 'tablespoon'],
  [/టేబుల్\s*స్పూన్\S*/g, 'tablespoon'],
  [/டேபிள்\s*ஸ்பூன்\S*/g, 'tablespoon'],
  [/டீ\s+ஸ்பூன்\S*/g, 'teaspoon'],
  [/\band\s+(a\s+)?half\b/g, 'half'],
  [/\bhalf\s+(a|an)\b/g, 'half'],
  [/\bmilli\s+lit/g, 'millilit'],
  [/అరకప్పు/g, 'అర కప్పు'],
];

const MEALS: Array<[SpokenMeal['meal'] & string, RegExp]> = [
  ['breakfast', /^(breakfast|tiffin|morning|ఉదయ.*|పొద్దున.*|టిఫిన.*|అల్పాహార.*|బ్రేక్‌?ఫాస్ట.*|காலை.*|டிபன.*|नाश्त.*|सुबह)$/],
  ['lunch', /^(lunch|afternoon|noon|మధ్యాహ్న.*|లంచ.*|மதிய.*|மத்தியான.*|दोपहर|लंच)$/],
  ['dinner', /^(dinner|supper|night|tonight|రాత్రి.*|డిన్నర.*|இரவு.*|ராத்திரி.*|रात|डिनर)$/],
  ['evening_snack', /^(snacks?|evening|సాయంత్ర.*|స్నాక.*|மாலை|மாலையில்|சாயங்கால.*|शाम)$/],
];
const YESTERDAY = /^(yesterday|yesterday's|నిన్న.*|நேற்று.*|நேத்து.*|कल)$/;

/** Words that join two foods. */
const JOINERS = new Set(split('and with plus also then & + మరియు ఇంకా అలాగే తర్వాత మరి மற்றும் அப்புறம் கூடவே பிறகு और साथ तथा'));
/** Words that carry no food. */
const FILLER = new Set(
  split(
    `i i've ive we ate eat eaten eating had have having took take drank drink drunk consumed just for my me the some of in at on to a an today this was were about around approximately nearly please add log meal food little bit time last
     నేను మేము నా నాకు తిన్నాను తిన్నా తిన్న తిన్నాం తీసుకున్నాను తీసుకున్నా తాగాను తాగా తాగాం ఈరోజు ఈ రోజు ఇవాళ కొంచెం కొద్దిగా సుమారు దాదాపు భోజనం భోజనంలో లో కి కు కోసం వేసుకున్నాను
     நான் நாங்கள் எனக்கு சாப்பிட்டேன் சாப்பிட்டோம் சாப்பிட்டன் குடித்தேன் குடிச்சேன் குடித்தோம் எடுத்தேன் இன்று இன்னைக்கு இன்னிக்கு கொஞ்சம் சுமார் உணவு உணவில் உணவுக்கு உணவிற்கு சாப்பாட்டில்
     मैंने मैं हमने खाया खाई खाए खाये पिया पी ली लिया आज में के की का को थोड़ा करीब`,
  ),
);

/** Plurals that change more than their ending. */
const IRREGULAR: Record<string, string> = { గుడ్లు: 'గుడ్డు', కోడిగుడ్లు: 'కోడిగుడ్డు', పండ్లు: 'పండు', అరటిపండ్లు: 'అరటిపండు', పళ్ళు: 'పండు', అరటిపళ్ళు: 'అరటిపండు', రొట్టెలు: 'రొట్టె' };
const ENDINGS: RegExp[] = [/(లతో|లను|లు|తో|ని|ను|ల)$/, /(களுடன்|களை|கள்|யுடன்|யை|வை|உடன்)$/];

const stem = (w: string): string => {
  if (IRREGULAR[w]) return IRREGULAR[w];
  for (const re of ENDINGS) {
    const s = w.replace(re, '');
    if (s !== w && [...s].length >= 2) return s;
  }
  return w;
};

const detect = (s: string): SpokenMeal['language'] => (/[ఀ-౿]/.test(s) ? 'te' : /[஀-௿]/.test(s) ? 'ta' : /[ऀ-ॿ]/.test(s) ? 'hi' : 'en');

/** Tamil joins foods with an ending instead of a word: "இட்லியும் சாம்பாரும்". Returns the word without it. */
function tamilAnd(w: string): string | null {
  if (!/ும்$/.test(w) || [...w].length < 5) return null;
  if (/[யவ]ும்$/.test(w)) return w.replace(/[யவ]ும்$/, '');
  return w.replace(/ும்$/, '்');
}

function numberOf(w: string): number | null {
  if (/^\d+(\.\d+)?$/.test(w)) return Number(w);
  const frac = /^(\d+)\/(\d+)$/.exec(w);
  if (frac && Number(frac[2])) return Number(frac[1]) / Number(frac[2]);
  return NUMBERS[w] ?? null;
}

/** "two hundred fifty", "రెండు వందల యాభై", "one half" (one and a half): adds up a run of number words. */
function combine(cur: number, next: number): number | null {
  if (next === 100 && cur >= 1 && cur < 10) return cur * 100;
  if (cur >= 100 && next < 100 && next >= 1 && cur % 100 === 0) return cur + next;
  if (cur >= 20 && cur < 100 && cur % 10 === 0 && next >= 1 && next < 10) return cur + next;
  if (Number.isInteger(cur) && next < 1) return cur + next;
  return null;
}

const LAST_NIGHT = /\blast\s+night\b/;

export function parseSpokenMeal(text: string): SpokenMeal {
  const language = detect(text);
  let s = ` ${text.normalize('NFC').toLowerCase()} `.replace(/[’]/g, "'");
  let meal: SpokenMeal['meal'] = null;
  let yesterday = false;
  if (LAST_NIGHT.test(s)) {
    yesterday = true;
    meal = 'dinner';
    s = s.replace(LAST_NIGHT, ' ');
  }
  for (const [re, to] of JOIN) s = s.replace(re, to);
  s = s
    // "200g" and "200గ్రా" are a number and a unit; a dot inside a number stays.
    .replace(/(\d)([^\d\s./,])/g, '$1 $2')
    .replace(/(\d),(\d{3})\b/g, '$1$2')
    .replace(/[,;।!?\n]|\.(?!\d)/g, ' , ');

  const foods: SpokenFood[] = [];
  let words: string[] = [];
  let quantity: number | null = null;
  let unit: SpokenUnit | null = null;
  /** The amount came after the food ("rice 200 grams"), so the next word starts a new food. */
  let after = false;
  /** An article is an amount of one only when nothing better follows. */
  let article = false;

  const flush = () => {
    if (words.length) {
      const heard = words.join(' ');
      const last = stem(words[words.length - 1]);
      const singular = [...words.slice(0, -1), last].join(' ');
      const all = words.map(stem).join(' ');
      foods.push({ heard, queries: [...new Set([heard, singular, all])], quantity: quantity ?? (article || unit ? 1 : null), unit });
    }
    words = [];
    quantity = null;
    unit = null;
    after = false;
    article = false;
  };

  let prevNumber = false;
  for (const raw of split(s)) {
    const w = raw.replace(/^['"()-]+|['"()-]+$/g, '');
    if (!w) continue;
    if (w === ',' || JOINERS.has(w)) {
      // "rice, 200 grams" keeps its amount only when that amount follows at once; a joiner always ends the food.
      flush();
      prevNumber = false;
      continue;
    }
    if (YESTERDAY.test(w)) {
      yesterday = true;
      continue;
    }
    const m = MEALS.find(([, re]) => re.test(w));
    if (m) {
      meal ??= m[0];
      continue;
    }
    const n = numberOf(w);
    if (n !== null) {
      const sum: number | null = prevNumber && quantity !== null && !unit ? combine(quantity, n) : null;
      if (sum !== null) quantity = sum;
      else {
        if (words.length && quantity !== null) flush();
        after = words.length > 0;
        quantity = n;
        unit = null;
      }
      prevNumber = true;
      continue;
    }
    const u = UNITS.find(([re]) => re.test(w));
    if (u && !unit && (quantity !== null || article || !words.length)) {
      unit = u[1];
      quantity = Math.round((quantity ?? 1) * u[2] * 100) / 100;
      prevNumber = false;
      continue;
    }
    prevNumber = false;
    if (w === 'a' || w === 'an') {
      if (!words.length && quantity === null) article = true;
      continue;
    }
    if (FILLER.has(w)) continue;
    if (after) flush();
    const joined = language === 'ta' ? tamilAnd(w) : null;
    words.push(joined ?? w);
    if (joined) flush();
  }
  flush();
  return { language, foods, meal, yesterday };
}
