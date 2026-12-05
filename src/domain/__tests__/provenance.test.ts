import { describe, it, expect } from 'vitest';
import { provenanceOf } from '../provenance';

describe('provenanceOf (master rule 5: every value is labelled)', () => {
  it('maps record sources to the four labels', () => {
    expect(provenanceOf({ source: 'manual' })).toBe('manual');
    expect(provenanceOf({ source: 'device' })).toBe('device');
    expect(provenanceOf({ source: 'device', measured: true })).toBe('measured');
    expect(provenanceOf({ source: 'ai' })).toBe('estimated');
    expect(provenanceOf({ source: 'import' })).toBe('manual');
    expect(provenanceOf({})).toBe('manual');
  });
});
