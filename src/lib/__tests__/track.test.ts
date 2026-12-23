import { describe, expect, it } from 'vitest';
import { cleanEvent, EVENTS, LABEL_VALUES, observeEvents, track } from '../track';

describe('product events carry no health or personal data', () => {
  it('keeps only the labels an event is allowed to have', () => {
    expect(cleanEvent('food_logged', { method: 'voice', name: 'Idli', calories: '135', grams: '80' } as Record<string, string>)).toEqual({ method: 'voice' });
    expect(cleanEvent('water_logged', { ml: '250' } as Record<string, string>)).toEqual({});
  });
  it('drops a label whose value is not on the fixed list (so free text can never be sent)', () => {
    expect(cleanEvent('food_logged', { method: 'two idlis and sambar' })).toEqual({});
    expect(cleanEvent('language_changed', { language: 'te' })).toEqual({ language: 'te' });
    expect(cleanEvent('language_changed', { language: 'ravi@example.com' })).toEqual({});
  });
  it('no event or label is named after a health value or an identity', () => {
    const words = [...Object.keys(EVENTS), ...Object.values(EVENTS).flat(), ...Object.keys(LABEL_VALUES), ...Object.values(LABEL_VALUES).flat()].join(' ');
    expect(words).not.toMatch(/calor|kcal|weight|glucose|sugar|heart|bpm|sleep_min|bmi|email|phone|\buid\b|\bname\b|\bage\b|medic/i);
  });
  it('observers see exactly what would be sent', () => {
    const seen: unknown[] = [];
    const off = observeEvents((n, p) => seen.push([n, p]));
    track('daily_goal_completed', { goal: 'water', ml: '2750' } as Record<string, string>);
    off();
    track('water_logged');
    expect(seen).toEqual([['daily_goal_completed', { goal: 'water' }]]);
  });
});
