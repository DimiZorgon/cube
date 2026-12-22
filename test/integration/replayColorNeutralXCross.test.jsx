// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter, Routes, Route } from 'react-router';
import { I18nextProvider } from 'react-i18next';
import i18n, { i18nReady } from '../../src/i18n/index.js';
import frMessages from '../../src/i18n/fr.js';
import enMessages from '../../src/i18n/en.js';

const mockSolveOptimalCrossInWorker = vi.fn();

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

vi.mock('../../src/utils/smartCube/optimalCrossClient.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    solveOptimalCrossInWorker: (...args) => mockSolveOptimalCrossInWorker(...args),
  };
});

import { OptimalCrossPlayer } from '../../src/components/SmartCube/OptimalCrossPlayer.jsx';
import { SmartCubeReplayPage } from '../../src/pages/SmartCubeReplayPage.jsx';
import { DailyCrossView } from '../../src/components/Daily/DailyCrossView.jsx';
import { useSmartCubeStore } from '../../src/store/useSmartCubeStore.js';
import { useCubeStore } from '../../src/store/useCubeStore.js';
import { useDailyHistoryStore } from '../../src/store/useDailyHistoryStore.js';

describe('Intégration Replay Color-Neutral (6 faces) & X-Cross', () => {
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
    mockSolveOptimalCrossInWorker.mockReset();
    useCubeStore.getState().initCube(3);
    useDailyHistoryStore.setState({ historyByDate: {}, isHydrated: true });
    useSmartCubeStore.setState({
      sessionSolves: [],
      isHistoryHydrated: true,
    });
  });

  afterEach(() => {
    cleanup();
  });

  describe('OptimalCrossPlayer', () => {
    it('n affiche pas les contrôles Color-Neutral/X-Cross sans props dédiées (compatibilité DailyCrossView)', () => {
      render(
        <I18nextProvider i18n={i18n}>
          <OptimalCrossPlayer
            scramble="R F2"
            userCrossMovesCount={3}
            optimalCross={{ moves: ['F2', "R'"], moveCount: 2, face: 'U' }}
          />
        </I18nextProvider>
      );

      expect(screen.getByText('Croix blanche optimale')).toBeInTheDocument();
      expect(screen.queryByRole('group', { name: 'Face de croix' })).not.toBeInTheDocument();
      expect(screen.queryByRole('group', { name: 'Mode de croix' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'CN (6)' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /X-Cross/i })).not.toBeInTheDocument();
    });

    it('affiche le sélecteur 6 faces + CN (6), le toggle X-Cross, le badge de face, le badge de slot et l état found: false', () => {
      const onSelectFace = vi.fn();
      const onSelectMode = vi.fn();

      const { rerender } = render(
        <I18nextProvider i18n={i18n}>
          <OptimalCrossPlayer
            scramble="R U R' F' U' F"
            userCrossMovesCount={6}
            optimalCross={{
              mode: 'xcross',
              found: true,
              face: 'D',
              slot: 'FR',
              moves: ['F', 'U', "R'"],
              moveCount: 3,
              maxDepth: 9,
            }}
            enableColorNeutral={true}
            selectedFace="all"
            onSelectFace={onSelectFace}
            crossMode="xcross"
            onSelectMode={onSelectMode}
          />
        </I18nextProvider>
      );

      const faceGroup = screen.getByRole('group', { name: 'Face de croix' });
      expect(within(faceGroup).getByRole('button', { name: 'CN (6)' })).toHaveAttribute('aria-pressed', 'true');
      for (const face of ['U', 'D', 'F', 'B', 'R', 'L']) {
        expect(within(faceGroup).getByRole('button', { name: face })).toBeInTheDocument();
      }

      const modeGroup = screen.getByRole('group', { name: 'Mode de croix' });
      expect(within(modeGroup).getByRole('button', { name: 'Cross' })).toHaveAttribute('aria-pressed', 'false');
      expect(within(modeGroup).getByRole('button', { name: 'X-Cross (≤ 9)' })).toHaveAttribute('aria-pressed', 'true');

      expect(screen.getByText('Face D')).toBeInTheDocument();
      expect(screen.getByText('Slot FR')).toBeInTheDocument();
      expect(screen.getByText(/Optimale : 3/)).toBeInTheDocument();

      fireEvent.click(within(faceGroup).getByRole('button', { name: 'R' }));
      expect(onSelectFace).toHaveBeenCalledWith('R');

      fireEvent.click(within(modeGroup).getByRole('button', { name: 'Cross' }));
      expect(onSelectMode).toHaveBeenCalledWith('cross');

      // Cas X-Cross introuvable en <= 9 HTM (found: false)
      rerender(
        <I18nextProvider i18n={i18n}>
          <OptimalCrossPlayer
            scramble="R U2 F' L D2 B2"
            userCrossMovesCount={6}
            optimalCross={{
              mode: 'xcross',
              found: false,
              face: null,
              slot: null,
              moves: [],
              moveCount: null,
              maxDepth: 9,
            }}
            enableColorNeutral={true}
            selectedFace="all"
            onSelectFace={onSelectFace}
            crossMode="xcross"
            onSelectMode={onSelectMode}
          />
        </I18nextProvider>
      );

      expect(screen.getByRole('status')).toHaveTextContent('Aucune X-Cross trouvée en ≤ 9 HTM.');
      expect(screen.queryByText(/Optimale : 0/)).not.toBeInTheDocument();
    });
  });

  describe('SmartCubeReplayPage — CN 6 faces, X-Cross et clé de cache', () => {
    it('ne court-circuite pas sur solve.analysis.optimalCross et met en cache par (solveKey:mode:face)', async () => {
      const scramble = "R U R' F' U' F";
      const solve = {
        id: 'solve-cn-1',
        solveNumber: 42,
        timestamp: 1700000000000,
        elapsedMs: 11420,
        penalty: 'none',
        scramble,
        crossFace: 'U',
        moveTimings: [
          { move: 'F', relMs: 200, stepTime: 200 },
          { move: 'U', relMs: 450, stepTime: 250 },
          { move: 'R', relMs: 800, stepTime: 350 },
        ],
        splits: {
          cross: { durationMs: 1500, splitMs: 1500, moves: 5, skipped: false, recognitionMs: 0, executionMs: 1500 },
          f2l: { durationMs: 5000, splitMs: 6500, moves: 20, skipped: false, recognitionMs: 800, executionMs: 4200 },
          oll: { durationMs: 2200, splitMs: 8700, moves: 10, skipped: false, recognitionMs: 400, executionMs: 1800 },
          pll: { durationMs: 2720, splitMs: 11420, moves: 12, skipped: false, recognitionMs: 500, executionMs: 2220 },
        },
        analysis: {
          optimalCross: {
            moves: ['F', "R'", 'U2'],
            moveCount: 3,
            face: 'U',
          },
        },
      };

      useSmartCubeStore.setState({ sessionSolves: [solve], isHistoryHydrated: true });

      mockSolveOptimalCrossInWorker.mockImplementation(async (_scr, face, opts) => {
        if (opts?.mode === 'xcross' && face === 'all') {
          return {
            mode: 'xcross',
            found: true,
            face: 'D',
            slot: 'FR',
            moves: ['D', 'R', "U'"],
            moveCount: 3,
            maxDepth: 9,
          };
        }
        if (opts?.mode === 'xcross' && face === 'F') {
          return {
            mode: 'xcross',
            found: false,
            face: 'F',
            slot: null,
            moves: [],
            moveCount: null,
            maxDepth: 9,
          };
        }
        if (face === 'all') {
          return { face: 'R', moves: ['R2'], moveCount: 1 };
        }
        if (face === 'D') {
          return { face: 'D', moves: ['D', "L'"], moveCount: 2 };
        }
        return { face, moves: ['U'], moveCount: 1 };
      });

      render(
        <I18nextProvider i18n={i18n}>
          <MemoryRouter initialEntries={['/smart-cube/replay/42/']}>
            <Routes>
              <Route path="/smart-cube/replay/:solveNum/*" element={<SmartCubeReplayPage />} />
            </Routes>
          </MemoryRouter>
        </I18nextProvider>
      );

      // L'état initial (cross:U) est pré-rempli depuis solve.analysis.optimalCross sans appel worker
      await waitFor(() => {
        expect(screen.getByText(/Optimale : 3/)).toBeInTheDocument();
      });
      expect(mockSolveOptimalCrossInWorker).not.toHaveBeenCalled();

      const faceGroup = screen.getByRole('group', { name: 'Face de croix' });
      const modeGroup = screen.getByRole('group', { name: 'Mode de croix' });

      // Sélectionner CN (6) -> doit appeler le worker avec face='all', mode='cross', maxDepth=9
      fireEvent.click(within(faceGroup).getByRole('button', { name: 'CN (6)' }));
      await waitFor(() => {
        expect(mockSolveOptimalCrossInWorker).toHaveBeenCalledWith(scramble, 'all', { mode: 'cross', maxDepth: 9 });
        expect(screen.getByText('Face R')).toBeInTheDocument();
        expect(screen.getByText(/Optimale : 1/)).toBeInTheDocument();
      });

      // Sélectionner D -> doit appeler le worker avec face='D'
      fireEvent.click(within(faceGroup).getByRole('button', { name: 'D' }));
      await waitFor(() => {
        expect(mockSolveOptimalCrossInWorker).toHaveBeenCalledWith(scramble, 'D', { mode: 'cross', maxDepth: 9 });
        expect(screen.getByText('Face D')).toBeInTheDocument();
        expect(screen.getByText(/Optimale : 2/)).toBeInTheDocument();
      });

      // Revenir à CN (6) -> hit cache (aucun nouvel appel worker)
      const callsBeforeCacheHit = mockSolveOptimalCrossInWorker.mock.calls.length;
      fireEvent.click(within(faceGroup).getByRole('button', { name: 'CN (6)' }));
      await waitFor(() => {
        expect(screen.getByText('Face R')).toBeInTheDocument();
      });
      expect(mockSolveOptimalCrossInWorker).toHaveBeenCalledTimes(callsBeforeCacheHit);

      // Passer en mode X-Cross (<= 9) sur CN (6) -> appelle le worker avec mode='xcross'
      fireEvent.click(within(modeGroup).getByRole('button', { name: 'X-Cross (≤ 9)' }));
      await waitFor(() => {
        expect(mockSolveOptimalCrossInWorker).toHaveBeenCalledWith(scramble, 'all', { mode: 'xcross', maxDepth: 9 });
        expect(screen.getByText('Face D')).toBeInTheDocument();
        expect(screen.getByText('Slot FR')).toBeInTheDocument();
      });

      // Passer en face F en mode X-Cross -> found: false affiche le message propre
      fireEvent.click(within(faceGroup).getByRole('button', { name: 'F' }));
      await waitFor(() => {
        expect(mockSolveOptimalCrossInWorker).toHaveBeenCalledWith(scramble, 'F', { mode: 'xcross', maxDepth: 9 });
        expect(screen.getByRole('status')).toHaveTextContent('Aucune X-Cross trouvée en ≤ 9 HTM.');
      });
    });
  });

  describe('DailyCrossView — verrouillé sur la croix blanche U', () => {
    it('n expose aucun sélecteur Color-Neutral ni toggle X-Cross', () => {
      const challenge = {
        dateKey: '2026-12-22',
        mode: 'cross',
        scramble: 'R F2',
        moves: ['R', 'F2'],
        optimalCross: { moves: ['F2', "R'"], moveCount: 2, face: 'U' },
      };

      render(
        <I18nextProvider i18n={i18n}>
          <MemoryRouter>
            <DailyCrossView
              dateKey="2026-12-22"
              challenge={challenge}
              dayRecord={{
                cross: { bestTimeMs: 2200, bestMoveCount: 3, optimalMoveCount: 2, attemptsCount: 1 },
              }}
            />
          </MemoryRouter>
        </I18nextProvider>
      );

      expect(screen.getByText('Croix blanche optimale')).toBeInTheDocument();
      expect(screen.queryByRole('group', { name: 'Face de croix' })).not.toBeInTheDocument();
      expect(screen.queryByRole('group', { name: 'Mode de croix' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'CN (6)' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /X-Cross/i })).not.toBeInTheDocument();
    });
  });
});
