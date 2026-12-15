// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { I18nextProvider } from 'react-i18next';
import i18n, { i18nReady } from '../../src/i18n/index.js';
import enMessages from '../../src/i18n/en.js';
import frMessages from '../../src/i18n/fr.js';
import { useCubeStore } from '../../src/store/useCubeStore.js';

const mockGenerateRandomStateScramble = vi.fn();

vi.mock('@getpapillon/papicons', async () => {
  const { papiconsMock } = await import('../helpers/papiconsMock.js');
  return papiconsMock;
});

vi.mock('@react-three/fiber', () => ({
  Canvas: ({ children, ...props }) => (
    <div data-testid="r3f-canvas" aria-label={props['aria-label']}>
      {children && null}
    </div>
  ),
  useFrame: vi.fn(),
  useThree: vi.fn(() => ({ camera: {} })),
}));

vi.mock('@react-three/drei', () => ({
  TrackballControls: () => null,
}));

vi.mock('canvas-confetti', () => ({
  default: vi.fn(),
}));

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

import { CubeGame } from '../../src/components/CubeGame.jsx';

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('CubeGame', () => {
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
    useCubeStore.getState().initCube(3);
  });

  afterEach(() => {
    cleanup();
  });

  it('applique immédiatement le mélange (snapQueue) pour autoriser un mouvement dès la fin du mélange', async () => {
    mockGenerateRandomStateScramble.mockResolvedValueOnce("R U R' U'");

    render(
      <I18nextProvider i18n={i18n}>
        <CubeGame
          size={3}
          controlsRenderer={(onMove) => (
            <button type="button" onClick={() => onMove('R')}>
              R
            </button>
          )}
          keyboardMapping={{}}
          onBack={vi.fn()}
        />
      </I18nextProvider>
    );

    const shuffleBtn = screen.getByRole('button', { name: /Mélanger/i });
    await act(async () => {
      fireEvent.click(shuffleBtn);
    });

    await waitFor(() => {
      expect(mockGenerateRandomStateScramble).toHaveBeenCalledWith('3x3x3');
    });

    // Le mélange doit être instantanément figé (aucune animation en file d'attente)
    expect(useCubeStore.getState().activeRotation).toBeNull();
    expect(useCubeStore.getState().rotationFile).toEqual([]);

    // Un clic immédiat sur un contrôle de mouvement doit incrémenter le compteur (pas de verrouillage)
    fireEvent.click(screen.getByRole('button', { name: 'R' }));
    expect(screen.getByText(/Mouvements : 1/)).toBeInTheDocument();
  });

  it('annule un mélange obsolète si le composant est démonté ou change de taille avant résolution', async () => {
    const pending4x4 = deferred();
    mockGenerateRandomStateScramble.mockReturnValueOnce(pending4x4.promise);

    const controlsRenderer = (onMove) => (
      <button type="button" onClick={() => onMove('R')}>
        R
      </button>
    );

    const { rerender, unmount } = render(
      <I18nextProvider i18n={i18n}>
        <CubeGame size={4} controlsRenderer={controlsRenderer} keyboardMapping={{}} onBack={vi.fn()} />
      </I18nextProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /Mélanger/i }));
    expect(mockGenerateRandomStateScramble).toHaveBeenCalledWith('4x4x4');

    // Changement de taille vers 3x3 avant que le mélange 4x4 ne se termine
    rerender(
      <I18nextProvider i18n={i18n}>
        <CubeGame size={3} controlsRenderer={controlsRenderer} keyboardMapping={{}} onBack={vi.fn()} />
      </I18nextProvider>
    );
    expect(useCubeStore.getState().size).toBe(3);
    expect(useCubeStore.getState().isSolved).toBe(true);

    // Résolution tardive du mélange 4x4 obsolète : ne doit pas écraser le store 3x3
    await act(async () => {
      pending4x4.resolve("R U Rw F'");
      await pending4x4.promise;
    });

    expect(useCubeStore.getState().size).toBe(3);
    expect(useCubeStore.getState().isSolved).toBe(true);

    // Vérifie aussi l'annulation au démontage
    const pending3x3 = deferred();
    mockGenerateRandomStateScramble.mockReturnValueOnce(pending3x3.promise);
    fireEvent.click(screen.getByRole('button', { name: /Mélanger/i }));
    unmount();

    await act(async () => {
      pending3x3.resolve("R U R'");
      await pending3x3.promise;
    });

    expect(useCubeStore.getState().isSolved).toBe(true);
  });

  it('affiche les libellés History localisés en anglais (game.history)', async () => {
    await act(async () => {
      await i18n.changeLanguage('en');
    });

    render(
      <I18nextProvider i18n={i18n}>
        <CubeGame
          size={3}
          controlsRenderer={() => null}
          keyboardMapping={{}}
          onBack={vi.fn()}
        />
      </I18nextProvider>
    );

    expect(screen.getByRole('button', { name: /History/i })).toBeInTheDocument();
    expect(screen.queryByText(/Historique/i)).not.toBeInTheDocument();
  });
});
