import { describe, expect, it } from 'vitest';
import { parseSpokenMeal } from '../voiceFood';
import { isExactName, spokenAmount, unsettled, type ReviewRow } from '../foodReview';
import { GENERIC_UNITS, unitOptionsFor, type GenericUnit } from '../quantity';

const short = (s: string) => parseSpokenMeal(s).foods.map((f) => [f.queries.at(-1), f.quantity, f.unit]);

describe('parseSpokenMeal', () => {
  it.each([
    ['I ate 200 grams of rice and 150 grams of tomato pappu.', 'en', [['rice', 200, 'g'], ['tomato pappu', 150, 'g']]],
    ['நான் இரண்டு இட்லி சாப்பிட்டேன்.', 'ta', [['இட்லி', 2, null]]],
    ['నేను రెండు ఇడ్లీలు తిన్నాను', 'te', [['ఇడ్లీ', 2, null]]],
    ['200 గ్రాముల అన్నం మరియు 150 గ్రాముల టమాటా పప్పు తిన్నాను', 'te', [['అన్నం', 200, 'g'], ['టమాటా పప్పు', 150, 'g']]],
    ['2 గుడ్లు ఒక గ్లాసు పాలు', 'te', [['గుడ్డు', 2, null], ['పా', 1, 'glass']]],
    ['दो रोटी और दाल', 'hi', [['रोटी', 2, null], ['दाल', null, null]]],
  ])('%s', (said, language, foods) => {
    expect(parseSpokenMeal(said).language).toBe(language);
    expect(short(said)).toEqual(foods);
  });
  it('reads amounts in words, halves, fractions and decimals', () => {
    expect(short('one and a half cups of curd rice')).toEqual([['curd rice', 1.5, 'cup']]);
    expect(short('half a cup of milk')).toEqual([['milk', 0.5, 'cup']]);
    expect(short('1/2 cup oats')).toEqual([['oats', 0.5, 'cup']]);
    expect(short('1.5 dosa')).toEqual([['dosa', 1.5, null]]);
    expect(short('అన్నం రెండు వందల యాభై గ్రాములు')).toEqual([['అన్నం', 250, 'g']]);
    expect(short('ஒன்றரை கப் சாதம்')).toEqual([['சாதம்', 1.5, 'cup']]);
    expect(short('half kg chicken curry')).toEqual([['chicken curry', 500, 'g']]);
    expect(short('అరకప్పు పెరుగు')).toEqual([['పెరుగు', 0.5, 'cup']]);
  });
  it('separates foods without a joining word, amount before or after', () => {
    expect(short('two idli one vada with sambar')).toEqual([['idli', 2, null], ['vada', 1, null], ['sambar', null, null]]);
    expect(short('rice 200g dal 100g')).toEqual([['rice', 200, 'g'], ['dal', 100, 'g']]);
    expect(short('இட்லியும் சாம்பாரும்')).toEqual([['இட்லி', null, null], ['சாம்பார்', null, null]]);
  });
  it('finds the meal and yesterday', () => {
    expect(parseSpokenMeal('ఉదయం రెండు ఇడ్లీలు')).toMatchObject({ meal: 'breakfast', yesterday: false });
    expect(parseSpokenMeal('நேற்று இரவு இட்லி')).toMatchObject({ meal: 'dinner', yesterday: true });
    expect(parseSpokenMeal('last night I had 3 chapati')).toMatchObject({ meal: 'dinner', yesterday: true });
    expect(parseSpokenMeal('a banana')).toMatchObject({ meal: null, yesterday: false });
  });
  it('never makes up an amount, and finds nothing in empty words', () => {
    expect(parseSpokenMeal('I ate chicken biryani').foods[0].quantity).toBeNull();
    expect(parseSpokenMeal('  ').foods).toEqual([]);
    expect(parseSpokenMeal('I ate').foods).toEqual([]);
  });
});

describe('food review', () => {
  const labels = Object.fromEntries(GENERIC_UNITS.map((u) => [u, u])) as Record<GenericUnit, string>;
  const idli = unitOptionsFor({ name: 'Idli', servings: [{ label: '1 piece', grams: 40 }] }, labels);
  const rice = unitOptionsFor({ name: 'Rice, cooked', servings: [{ label: '1 katori', grams: 125 }, { label: '1 cup', grams: 158 }] }, labels);
  it('counts pieces by the food\'s own piece and cups by its own cup', () => {
    expect(spokenAmount(idli, 2, null)).toEqual({ unitId: 'own-0', quantity: 2 });
    expect(spokenAmount(idli, 2, 'piece')).toEqual({ unitId: 'own-0', quantity: 2 });
    expect(spokenAmount(rice, 1.5, 'cup')).toEqual({ unitId: 'own-1', quantity: 1.5 });
    expect(spokenAmount(rice, 200, 'g')).toEqual({ unitId: 'g', quantity: 200 });
    // A cup of idli means nothing: the piece is offered instead and the person sees it.
    expect(spokenAmount(idli, 1, 'cup')).toEqual({ unitId: 'own-0', quantity: 1 });
  });
  it('only an exact name counts as settled', () => {
    expect(isExactName({ name: 'Idli', names: { ta: 'இட்லி' }, aliases: ['idly'] }, 'Idly')).toBe(true);
    expect(isExactName({ name: 'Idli', names: { ta: 'இட்லி' } }, 'இட்லி')).toBe(true);
    expect(isExactName({ name: 'Tomato pappu' }, 'pappu')).toBe(false);
  });
  it('an unconfirmed or unknown food blocks saving unless removed', () => {
    const row = { key: 'a', heard: 'x', food: null, candidates: [], confirmed: false, amountKnown: true, state: { unitId: 'g', quantity: 1 }, keep: true } as ReviewRow;
    expect(unsettled([row])).toHaveLength(1);
    expect(unsettled([{ ...row, keep: false }])).toHaveLength(0);
  });
});
