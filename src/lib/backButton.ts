import { isNative } from './platform';

/**
 * The phone's Back button (Android). Whatever is open on top (a sheet, a dialog) registers a handler; Back closes the
 * newest one first. With nothing open it goes one screen back, and from the first screen it puts FitMe in the
 * background instead of closing it, so a timer or a walk in progress keeps running.
 */
const stack: Array<() => void> = [];

export function pushBackHandler(fn: () => void): () => void {
  stack.push(fn);
  return () => {
    const i = stack.lastIndexOf(fn);
    if (i >= 0) stack.splice(i, 1);
  };
}

/** Runs the newest handler. False when nothing is open. */
export function handleBack(): boolean {
  const fn = stack[stack.length - 1];
  if (!fn) return false;
  fn();
  return true;
}

let started = false;
export async function initBackButton() {
  if (started || !isNative()) return;
  started = true;
  const { App } = await import('@capacitor/app');
  await App.addListener('backButton', ({ canGoBack }) => {
    if (handleBack()) return;
    if (canGoBack) window.history.back();
    else void App.minimizeApp();
  });
}
