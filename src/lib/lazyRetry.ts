import { isChunkLoadError } from './errors';

/**
 * Loads a screen's code, trying once more after a short pause when the download is interrupted (a page reload in
 * progress, a flaky network, a new version just deployed), instead of showing the error screen straight away.
 */
export function retryImport<T>(load: () => Promise<T>, waitMs = 400): () => Promise<T> {
  return () =>
    load().catch(async (e) => {
      if (!isChunkLoadError(e)) throw e;
      await new Promise((r) => setTimeout(r, waitMs));
      return load();
    });
}
