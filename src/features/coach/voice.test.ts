import { describe, expect, it, vi } from 'vitest';

const partialListeners: Array<(d: { matches?: string[] }) => void> = [];
const stateListeners: Array<(d: { status?: string }) => void> = [];
const removePartial = vi.fn(async () => undefined);
const removeState = vi.fn(async () => undefined);

vi.mock('../../lib/platform', () => ({ isNative: () => true, platform: () => 'android' }));
vi.mock('@capacitor-community/speech-recognition', () => ({
  SpeechRecognition: {
    available: async () => ({ available: true }),
    checkPermissions: async () => ({ speechRecognition: 'granted' }),
    requestPermissions: async () => ({ speechRecognition: 'granted' }),
    addListener: async (ev: string, fn: never) => {
      if (ev === 'partialResults') {
        partialListeners.push(fn);
        return { remove: removePartial };
      }
      stateListeners.push(fn);
      return { remove: removeState };
    },
    start: async () => undefined, // Resolves immediately when partialResults: true on Android
    stop: () => new Promise<void>(() => undefined), // Android SpeechRecognition.stop() never resolves call
  },
}));

import { listen } from './voice';

describe('native speech recognition lifecycle', () => {
  it('keeps receiving partialResults after start() resolves and settles stop() even when plugin stop() hangs', async () => {
    partialListeners.length = 0;
    stateListeners.length = 0;
    removePartial.mockClear();
    removeState.mockClear();

    const texts: string[] = [];
    const ended = vi.fn();
    const handle = await listen('en-IN', (t) => texts.push(t), ended);

    // Must NOT have removed listeners yet just because start() resolved
    expect(removePartial).not.toHaveBeenCalled();

    partialListeners[0]?.({ matches: ['how much protein in idli'] });
    expect(texts).toEqual(['how much protein in idli']);

    const final = await handle.stop();
    expect(final).toBe('how much protein in idli');
    expect(removePartial).toHaveBeenCalledTimes(1);
    expect(removeState).toHaveBeenCalledTimes(1);
  });
});
