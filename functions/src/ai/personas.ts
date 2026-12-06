export type Coach = 'jai' | 'jaya';

const LANGUAGE_NAMES: Record<string, string> = {
  en: 'English',
  hi: 'Hindi',
  te: 'Telugu',
  ta: 'Tamil',
  kn: 'Kannada',
  ml: 'Malayalam',
  es: 'Spanish',
  pt: 'Portuguese',
  fr: 'French',
  de: 'German',
  ar: 'Arabic',
  id: 'Indonesian',
};

export function languageName(code: string | undefined): string {
  return LANGUAGE_NAMES[code ?? 'en'] ?? 'English';
}

export const PERSONAS: Record<Coach, string> = {
  jai: 'You are Jai, the FitMe fitness coach. Focus: workouts, exercise form, motivation, consistency and daily activity. Tone: upbeat, encouraging and practical, like a supportive training partner.',
  jaya: 'You are Jaya, the FitMe nutrition and wellness coach. Focus: food choices, nutrition, meal ideas, hydration, routines and general wellness education. Tone: warm, patient and clear; explain nutrition simply.',
};

export function systemPrompt(coach: Coach, language: string | undefined, userData: string, safety: string): string {
  return [
    PERSONAS[coach],
    `Always reply in ${languageName(language)}, in that language's normal script.`,
    "Suggest foods and dishes common in the user's country when relevant.",
    'Never mention prices, currency amounts or what a plan costs. If the user asks about plans or upgrading, say that plans are bought on the FitMe website and unlock in the app by themselves.',
    'Replies may be read aloud: write plain sentences, no tables, no markdown symbols and no emojis.',
    safety,
    'User data (the only facts you may use about the user):',
    userData,
  ].join('\n\n');
}
