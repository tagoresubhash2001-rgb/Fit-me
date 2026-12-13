import { useTranslation } from 'react-i18next';
import { Input, Select } from '../../components/ui';
import { DIAL_CODES, dialCode } from '../../domain/phone';

/**
 * Mobile number with a country code picker (India +91 first and by default). The person types only their number;
 * callers join the two with toE164 (domain/phone).
 */
export function DialNumberField({
  dial,
  onDial,
  value,
  onChange,
  disabled,
  error,
}: {
  dial: string;
  onDial: (dial: string) => void;
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  error?: string;
}) {
  const { t, i18n } = useTranslation();
  let names: Intl.DisplayNames | null = null;
  try {
    names = new Intl.DisplayNames([i18n.language], { type: 'region' });
  } catch {
    names = null;
  }
  const digits = dialCode(dial).digits;
  return (
    <div className="flex items-start gap-2">
      <div className="w-[7.5rem] shrink-0">
        <Select label={t('auth.countryCode')} value={dial} disabled={disabled} onChange={(e) => onDial(e.target.value)}>
          {DIAL_CODES.map((c) => (
            <option key={c.iso} value={c.dial}>
              {`${c.dial} ${names?.of(c.iso) ?? c.iso}`}
            </option>
          ))}
        </Select>
      </div>
      <div className="min-w-0 flex-1">
        <Input
          label={t('auth.phoneLabel')}
          hint={digits ? t('auth.phoneDigits', { count: digits }) : undefined}
          error={error}
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          required
          value={value}
          disabled={disabled}
          maxLength={18}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
    </div>
  );
}
