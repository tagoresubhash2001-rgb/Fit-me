import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import i18n, { initI18n, languageChosen } from '../../../lib/i18n';
import { LanguageFirst } from '../LanguageFirst';

describe('language screen before sign-in', () => {
  beforeEach(async () => {
    localStorage.clear();
    await initI18n();
    await i18n.changeLanguage('en');
  });

  it('lists every language in its own script and is not marked done before Continue', () => {
    render(<LanguageFirst onDone={() => undefined} />);
    for (const name of ['English', 'తెలుగు', 'தமிழ்', 'हिन्दी', 'ಕನ್ನಡ', 'മലയാളം']) expect(screen.getByRole('radio', { name })).toBeTruthy();
    expect(languageChosen()).toBe(false);
  });

  it('switches the screen to the chosen language at once and remembers the choice on Continue', async () => {
    const done = vi.fn();
    render(<LanguageFirst onDone={done} />);
    fireEvent.click(screen.getByRole('radio', { name: 'తెలుగు' }));
    await waitFor(() => expect(i18n.language).toBe('te'));
    await waitFor(() => expect(screen.getByRole('radio', { name: 'తెలుగు' }).getAttribute('aria-checked')).toBe('true'));
    // The button is no longer the English word once Telugu is chosen.
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull());
    fireEvent.click(document.getElementById('language-continue')!);
    expect(done).toHaveBeenCalledTimes(1);
    expect(languageChosen()).toBe(true);
    expect(localStorage.getItem('fit_me_language')).toBe('te');
  });
});
