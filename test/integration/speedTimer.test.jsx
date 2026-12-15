// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { I18nextProvider } from 'react-i18next';
import i18n, { i18nReady } from '../../src/i18n/index.js';
import frMessages from '../../src/i18n/fr.js';
import enMessages from '../../src/i18n/en.js';

const mockGenerateRandomStateScramble = vi.fn();

vi.mock('@getpapillon/papicons', async () => {
  const { papiconsMock } = await import('../helpers/papiconsMock.js');
  return papiconsMock;
});

vi.mock('../../src/utils/audioSystem.js', () => ({
  playCubeTurnSound: vi.fn(),
  playSolveVictorySound: vi.fn(),
  playTimerBeep: vi.fn(),
}));

vi.mock('../../src/utils/scrambleGenerator.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    generateRandomStateScramble: (...args) => mockGenerateRandomStateScramble(...args),
  };
});

import { SpeedTimer } from '../../src/components/SpeedTimer.jsx';

describe('SpeedTimer', () => {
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
    localStorage.clear();
    mockGenerateRandomStateScramble.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it('affiche une erreur visible et un bouton Réessayer même si scrambleHistory contient déjà un mélange', async () => {
    mockGenerateRandomStateScramble
      .mockResolvedValueOnce("R U R' U'")
      .mockRejectedValueOnce(new Error('Worker failure'))
      .mockResolvedValueOnce("F R U R' U' F'");

    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const { container } = render(
      <I18nextProvider i18n={i18n}>
        <SpeedTimer onBack={vi.fn()} />
      </I18nextProvider>
    );

    const scrambleEl = container.querySelector('.cstimer-scramble-text');
    await waitFor(() => {
      expect(scrambleEl).toHaveTextContent("R U R' U'");
    });

    // Demander un mélange suivant qui échoue alors que scrambleHistory contient déjà S1
    fireEvent.click(screen.getByRole('button', { name: /Mélange suivant/i }));

    const retryBtn = await screen.findByRole('button', { name: /réessayer|retry/i });
    expect(retryBtn).toBeVisible();

    const visibleAlert = screen
      .getAllByRole('alert')
      .find((el) => !el.classList.contains('sr-only'));
    expect(visibleAlert).toBeDefined();
    expect(visibleAlert).toBeVisible();

    // Cliquer sur Réessayer doit régénérer un mélange valide et masquer l'erreur
    fireEvent.click(retryBtn);
    await waitFor(() => {
      expect(scrambleEl).toHaveTextContent("F R U R' U' F'");
    });
    expect(screen.queryByRole('button', { name: /réessayer|retry/i })).not.toBeInTheDocument();

    errorSpy.mockRestore();
  });

  it('positionne scrambleIdx sur le nouveau mélange ajouté après < Précédent + résolution', async () => {
    const s1 = "R U R' U'";
    const s2 = "F U R U' R' F'";
    const s3 = "L U2 L' D R2";

    mockGenerateRandomStateScramble
      .mockResolvedValueOnce(s1)
      .mockResolvedValueOnce(s2)
      .mockResolvedValueOnce(s3);

    const { container } = render(
      <I18nextProvider i18n={i18n}>
        <SpeedTimer onBack={vi.fn()} />
      </I18nextProvider>
    );

    const scrambleEl = container.querySelector('.cstimer-scramble-text');
    await waitFor(() => expect(scrambleEl).toHaveTextContent(s1));

    // Génère s2 (historique = [s1, s2], idx = 1)
    fireEvent.click(screen.getByRole('button', { name: /Mélange suivant/i }));
    await waitFor(() => expect(scrambleEl).toHaveTextContent(s2));

    // Revient sur s1 via < Précédent (idx = 0)
    fireEvent.click(screen.getByRole('button', { name: /Précédent/i }));
    expect(scrambleEl).toHaveTextContent(s1);

    // Exécute un solve à la barre Espace -> stopTimer ajoute s3 en fin d'historique [s1, s2, s3]
    await act(async () => {
      fireEvent.keyDown(window, { code: 'Space', key: ' ' });
      await new Promise((r) => setTimeout(r, 340));
    });
    await act(async () => {
      fireEvent.keyUp(window, { code: 'Space', key: ' ' });
      await new Promise((r) => setTimeout(r, 40));
    });
    await act(async () => {
      fireEvent.keyDown(window, { code: 'Space', key: ' ' });
      fireEvent.keyUp(window, { code: 'Space', key: ' ' });
    });

    // Doit afficher s3 (nouveau mélange en queue), et non s2
    await waitFor(() => {
      expect(scrambleEl).toHaveTextContent(s3);
    });
  });

  it('permet de sélectionner le 5x5 et réduit la taille des cellules du patron 2D', async () => {
    mockGenerateRandomStateScramble
      .mockResolvedValueOnce("R U R' U'")
      .mockResolvedValueOnce('Rw Uw2 Fw Lw Bw');

    const { container } = render(
      <I18nextProvider i18n={i18n}>
        <SpeedTimer onBack={vi.fn()} />
      </I18nextProvider>
    );

    const scrambleEl = container.querySelector('.cstimer-scramble-text');
    await waitFor(() => expect(scrambleEl).toHaveTextContent("R U R' U'"));

    const puzzleSelect = screen.getByDisplayValue('3x3x3');
    fireEvent.change(puzzleSelect, { target: { value: '5x5x5' } });

    await waitFor(() => {
      expect(mockGenerateRandomStateScramble).toHaveBeenCalledWith('5x5x5');
      expect(scrambleEl).toHaveTextContent('Rw Uw2 Fw Lw Bw');
    });

    const previewSvg = container.querySelector('.cstimer-net-preview-box svg');
    expect(previewSvg).toBeInTheDocument();
    const rects = previewSvg.querySelectorAll('rect');
    expect(rects.length).toBe(6 * 5 * 5);
    expect(rects[0]).toHaveAttribute('width', '9');
    expect(rects[0]).toHaveAttribute('height', '9');
  });
});
