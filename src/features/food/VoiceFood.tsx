import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Mic, Square } from 'lucide-react';
import { Button, Select, Skeleton } from '../../components/ui';
import { withTimeout } from '../../lib/capabilities';
import { searchFoodsPage } from '../../data/foods';
import { useSession } from '../../data/session';
import { useFormat, useToday } from '../../lib/hooks';
import { addDays } from '../../domain/dates';
import type { FoodItem } from '../../domain/nutrition';
import type { MealTarget } from '../../domain/foodHistory';
import { unitOptionsFor } from '../../domain/quantity';
import { isExactName, spokenAmount, type ReviewRow } from '../../domain/foodReview';
import { parseSpokenMeal, type SpokenFood, type SpokenMeal } from '../../domain/voiceFood';
import { canListen, listen, speechLang, type Listening } from '../coach/voice';
import { useAskPermission } from '../permissions/PermissionPrimer';
import { useUnitLabels } from './QuantityEditor';
import { FoodReview } from './FoodReview';
import { useMealName } from './HistoryPanel';

const LANGS = [
  ['en', 'English'],
  ['te', 'తెలుగు'],
  ['ta', 'தமிழ்'],
  ['hi', 'हिन्दी'],
] as const;

/** Foods that could be meant: the first wording that finds every word wins, else the closest one. */
async function lookUp(f: SpokenFood, localFoods: FoodItem[]): Promise<{ items: FoodItem[]; said: string; partial: boolean }> {
  let close: { items: FoodItem[]; said: string; partial: boolean } | null = null;
  for (const q of f.queries) {
    const r = await searchFoodsPage(q, localFoods);
    if (r.items.length && !r.partial) return { items: r.items.slice(0, 5), said: q, partial: false };
    if (r.items.length && !close) close = { items: r.items.slice(0, 5), said: q, partial: true };
  }
  return close ?? { items: [], said: f.heard, partial: false };
}

/**
 * Say (or type) a meal in English, Telugu, Tamil or Hindi. The words are shown first and can be corrected, then each
 * food is matched and confirmed. A food is chosen beforehand only when it is called exactly what was said.
 */
