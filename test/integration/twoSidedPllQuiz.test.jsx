// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter } from 'react-router';
import { I18nextProvider } from 'react-i18next';
import i18n, { i18nReady } from '../../src/i18n/index.js';
import frMessages from '../../src/i18n/fr.js';

vi.mock('@getpapillon/papicons', async () => {
  const { papiconsMock } = await import('../helpers/papiconsMock.js');
  return papiconsMock;
});

vi.mock('@react-three/fiber', () => ({
  Canvas: () => <div data-testid="locked-2sided-canvas" />,
  useThree: () => ({ camera: { position: { set: vi.fn() }, lookAt: vi.fn(), updateProjectionMatrix: vi.fn() } })
}));

import { TwoSidedPllQuizPage } from '../../src/pages/TwoSidedPllQuizPage.jsx';

describe('TwoSidedPllQuizPage', () => {
  beforeEach(async () => {
    await i18nReady;
    if (!i18n.hasResourceBundle('fr', 'translation')) {
      i18n.addResourceBundle('fr', 'translation', frMessages, true, true);
    }
    await i18n.changeLanguage('fr');
  });

  afterEach(() => {
    cleanup();
  });

  it('bascule entre QCM (4 choix) et Grille complète et filtre en 2-Look PLL', () => {
    render(
      <MemoryRouter>
        <I18nextProvider i18n={i18n}>
          <TwoSidedPllQuizPage />
        </I18nextProvider>
      </MemoryRouter>
    );

    expect(screen.getByTestId('locked-2sided-canvas')).toBeInTheDocument();

    // Raccourci clavier "1" soumet la 1re option du QCM
    fireEvent.keyDown(window, { key: '1' });
    expect(screen.getByRole('status')).toBeInTheDocument();

    // Bascule en mode Grille complète
    fireEvent.click(screen.getByRole('button', { name: /Grille/i }));
    expect(screen.getByPlaceholderText(/Taper un nom de PLL/i)).toBeInTheDocument();

    // Ouvre les filtres et active 2-Look PLL (6)
    fireEvent.click(screen.getByRole('button', { name: /Filtres/i }));
    fireEvent.click(screen.getByRole('button', { name: /2-Look PLL \(6\)/i }));
    expect(screen.getByRole('button', { name: /Filtres\s*\(6\)/i })).toBeInTheDocument();
  });
});
