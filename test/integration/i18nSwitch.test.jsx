// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, screen, act, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter } from 'react-router';
import { I18nextProvider } from 'react-i18next';
import i18n, { i18nReady } from '../../src/i18n/index.js';
import enMessages from '../../src/i18n/en.js';
import frMessages from '../../src/i18n/fr.js';
import { LanguageSwitcher } from '../../src/components/LanguageSwitcher.jsx';

describe('Intégration i18n FR <-> EN', () => {
  beforeEach(async () => {
    await i18nReady;
    if (!i18n.hasResourceBundle('fr', 'translation')) {
      i18n.addResourceBundle('fr', 'translation', frMessages, true, true);
    }
    if (!i18n.hasResourceBundle('en', 'translation')) {
      i18n.addResourceBundle('en', 'translation', enMessages, true, true);
    }
    await act(async () => {
      await i18n.changeLanguage('fr');
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('bascule dynamiquement entre les dictionnaires français et anglais', async () => {
    render(
      <MemoryRouter initialEntries={['/play/3x3']}>
        <I18nextProvider i18n={i18n}>
          <LanguageSwitcher />
        </I18nextProvider>
      </MemoryRouter>
    );

    const linkFr = screen.getByRole('link');
    expect(linkFr).toHaveTextContent('EN');
    expect(linkFr).toHaveAttribute('href', '/en/play/3x3/');
    expect(linkFr).toHaveAttribute('lang', 'en');

    await act(async () => {
      await i18n.changeLanguage('en');
    });

    const linkEn = screen.getByRole('link');
    expect(linkEn).toHaveTextContent('FR');
    expect(linkEn).toHaveAttribute('href', '/play/3x3/');
    expect(linkEn).toHaveAttribute('lang', 'fr');
  });
});
