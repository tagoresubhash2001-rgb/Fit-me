import { useTranslation } from 'react-i18next';
import type { Provenance } from '../../domain/provenance';
import { cn } from './cn';

/** Small caption that says where a health value comes from (Measured / Device-derived / Estimated / Manual entry). */
export function ProvenanceTag({ kind, from, className }: { kind: Provenance; from?: string | null; className?: string }) {
  const { t } = useTranslation();
  const label = t(`provenance.${kind}`);
  return (
    <span className={cn('block truncate text-caption text-muted', className)} data-provenance={kind}>
      {from ? t('provenance.withSource', { label, source: from }) : label}
    </span>
  );
}
