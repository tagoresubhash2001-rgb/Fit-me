import React, { useState } from 'react';
import { track } from '../../lib/track';
import { useTranslation } from 'react-i18next';
import { Check, Languages } from 'lucide-react';
import { BrandLogo, Button } from '../../components/ui';
import { LANGUAGE_LABELS, SUPPORTED_LANGUAGES, type Language } from '../../domain/locale';
import { markLanguageChosen, setLanguage } from '../../lib/i18n';

/**
 * First screen on a new device: choose the language before anything has to be read. Every language is written in its
 * own script, so a person who cannot read English still finds theirs; the phone's language is already selected. The
 * heading and the button change to the chosen language at once, which shows the person what will happen.
 */
export function LanguageFirst({ onDone }: { onDone: () => void }) {
  const { t, i18n } = useTranslation();
  const [busy, setBusy] = useState<Language | null>(null);
  const pick = async (l: Language) => {
    setBusy(l);
    try {
      await setLanguage(l);
      track('language_changed', { language: l });
    } finally {
      setBusy(null);
    }
  };
  return (
    <div id="language-first" className="flex min-h-dvh flex-col bg-canvas px-4 pb-6 pt-[max(24px,env(safe-area-inset-top))]">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
        <BrandLogo size={44} textClassName="text-display" />
        <h1 className="mt-6 flex items-center gap-2 text-title text-ink">
          <Languages className="h-6 w-6 shrink-0 text-primary-text" strokeWidth={1.75} aria-hidden />
          {t('language.chooseTitle')}
        </h1>
        <p className="mt-1 text-body text-muted">{t('language.chooseBody')}</p>
        <div role="radiogroup" aria-label={t('language.chooseTitle')} className="mt-5 grid grid-cols-2 gap-3">
          {SUPPORTED_LANGUAGES.map((l) => {
            const selected = i18n.language === l;
            return (
              <button
                key={l}
                type="button"
                role="radio"
                aria-checked={selected}
                lang={l}
                data-lang={l}
                disabled={busy !== null}
                onClick={() => void pick(l)}
                className={`flex min-h-14 items-center justify-between gap-2 rounded-2xl border px-4 text-start text-body font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                  selected ? 'border-primary bg-primary-subtle text-ink' : 'border-card-border bg-surface text-ink hover:bg-raised'
                }`}
              >
                <span className="min-w-0 truncate">{LANGUAGE_LABELS[l]}</span>
                {selected && <Check className="h-5 w-5 shrink-0 text-primary-text" strokeWidth={2.5} aria-hidden />}
              </button>
            );
          })}
        </div>
        <div className="sticky bottom-0 mt-auto bg-canvas pt-5 pb-[max(8px,env(safe-area-inset-bottom))]">
          <Button
            id="language-continue"
            fullWidth
            loading={busy !== null}
            onClick={() => {
              markLanguageChosen();
              onDone();
            }}
          >
            {t('language.continue')}
          </Button>
          <p className="mt-2 text-center text-caption text-muted">{t('language.changeLater')}</p>
        </div>
      </div>
    </div>
  );
}
