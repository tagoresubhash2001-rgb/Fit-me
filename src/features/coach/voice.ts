import { isNative } from '../../lib/platform';
import { withTimeout } from '../../lib/capabilities';

/**
 * Voice for Jai and Jaya (PRD section 8). Speech to text: the phone's speech recogniser (Android, through
 * @capacitor-community/speech-recognition) or the browser's Web Speech API (Chrome, Edge, Safari). Text to speech:
 * the phone's voices (@capacitor-community/text-to-speech) or speechSynthesis. Everything stays on the device or the
 * browser's own service; the words go to the coach only after the user sees them and taps Send.
 * Jai and Jaya get distinct voices: a different system voice where the language has two, and always a lower or
 * higher pitch.
 */
type WebRecognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};
const WebSR = (): (new () => WebRecognition) | null => {
  const w = window as unknown as { SpeechRecognition?: new () => WebRecognition; webkitSpeechRecognition?: new () => WebRecognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

/** BCP 47 tag for the app language, with the user's country where it helps recognition (hi-IN, pt-BR...). */
export function speechLang(lang: string, country?: string): string {
  const c = (country ?? '').toUpperCase();
  const preferred: Record<string, string> = { hi: 'hi-IN', te: 'te-IN', ta: 'ta-IN', en: c === 'US' ? 'en-US' : c === 'GB' ? 'en-GB' : 'en-IN', es: 'es-ES', pt: c === 'PT' ? 'pt-PT' : 'pt-BR', fr: 'fr-FR', de: 'de-DE', ar: 'ar-SA', id: 'id-ID' };
  return preferred[lang] ?? lang;
}

export async function canListen(): Promise<boolean> {
  if (isNative()) {
    try {
      const { SpeechRecognition } = await import('@capacitor-community/speech-recognition');
      return (await withTimeout(SpeechRecognition.available(), 3500, 'speech_available')).available;
    } catch {
      return false;
    }
  }
  return !!WebSR();
}

export type MicState = 'granted' | 'prompt' | 'denied';
export async function micPermission(): Promise<MicState> {
  if (isNative()) {
    try {
      const { SpeechRecognition } = await import('@capacitor-community/speech-recognition');
      const p = await withTimeout(SpeechRecognition.checkPermissions(), 3500, 'speech_check_perm');
      return p.speechRecognition === 'granted' ? 'granted' : p.speechRecognition === 'denied' ? 'denied' : 'prompt';
    } catch {
      return 'prompt';
    }
  }
  try {
    const r = await withTimeout(navigator.permissions.query({ name: 'microphone' as PermissionName }), 3000, 'web_mic_perm');
    return r.state === 'granted' ? 'granted' : r.state === 'denied' ? 'denied' : 'prompt';
  } catch {
    return 'prompt';
  }
}

export async function requestMic(): Promise<MicState> {
  if (isNative()) {
    try {
      const { SpeechRecognition } = await import('@capacitor-community/speech-recognition');
      const p = await withTimeout(SpeechRecognition.requestPermissions(), 30000, 'speech_req_perm');
      return p.speechRecognition === 'granted' ? 'granted' : 'denied';
    } catch {
      return 'denied';
    }
  }
  try {
    const s = await withTimeout(navigator.mediaDevices.getUserMedia({ audio: true }), 30000, 'web_mic_req');
    s.getTracks().forEach((t) => t.stop());
    return 'granted';
  } catch {
    return 'denied';
  }
}

export interface Listening {
  /** Stops listening; resolves with everything heard. */
  stop: () => Promise<string>;
  cancel: () => void;
}

/** Starts listening. `onText` gets the transcript so far (shown live); `onEnd` when the recogniser stops by itself. */
export async function listen(lang: string, onText: (t: string) => void, onEnd: (finalText: string, error?: string) => void): Promise<Listening> {
  if (isNative()) {
    const { SpeechRecognition } = await import('@capacitor-community/speech-recognition');
    let text = '';
    let finished = false;
    const partialSub = await SpeechRecognition.addListener('partialResults', (d: { matches?: string[] }) => {
      if (finished) return;
      const next = d.matches?.[0];
      if (next) {
        text = next;
        onText(text);
      }
    });
    const stateSub = await SpeechRecognition.addListener('listeningState', (d: { status?: string }) => {
      if (d.status === 'stopped' && !finished) {
        finished = true;
        void partialSub.remove();
        void stateSub.remove();
        onEnd(text);
      }
    });
    const cleanup = () => {
      void partialSub.remove();
      void stateSub.remove();
    };
    try {
      await withTimeout(SpeechRecognition.start({ language: lang, partialResults: true, popup: false, maxResults: 1 }), 8000, 'speech_start');
    } catch (e) {
      finished = true;
      cleanup();
      throw e;
    }
    return {
      stop: async () => {
        if (!finished) {
          finished = true;
          // SpeechRecognition.stop() on Android does not resolve its PluginCall; bound with timeout.
          await withTimeout(SpeechRecognition.stop(), 1500, 'speech_stop').catch(() => undefined);
          cleanup();
        }
        return text;
      },
      cancel: () => {
        if (finished) return;
        finished = true;
        void withTimeout(SpeechRecognition.stop(), 1500, 'speech_cancel').catch(() => undefined);
        cleanup();
      },
    };
  }
  const SR = WebSR();
  if (!SR) throw new Error('unsupported');
  const r = new SR();
  r.lang = lang;
  r.interimResults = true;
  r.continuous = true;
  let finalText = '';
  let interim = '';
  let finished = false;
  let done: ((t: string) => void) | null = null;
  const settle = (err?: string) => {
    if (finished) return;
    finished = true;
    const t = `${finalText}${interim}`.trim();
    if (done) done(t);
    else onEnd(t, err);
  };
  r.onresult = (e) => {
    finalText = '';
    interim = '';
    for (let i = 0; i < e.results.length; i++) {
      const res = e.results[i];
      if (res.isFinal) finalText += res[0].transcript;
      else interim += res[0].transcript;
    }
    onText(`${finalText}${interim}`.trim());
  };
  r.onerror = (e) => settle(e.error);
  r.onend = () => settle();
  r.start();
  return {
    stop: () =>
      new Promise((resolve) => {
        if (finished) return resolve(`${finalText}${interim}`.trim());
        const timer = setTimeout(() => settle(), 2000);
        done = (t) => {
          clearTimeout(timer);
          resolve(t);
        };
        try {
          r.stop();
        } catch {
          settle();
        }
      }),
    cancel: () => {
      finished = true;
      try {
        r.abort();
      } catch {
        /* ignore */
      }
    },
  };
}

/** Pitch per coach: Jai lower, Jaya higher (on top of a different voice where the language has more than one). */
const PITCH = { jai: 0.85, jaya: 1.15 } as const;

export async function speak(text: string, o: { lang: string; coach: 'jai' | 'jaya' }): Promise<void> {
  const clean = text.replace(/[*_#>`]/g, '').trim();
  if (!clean) return;
  if (isNative()) {
    const { TextToSpeech } = await import('@capacitor-community/text-to-speech');
    await withTimeout(TextToSpeech.speak({ text: clean, lang: o.lang, pitch: PITCH[o.coach], rate: 1, volume: 1 }), 45000, 'tts_speak');
    return;
  }
  if (!('speechSynthesis' in window)) throw new Error('unsupported');
  const voices = speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith(o.lang.slice(0, 2).toLowerCase()));
  const u = new SpeechSynthesisUtterance(clean);
  u.lang = o.lang;
  u.pitch = PITCH[o.coach];
  if (voices.length) u.voice = voices[o.coach === 'jai' ? 0 : Math.min(1, voices.length - 1)];
  speechSynthesis.cancel();
  const maxMs = Math.min(45000, Math.max(8000, clean.length * 140));
  await new Promise<void>((resolve) => {
    const timer = setTimeout(() => {
      try {
        speechSynthesis.cancel();
      } catch {
        /* ignore */
      }
      resolve();
    }, maxMs);
    const finish = () => {
      clearTimeout(timer);
      resolve();
    };
    u.onend = finish;
    u.onerror = finish;
    speechSynthesis.speak(u);
  });
}

export async function stopSpeaking(): Promise<void> {
  if (isNative()) {
    const { TextToSpeech } = await import('@capacitor-community/text-to-speech');
    await TextToSpeech.stop().catch(() => undefined);
  } else if ('speechSynthesis' in window) speechSynthesis.cancel();
}

export const canSpeak = () => isNative() || (typeof window !== 'undefined' && 'speechSynthesis' in window);
