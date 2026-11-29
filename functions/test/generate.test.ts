import { describe, expect, it } from 'vitest';
import { GenerateInput, SCHEMAS, generatePrompt } from '../src/ai/generate';

describe('AI hub generators', () => {
  it('prompts use only the user data, their language, and never ask for calorie numbers or prices', () => {
    const p = generatePrompt('mealPlan', GenerateInput.parse({ kind: 'mealPlan', days: 3 }), 'te', 'Name: Ravi\nTargets: 2100 kcal');
    expect(p).toContain('Telugu');
    expect(p).toContain('do not state calorie numbers');
    expect(p).toContain('no prices');
    expect(p).toContain('Name: Ravi');
  });
  it('the week plan follows work hours and the schema limits a day', () => {
    const p = generatePrompt('weekPlan', GenerateInput.parse({ kind: 'weekPlan' }), 'en', 'Work: 09:00-18:00');
    expect(p).toContain('work hours');
    expect(Object.keys(SCHEMAS)).toEqual(['mealPlan', 'workout', 'weekPlan']);
  });
  it('rejects bad input', () => {
    expect(GenerateInput.safeParse({ kind: 'mealPlan', days: 30 }).success).toBe(false);
    expect(GenerateInput.safeParse({ kind: 'other' }).success).toBe(false);
  });
});
