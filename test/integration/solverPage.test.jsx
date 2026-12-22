// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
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
  Canvas: () => <div data-testid="solver-3d-canvas" />,
  useThree: () => ({
    camera: { position: { set: vi.fn() }, lookAt: vi.fn() },
    gl: { domElement: document.createElement('canvas') }
  }),
  useFrame: vi.fn()
}));

vi.mock('@react-three/drei', () => ({
  TrackballControls: () => null
}));

vi.mock('../../src/utils/solver/solverClient.js', async () => {
  const { solve3x3Cfop } = await import('../../src/utils/solver/solver3x3.js');
  return {
    cancelPendingSolverRequests: vi.fn(),
    solveCubeAsync: vi.fn(async ({ size, mode, stickers }) => {
      if (mode === 'pedagogical' && size === 3) {
        const res = solve3x3Cfop(stickers.join(''));
        return { size, mode, ...res };
      }
      return {
        size,
        mode,
        stages: [{ key: 'kociemba', label: 'Kociemba (3×3)', labelKey: 'solver.stage.kociemba', phase: 'kociemba', moves: ['R', 'U', "R'", "U'"] }],
        allMoves: ['R', 'U', "R'", "U'"],
        totalMoves: 4,
        durationMs: 12
      };
    })
  };
});

import { SolverPage } from '../../src/pages/SolverPage.jsx';

describe('SolverPage', () => {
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

  it('gère les tailles 2x2..5x5, les centres fixes et la validation mathématique', async () => {
    render(
      <MemoryRouter>
        <I18nextProvider i18n={i18n}>
          <SolverPage />
        </I18nextProvider>
      </MemoryRouter>
    );

    // 3x3 initial : 6 centres fixes pré-remplis (1/9 par couleur)
    expect(screen.getByTestId('solver-3d-canvas')).toBeInTheDocument();
    expect(screen.getAllByText('1/9')).toHaveLength(6);

    // Clic Résoudre sur cube incomplet -> message d'alerte clair
    fireEvent.click(screen.getByRole('button', { name: /Résoudre/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/incomplète/i);

    // Bascule vers 2x2 (0/4) et 4x4 (0/16) et 5x5 (1/25)
    fireEvent.click(screen.getByRole('button', { name: '2×2' }));
    expect(screen.getAllByText('0/4')).toHaveLength(6);

    fireEvent.click(screen.getByRole('button', { name: '4×4' }));
    expect(screen.getAllByText('0/16')).toHaveLength(6);

    fireEvent.click(screen.getByRole('button', { name: '5×5' }));
    expect(screen.getAllByText('1/25')).toHaveLength(6);

    // Retour en 3x3 puis ouverture du Patron 2D : centre fixe verrouillé, sticker libre coloriable
    fireEvent.click(screen.getByRole('button', { name: '3×3' }));
    fireEvent.click(screen.getByRole('button', { name: /Patron 2D/i }));
    expect(screen.getByRole('button', { name: /U 2,2 \(centre fixe\)/i })).toBeDisabled();

    const freeSticker = screen.getByRole('button', { name: 'U 1,1' });
    expect(freeSticker).not.toBeDisabled();
    fireEvent.click(freeSticker);
    expect(screen.getAllByText('2/9').length).toBeGreaterThanOrEqual(1);
  });

  it('pré-remplit, mélange, résout en Courte puis bascule en Pédagogique avec Replay', async () => {
    render(
      <MemoryRouter>
        <I18nextProvider i18n={i18n}>
          <SolverPage />
        </I18nextProvider>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /Pré-remplir/i }));
    expect(screen.getByRole('status')).toHaveTextContent(/valide et résoluble/i);

    fireEvent.click(screen.getByRole('button', { name: /Mélanger/i }));
    expect(screen.getByRole('status')).toHaveTextContent(/valide et résoluble/i);

    // Résolution en mode Courte (Kociemba 3x3)
    fireEvent.click(screen.getByRole('button', { name: /Résoudre/i }));
    await waitFor(() => {
      expect(screen.getByText(/Étapes de résolution/i)).toBeInTheDocument();
    }, { timeout: 10000 });
    expect(screen.getByText(/Solution courte/i)).toBeInTheDocument();

    // Bascule à chaud en mode Pédagogique (CFOP)
    fireEvent.click(screen.getByRole('button', { name: /^Pédagogique$/i }));
    await waitFor(() => {
      expect(screen.getByText(/Mode pédagogique/i)).toBeInTheDocument();
    }, { timeout: 10000 });
    expect(screen.getAllByText('Croix').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('F2L').length).toBeGreaterThanOrEqual(1);

    // Modifier la saisie conserve l'état peint et valide
    fireEvent.click(screen.getByRole('button', { name: /Modifier la saisie/i }));
    expect(screen.getByRole('status')).toHaveTextContent(/valide et résoluble/i);
  });
});
