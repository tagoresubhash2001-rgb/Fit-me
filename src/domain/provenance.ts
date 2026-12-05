/**
 * Where a health value comes from (owner master rule 5). Every value shown to the user carries one of these:
 * - measured: read directly by a sensor at that time (for example a heart-rate sample from a watch)
 * - device: calculated by a device or health app from its sensors (steps, sleep from Health Connect / HealthKit)
 * - estimated: calculated by FitMe or by AI (calories burned from MET, AI food scan, targets)
 * - manual: typed in by the user
 */
export type Provenance = 'measured' | 'device' | 'estimated' | 'manual';

export function provenanceOf(r: { source?: string | null; measured?: boolean | null }): Provenance {
  switch (r.source) {
    case 'device':
      return r.measured ? 'measured' : 'device';
    case 'ai':
      return 'estimated';
    case 'import':
    case 'manual':
    default:
      return 'manual';
  }
}
