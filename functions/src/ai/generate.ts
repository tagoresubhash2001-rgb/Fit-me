import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions/v2';
import { FieldValue } from 'firebase-admin/firestore';
import { z } from 'zod';
import { db } from '../lib/admin';
import { callableOptions, requireAuth } from '../lib/callable';
import { requireFeature } from '../lib/entitlements';
import { consume, consumeGuestAi } from '../lib/rateLimit';
import { dailyLimit } from '../lib/limits';
import { loadUserContext, summarizeContext } from './context';
import { languageName } from './personas';
import { SAFETY_RULES, isUrgent, stripEmojis } from './safety';
import { provider, GEMINI_API_KEY } from './runtime';
import { AIUnavailableError } from './provider';

/**
 * AI hub generators (PRD modules 6, 8 and 12, Pro): a meal plan, a workout, or a week plan from the user's work
 * hours and routine (the AI auto-planner). The model returns a draft only; the app shows a preview and saves planned
 * items after the user approves (never a health record). Calorie targets come from the validated formula in the
 * user's profile; the model gives meal ideas, not calorie numbers.
 */
export const GenerateInput = z.object({
  kind: z.enum(['mealPlan', 'workout', 'weekPlan']),
  days: z.number().int().min(1).max(7).default(3),
  minutes: z.number().int().min(10).max(120).default(30),
  notes: z.string().trim().max(300).default(''),
});

const FEATURE = { mealPlan: 'mealPlanGenerator', workout: 'workoutGenerator', weekPlan: 'aiPlanner' } as const;
const TIME = { type: 'string', pattern: '^[0-2][0-9]:[0-5][0-9]$' };

export const SCHEMAS: Record<z.infer<typeof GenerateInput>['kind'], Record<string, unknown>> = {
  mealPlan: {
    type: 'object',
    properties: {
      days: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            day: { type: 'integer' },
            meals: { type: 'array', items: { type: 'object', properties: { slot: { type: 'string', enum: ['breakfast', 'morning_snack', 'lunch', 'evening_snack', 'dinner'] }, time: TIME, name: { type: 'string' }, description: { type: 'string' } }, required: ['slot', 'time', 'name', 'description'] } },
          },
          required: ['day', 'meals'],
        },
      },
      note: { type: 'string' },
    },
    required: ['days', 'note'],
  },
  workout: {
    type: 'object',
    properties: {
      name: { type: 'string' },
      minutes: { type: 'integer' },
      exercises: { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, sets: { type: 'integer' }, reps: { type: 'integer' }, seconds: { type: 'integer' }, restSeconds: { type: 'integer' }, tip: { type: 'string' } }, required: ['name', 'sets', 'restSeconds', 'tip'] } },
      note: { type: 'string' },
    },
    required: ['name', 'minutes', 'exercises', 'note'],
  },
  weekPlan: {
    type: 'object',
    properties: {
      items: { type: 'array', items: { type: 'object', properties: { dayOffset: { type: 'integer' }, time: TIME, kind: { type: 'string', enum: ['workout', 'meal', 'water', 'sleep', 'task'] }, title: { type: 'string' } }, required: ['dayOffset', 'time', 'kind', 'title'] } },
      note: { type: 'string' },
    },
    required: ['items', 'note'],
  },
};

const Draft = {
  mealPlan: z.object({ days: z.array(z.object({ day: z.number().int().min(1).max(7), meals: z.array(z.object({ slot: z.enum(['breakfast', 'morning_snack', 'lunch', 'evening_snack', 'dinner']), time: z.string().regex(/^[0-2]\d:[0-5]\d$/), name: z.string().min(1).max(120), description: z.string().max(400) })).min(1).max(6) })).min(1).max(7), note: z.string().max(600) }),
  workout: z.object({ name: z.string().min(1).max(120), minutes: z.number().int().min(5).max(180), exercises: z.array(z.object({ name: z.string().min(1).max(80), sets: z.number().int().min(1).max(10), reps: z.number().int().min(0).max(100).optional(), seconds: z.number().int().min(0).max(1800).optional(), restSeconds: z.number().int().min(0).max(600), tip: z.string().max(200) })).min(1).max(15), note: z.string().max(600) }),
  weekPlan: z.object({ items: z.array(z.object({ dayOffset: z.number().int().min(0).max(6), time: z.string().regex(/^[0-2]\d:[0-5]\d$/), kind: z.enum(['workout', 'meal', 'water', 'sleep', 'task']), title: z.string().min(1).max(120) })).min(1).max(40), note: z.string().max(600) }),
};

export function generatePrompt(kind: z.infer<typeof GenerateInput>['kind'], input: z.infer<typeof GenerateInput>, language: string, userData: string): string {
  const task = {
    mealPlan: `Create a ${input.days}-day meal plan of foods common in the user's country and diet type, avoiding their allergies, around their daily calorie and protein targets. Use their meal times. Give meal ideas with short descriptions; do not state calorie numbers.`,
    workout: `Create one workout of about ${input.minutes} minutes for the user's experience level and equipment, with a warm-up and cool-down. Use safe, common exercises.`,
    weekPlan: `Plan the next 7 days (dayOffset 0 is today) around the user's work hours, wake and sleep times: workouts, meals, water breaks and a bedtime routine. Keep it realistic for a busy person; no more than 5 items a day.`,
  }[kind];
  return [
    'You are the FitMe planning assistant (Jai for training, Jaya for food).',
    task,
    input.notes ? `The user adds: ${input.notes}` : '',
    `Write every text field in ${languageName(language)}. No emojis, no prices, no medical claims.`,
    SAFETY_RULES,
    'User data (the only facts you may use about the user):',
    userData,
  ]
    .filter(Boolean)
    .join('\n\n');
}

export const aiGenerate = onCall(callableOptions({ secrets: [GEMINI_API_KEY], timeoutSeconds: 90, memory: '512MiB' }), async (req) => {
  const uid = await requireAuth(req);
  const parsed = GenerateInput.safeParse(req.data);
  if (!parsed.success) throw new HttpsError('invalid-argument', 'invalid_input');
  const input = parsed.data;
  if (isUrgent(input.notes)) throw new HttpsError('failed-precondition', 'urgent');
  const plan = await requireFeature(uid, FEATURE[input.kind]);
  await consumeGuestAi(req);
  await consume(uid, `generate_${input.kind}`, await dailyLimit('generate', plan));
  const ctx = await loadUserContext(uid);
  const language = (ctx.profile?.language as string) || 'en';
  let raw: string;
  try {
    raw = await provider().generate({ system: generatePrompt(input.kind, input, language, summarizeContext(ctx)), turns: [{ role: 'user', text: 'Create it now.' }], jsonSchema: SCHEMAS[input.kind], temperature: 0.6, timeoutMs: 60000 });
  } catch (e) {
    logger.warn('aiGenerate provider failure', { uid, kind: input.kind, error: (e as Error).message });
    if (e instanceof AIUnavailableError) throw new HttpsError('unavailable', 'ai_unavailable');
    throw e;
  }
  let draft: unknown;
  try {
    draft = Draft[input.kind].parse(JSON.parse(stripEmojis(raw)));
  } catch {
    throw new HttpsError('unavailable', 'ai_bad_output');
  }
  await db().collection('aiUsage').add({ uid, feature: FEATURE[input.kind], plan, status: 'ok', at: FieldValue.serverTimestamp() });
  return { kind: input.kind, draft, targets: ctx.profile?.targets ?? null };
});