export function VoiceFood({ target, date, localFoods, onDone }: { target: MealTarget; date: string; localFoods: FoodItem[]; onDone: () => void }) {
  const { t, i18n } = useTranslation();
  const { date: fmtDate } = useFormat();
  const today = useToday();
  const mealName = useMealName();
  const labels = useUnitLabels();
  const country = useSession((s) => s.profile?.country);
  const ask = useAskPermission();
  const [lang, setLang] = useState<string>(LANGS.some(([l]) => l === i18n.language) ? i18n.language : 'en');
  const [text, setText] = useState('');
  const [micOk, setMicOk] = useState<boolean | null>(null);
  const [listening, setListening] = useState<Listening | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [finding, setFinding] = useState(false);
  const [meal, setMeal] = useState<SpokenMeal | null>(null);
  const [rows, setRows] = useState<ReviewRow[]>([]);
  const active = useRef<Listening | null>(null);
  const gone = useRef(false);

  useEffect(() => {
    gone.current = false;
    void canListen().then((ok) => !gone.current && setMicOk(ok));
    return () => {
      // Closing the sheet always switches the microphone off.
      gone.current = true;
      active.current?.cancel();
    };
  }, []);

  const hold = (l: Listening | null) => {
    active.current = l;
    setListening(l);
  };
  const start = async () => {
    setError(null);
    if ((await ask('microphone')) !== 'granted') return setError('micDenied');
    try {
      const before = text.trim();
      const l = await listen(
        speechLang(lang, country),
        (heard) => setText(before ? `${before}, ${heard}` : heard),
        (_t, err) => {
          hold(null);
          if (err && err !== 'aborted') setError(err === 'no-speech' ? 'nothingHeard' : 'micFailed');
        },
      );
      if (gone.current) l.cancel();
      else hold(l);
    } catch {
      setError('micFailed');
    }
  };
  const stop = async () => {
    const l = active.current;
    hold(null);
    if (l) await withTimeout(l.stop(), 3000, 'food_stop_listening').catch(() => undefined);
  };

  const find = async () => {
    await stop();
    setError(null);
    const parsed = parseSpokenMeal(text);
    if (!parsed.foods.length) return setError('noFood');
    setFinding(true);
    try {
      const found = await Promise.all(parsed.foods.slice(0, 12).map((f) => lookUp(f, localFoods)));
      setRows(
        parsed.foods.slice(0, 12).map((f, i): ReviewRow => {
          const { items, said, partial } = found[i];
          const food = items[0] ?? null;
          return {
            key: `${i}-${f.heard}`,
            heard: f.heard,
            food,
            candidates: items,
            confirmed: !!food && !partial && [said, ...f.queries].some((q) => isExactName(food, q)),
            amountKnown: f.quantity !== null,
            state: food ? spokenAmount(unitOptionsFor(food, labels, i18n.language), f.quantity, f.unit) : { unitId: 'g', quantity: '' },
            keep: true,
          };
        }),
      );
      setMeal(parsed);
    } catch {
      setError('failed');
    } finally {
      setFinding(false);
    }
  };

  if (meal) {
    // A meal said out loud goes to that meal; "yesterday" means the day before today, whatever day is open.
    const to: MealTarget = meal.meal ? { slot: meal.meal } : target;
    const day = meal.yesterday ? addDays(today, -1) : date;
    return (
      <div id="voice-review" className="flex flex-col gap-4">
        <p className="text-small text-muted">{t('voiceFood.reviewHint')}</p>
        <p id="voice-target" className="text-small font-semibold text-ink">
          {t('voiceFood.savingTo', { meal: mealName(to), date: fmtDate(day) })}
        </p>
        <FoodReview
          rows={rows}
          setRows={setRows}
          amountFor={(row, options) => {
            const f = meal.foods[Number(row.key.split('-')[0])];
            return spokenAmount(options, f?.quantity ?? null, f?.unit ?? null);
          }}
          target={to}
          date={day}
          localFoods={localFoods}
          source="manual"
          onDone={onDone}
        >
          <Button variant="secondary" onClick={() => setMeal(null)}>
            {t('voiceFood.change')}
          </Button>
        </FoodReview>
      </div>
    );
  }

  return (
    <div id="voice-food" className="flex flex-col gap-4">
      <p className="text-small text-muted">{t('voiceFood.hint')}</p>
      {micOk && (
        <div className="grid grid-cols-1 items-end gap-2 sm:grid-cols-2">
          <Select label={t('voiceFood.language')} value={lang} disabled={!!listening} onChange={(e) => setLang(e.target.value)}>
            {LANGS.map(([l, name]) => (
              <option key={l} value={l}>
                {name}
              </option>
            ))}
          </Select>
          {listening ? (
            <Button id="voice-stop" variant="secondary" icon={<Square className="h-[18px] w-[18px]" strokeWidth={1.75} />} onClick={() => void stop()}>
              {t('voiceFood.stop')}
            </Button>
          ) : (
            <Button id="voice-start" variant="secondary" disabled={finding} icon={<Mic className="h-[18px] w-[18px]" strokeWidth={1.75} />} onClick={() => void start()}>
              {t('voiceFood.speak')}
            </Button>
          )}
        </div>
      )}
      {micOk === false && <p className="text-small text-muted">{t('voiceFood.noMic')}</p>}
      {listening && (
        <p role="status" className="text-small font-semibold text-primary-text">
          {t('voiceFood.listening')}
        </p>
      )}
      <label className="flex flex-col gap-1.5 text-small font-medium text-ink">
        {t('voiceFood.words')}
        <textarea
          id="voice-text"
          rows={3}
          maxLength={400}
          value={text}
          placeholder={t('voiceFood.example')}
          onChange={(e) => setText(e.target.value)}
          className="w-full rounded-input border border-line bg-surface p-3 text-body font-normal text-ink placeholder:text-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
        />
      </label>
      {error && (
        <p id="voice-error" role="alert" className="rounded-input bg-raised px-3 py-2 text-small text-ink">
          {t(`voiceFood.errors.${error}`)}
        </p>
      )}
      {finding && <Skeleton className="h-20" />}
      <Button id="voice-find" loading={finding} disabled={!text.trim()} onClick={() => void find()}>
        {t('voiceFood.find')}
      </Button>
      <p className="text-caption text-muted">{t('voiceFood.privacy')}</p>
    </div>
  );
}
