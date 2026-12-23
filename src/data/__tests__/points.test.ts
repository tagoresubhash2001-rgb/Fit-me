import { describe, expect, it } from 'vitest';
import { POINT_RULES as SERVER } from '../../../functions/src/member/pointRules';
import { POINT_VALUES } from '../points';

describe('FitMe Points shown in the app', () => {
  it('lists the same rules and values as the server awards', () => {
    expect(POINT_VALUES).toEqual(SERVER);
  });
});
