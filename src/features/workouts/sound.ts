/** Short beep with Web Audio (no audio files). Silently does nothing where audio is not allowed. */
let audio: AudioContext | null = null;
export function beep(freq: number, ms: number) {
  try {
    audio ??= new AudioContext();
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.15, audio.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + ms / 1000);
    o.connect(g).connect(audio.destination);
    o.start();
    o.stop(audio.currentTime + ms / 1000);
  } catch {
    /* no audio */
  }
}

import { isNative } from '../../lib/platform';

export const canSpeak = () => isNative() || (typeof window !== 'undefined' && 'speechSynthesis' in window);

/**
 * Text-to-speech in the app language where the device has a voice for it. In the Android / iOS app the phone's own
 * voices are used (the in-app browser view may have no speech support); on the web, the browser's.
 */
export function speak(text: string, lang: string) {
  if (isNative()) {
    void import('@capacitor-community/text-to-speech')
      .then(({ TextToSpeech }) => TextToSpeech.speak({ text, lang, rate: 1, pitch: 1, volume: 1, queueStrategy: 1 }))
      .catch(() => undefined);
    return;
  }
  if (!canSpeak()) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang;
  window.speechSynthesis.speak(u);
}

export const VOICE_KEY = 'fitme_timer_voice';
export const readVoice = () => {
  try {
    return localStorage.getItem(VOICE_KEY) !== 'off';
  } catch {
    return true;
  }
};
export const writeVoice = (on: boolean) => {
  try {
    localStorage.setItem(VOICE_KEY, on ? 'on' : 'off');
  } catch {
    /* ignore */
  }
};
