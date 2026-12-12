import { describe, expect, it } from 'vitest';
import { deadTokens } from '../src/lib/push';

describe('push tokens', () => {
  it('drops only tokens Firebase reports as permanently invalid', () => {
    const r = {
      responses: [
        { success: true },
        { success: false, error: { code: 'messaging/registration-token-not-registered' } },
        { success: false, error: { code: 'messaging/internal-error' } },
        { success: false, error: { code: 'messaging/invalid-registration-token' } },
      ],
    } as never;
    expect(deadTokens(['a', 'b', 'c', 'd'], r)).toEqual(['b', 'd']);
  });
});
