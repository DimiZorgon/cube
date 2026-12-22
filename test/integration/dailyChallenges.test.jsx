// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter, Routes, Route } from 'react-router';
import { I18nextProvider } from 'react-i18next';
import i18n, { i18nReady } from '../../src/i18n/index.js';
import frMessages from '../../src/i18n/fr.js';
import enMessages from '../../src/i18n/en.js';

const mockGenerateAll = vi.fn();
const mockGenerateMode = vi.fn();
const mockSolveOptimalCross = vi.fn();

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

vi.mock('../../src/utils/daily/dailyChallengeClient.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    generateDailyChallengesInWorker: (...args) => mockGenerateAll(...args),
    generateDailyModeInWorker: (...args) => mockGenerateMode(...args),
  };
});

vi.mock('../../src/utils/smartCube/optimalCrossClient.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    solveOptimalCrossInWorker: (...args) => mockSolveOptimalCross(...args),
  };
});

import { DailyMenuPage } from '../../src/pages/DailyMenuPage.jsx';
import { DailyChallengePage } from '../../src/pages/DailyChallengePage.jsx';
import { DailyScrambleView } from '../../src/components/Daily/DailyScrambleView.jsx';
import { DailyCrossView } from '../../src/components/Daily/DailyCrossView.jsx';
import { DailyFewestView } from '../../src/components/Daily/DailyFewestView.jsx';
import { useCubeStore } from '../../src/store/useCubeStore.js';
import { useDailyHistoryStore } from '../../src/store/useDailyHistoryStore.js';
import { useSmartCubeStore } from '../../src/store/useSmartCubeStore.js';
import { formatLocalDateKey, shiftDateKey } from '../../src/utils/daily/dailyDate.js';

function resetStores() {
  useCubeStore.getState().initCube(3);
  useDailyHistoryStore.setState({ historyByDate: {}, isHydrated: true });
  const smart = useSmartCubeStore.getState();
  smart.resetTargetPhase?.();
  smart.cancelPendingScramble?.();
  useSmartCubeStore.setState({
    connectionStatus: 'disconnected',
    timerStatus: 'idle',
    targetPhase: 'full',
    sessionSolves: [],
    moveHistory: [],
    moveCount: 0,
    elapsedMs: 0,
    scramble: '',
    scrambleMoves: [],
    scrambleIndex: 0,
    scrambleSubStep: 0,
    scrambleError: null,
  });
}

describe('Intégration Défis Daily (Menu, Scramble, Cross, Less Than X Moves)', () => {
  const todayKey = formatLocalDateKey();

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
    mockGenerateAll.mockReset();
    mockGenerateMode.mockReset();
    mockSolveOptimalCross.mockReset();
    resetStores();
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanup();
  });

  describe('DailyMenuPage & Calendrier/Streak', () => {
    it('affiche les stats de streak, le calendrier et les 3 cartes, et valide la journée dès >= 1 défi complété', async () => {
      const yesterdayKey = shiftDateKey(todayKey, -1);
      useDailyHistoryStore.setState({
        historyByDate: {
          [yesterdayKey]: {
            date: yesterdayKey,
            cross: { bestTimeMs: 3200, bestMoveCount: 5, optimalMoveCount: 4, attemptsCount: 1, source: 'virtual', completedAt: 1000 }
          }
        },
        isHydrated: true
      });

      mockGenerateAll.mockResolvedValueOnce({
        dateKey: todayKey,
        scramble: { dateKey: todayKey, mode: 'scramble', scramble: "R U R' U'", moves: ['R', 'U', "R'", "U'"], moveCount: 4 },
        cross: { dateKey: todayKey, mode: 'cross', scramble: 'R F2', moves: ['R', 'F2'], optimalCross: { moves: ['F2', "R'"], moveCount: 2, face: 'U' } },
        fewest: { dateKey: todayKey, mode: 'fewest', scramble: 'SECRET_XYZ', moves: ['U', 'R', 'F'], targetMoves: 4 }
      });

      const { container } = render(
        <I18nextProvider i18n={i18n}>
          <MemoryRouter initialEntries={['/play/daily/']}>
            <Routes>
              <Route path="/play/daily/*" element={<DailyMenuPage />} />
            </Routes>
          </MemoryRouter>
        </I18nextProvider>
      );

      await waitFor(() => {
        expect(mockGenerateAll).toHaveBeenCalledWith(todayKey);
      });

      // Les 3 cartes Daily sont rendues
      expect(screen.getByRole('heading', { name: 'Daily Scramble' })).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Daily Cross' })).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Daily Less Than X Moves' })).toBeInTheDocument();

      // Le scramble caché de Fewest n'est jamais exposé sur le menu
      expect(container.textContent).not.toContain('SECRET_XYZ');

      // Avant complétion aujourd'hui : streak actuelle = 1j (hier validé), aujourd'hui non validé
      const todayCellBefore = container.querySelector(`button.daily-day-cell[data-date="${todayKey}"]`);
      expect(todayCellBefore).toHaveAttribute('data-completed', 'false');
      expect(screen.getByText('Série actuelle').parentElement).toHaveTextContent('1j');

      // Compléter 1 seul défi (cross) valide la journée dans le calendrier et passe le streak à 2j
      act(() => {
        useDailyHistoryStore.getState().recordCrossAttempt(todayKey, {
          timeMs: 2450,
          moveCount: 4,
          optimalMoveCount: 2,
          source: 'virtual',
          completedAt: 2000
        });
      });

      await waitFor(() => {
        const todayCellAfter = container.querySelector(`button.daily-day-cell[data-date="${todayKey}"]`);
        expect(todayCellAfter).toHaveAttribute('data-completed', 'true');
        expect(screen.getByText('Série actuelle').parentElement).toHaveTextContent('2j');
        expect(screen.getByText('Jours validés').parentElement).toHaveTextContent('2');
      });
    });

    it('route /play/daily/:mode affiche NotFoundPage pour un mode invalide', () => {
      render(
        <I18nextProvider i18n={i18n}>
          <MemoryRouter initialEntries={['/play/daily/invalid/']}>
            <Routes>
              <Route path="/play/daily/:mode/*" element={<DailyChallengePage />} />
            </Routes>
          </MemoryRouter>
        </I18nextProvider>
      );

      expect(screen.getByText('Page introuvable')).toBeInTheDocument();
    });

    it('route /play/daily/fewest/ charge le défi asynchrone via worker sans exposer le scramble', async () => {
      mockGenerateMode.mockResolvedValueOnce({
        dateKey: todayKey,
        mode: 'fewest',
        scramble: 'HIDDEN_MOVES_999',
        moves: ['U', 'R', 'F'],
        targetMoves: 3
      });

      const { container } = render(
        <I18nextProvider i18n={i18n}>
          <MemoryRouter initialEntries={['/play/daily/fewest/']}>
            <Routes>
              <Route path="/play/daily/:mode/*" element={<DailyChallengePage />} />
            </Routes>
          </MemoryRouter>
        </I18nextProvider>
      );

      await waitFor(() => {
        expect(mockGenerateMode).toHaveBeenCalledWith(todayKey, 'fewest');
        expect(screen.getByText('Objectif ≤ 3 coups')).toBeInTheDocument();
      });

      expect(container.textContent).not.toContain('HIDDEN_MOVES_999');
    });
  });

  describe('DailyScrambleView (Timer + Smart-Cube)', () => {
    it('affiche le scramble + patron 2D, distingue firstAttempt / bestAttempt / attemptsCount et gère +2/DNF', () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(2026, 11, 22, 12, 0, 0));

      const challenge = {
        dateKey: todayKey,
        mode: 'scramble',
        scramble: "R U R' U'",
        moves: ['R', 'U', "R'", "U'"],
        moveCount: 4
      };

      function Harness() {
        const dayRecord = useDailyHistoryStore(s => s.historyByDate[todayKey] || null);
        return <DailyScrambleView dateKey={todayKey} challenge={challenge} dayRecord={dayRecord} />;
      }

      const { container } = render(
        <I18nextProvider i18n={i18n}>
          <MemoryRouter>
            <Harness />
          </MemoryRouter>
        </I18nextProvider>
      );

      expect(screen.getByText("R U R' U'")).toBeInTheDocument();
      expect(container.querySelector('svg[role="img"]')).toBeInTheDocument();

      // 1er essai : ~2000ms
      act(() => {
        fireEvent.keyDown(window, { code: 'Space' });
        vi.advanceTimersByTime(350);
        fireEvent.keyUp(window, { code: 'Space' });
        vi.advanceTimersByTime(2000);
        fireEvent.keyDown(window, { code: 'Space' });
        fireEvent.keyUp(window, { code: 'Space' });
      });

      let scrambleRecord = useDailyHistoryStore.getState().historyByDate[todayKey]?.scramble;
      expect(scrambleRecord.attemptsCount).toBe(1);
      expect(scrambleRecord.firstAttempt.timeMs).toBeGreaterThanOrEqual(1900);
      expect(scrambleRecord.bestAttempt.timestamp).toBe(scrambleRecord.firstAttempt.timestamp);

      // Bascule +2 puis retour à none, puis DNF puis retour à none
      fireEvent.click(screen.getByRole('button', { name: '+2' }));
      expect(useDailyHistoryStore.getState().historyByDate[todayKey].scramble.firstAttempt.penalty).toBe('+2');

      fireEvent.click(screen.getByRole('button', { name: 'DNF' }));
      expect(useDailyHistoryStore.getState().historyByDate[todayKey].scramble.firstAttempt.penalty).toBe('dnf');

      fireEvent.click(screen.getByRole('button', { name: 'DNF' }));
      expect(useDailyHistoryStore.getState().historyByDate[todayKey].scramble.firstAttempt.penalty).toBe('none');

      // 2e essai plus rapide (~1000ms) -> firstAttempt inchangé, bestAttempt mis à jour
      fireEvent.click(screen.getByRole('button', { name: 'Nouvel essai' }));
      act(() => {
        fireEvent.keyDown(window, { code: 'Space' });
        vi.advanceTimersByTime(350);
        fireEvent.keyUp(window, { code: 'Space' });
        vi.advanceTimersByTime(1000);
        fireEvent.keyDown(window, { code: 'Space' });
        fireEvent.keyUp(window, { code: 'Space' });
      });

      scrambleRecord = useDailyHistoryStore.getState().historyByDate[todayKey]?.scramble;
      expect(scrambleRecord.attemptsCount).toBe(2);
      expect(scrambleRecord.firstAttempt.timeMs).toBeGreaterThan(scrambleRecord.bestAttempt.timeMs);
      expect(scrambleRecord.bestAttempt.timeMs).toBeLessThan(1300);
    });

    it('monte le mode Smart-Cube sans enregistrer un timerStatus=solved préexistant puis enregistre l analyse complète', async () => {
      // État résiduel préexistant provenant d'une autre page SmartCube
      useSmartCubeStore.setState({
        timerStatus: 'solved',
        elapsedMs: 9999,
        sessionSolves: [{
          id: 'stale-solve',
          solveNumber: 99,
          elapsedMs: 9999,
          penalty: 'none',
          timestamp: Date.now() - 60000,
          moveTimings: []
        }]
      });

      const challenge = {
        dateKey: todayKey,
        mode: 'scramble',
        scramble: 'R U F L',
        moves: ['R', 'U', 'F', 'L'],
        moveCount: 4
      };

      function Harness() {
        const dayRecord = useDailyHistoryStore(s => s.historyByDate[todayKey] || null);
        return <DailyScrambleView dateKey={todayKey} challenge={challenge} dayRecord={dayRecord} />;
      }

      render(
        <I18nextProvider i18n={i18n}>
          <MemoryRouter>
            <Harness />
          </MemoryRouter>
        </I18nextProvider>
      );

      // Passage au mode Smart-Cube : ne doit PAS enregistrer le solve résiduel
      fireEvent.click(screen.getByRole('tab', { name: /Smart-Cube/i }));
      expect(useDailyHistoryStore.getState().historyByDate[todayKey]).toBeUndefined();
      expect(useSmartCubeStore.getState().timerStatus).toBe('scrambling');

      // Passer le mélange guidé -> inspecting
      fireEvent.click(screen.getByRole('button', { name: 'Inspecter' }));
      expect(useSmartCubeStore.getState().timerStatus).toBe('inspecting');

      // Exécuter la résolution inverse exacte : L' F' U' R' (premier coup passe en solving, dernier coup résout)
      const baseTs = Date.now();
      act(() => {
        const st = useSmartCubeStore.getState();
        st.handleIncomingMove("L'", baseTs + 100);
        st.handleIncomingMove("F'", baseTs + 300);
        st.handleIncomingMove("U'", baseTs + 500);
      });
      expect(useSmartCubeStore.getState().timerStatus).toBe('solving');

      act(() => {
        useSmartCubeStore.getState().handleIncomingMove("R'", baseTs + 800);
      });

      await waitFor(() => {
        expect(useSmartCubeStore.getState().timerStatus).toBe('solved');
        const rec = useDailyHistoryStore.getState().historyByDate[todayKey]?.scramble;
        expect(rec).toBeDefined();
        expect(rec.attemptsCount).toBe(1);
        expect(rec.bestAttempt.source).toBe('smart_cube');
        expect(rec.bestAttempt.moveCount).toBe(4);
      });

      // Vérifie le rendu de l'analyse complète CFOP + lien Replay 3D
      expect(screen.getByText('Lookahead & Efficacité')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /Relecture 3D/i })).toBeInTheDocument();
    });
  });

  describe('DailyCrossView (Virtuel 3D face U, HTM & Smart-Cube cross_u)', () => {
    it('compte en HTM sur la face U, résout en Virtuel 3D et affiche OptimalCrossPlayer sans annotation textuelle', async () => {
      mockSolveOptimalCross.mockResolvedValue({
        moves: ['F2', "R'"],
        moveCount: 2,
        face: 'U'
      });

      const challenge = {
        dateKey: todayKey,
        mode: 'cross',
        scramble: 'R F2',
        moves: ['R', 'F2'],
        optimalCross: { moves: ['F2', "R'"], moveCount: 2, face: 'U' }
      };

      function Harness() {
        const dayRecord = useDailyHistoryStore(s => s.historyByDate[todayKey] || null);
        return <DailyCrossView dateKey={todayKey} challenge={challenge} dayRecord={dayRecord} />;
      }

      render(
        <I18nextProvider i18n={i18n}>
          <MemoryRouter>
            <Harness />
          </MemoryRouter>
        </I18nextProvider>
      );

      expect(screen.getByText(/croix blanche sur la face U/i)).toBeInTheDocument();

      // U + U simplifié en U2 = 1 HTM, puis U' + U' revient à 0 HTM
      act(() => {
        fireEvent.keyDown(window, { key: 'u' });
        fireEvent.keyDown(window, { key: 'u' });
      });
      expect(screen.getByText('HTM 1')).toBeInTheDocument();

      act(() => {
        fireEvent.keyDown(window, { key: 'U' });
        fireEvent.keyDown(window, { key: 'U' });
      });
      expect(screen.getByText('HTM 0')).toBeInTheDocument();

      // Résolution de la croix U : F + F (= F2 = 1 HTM) + R' (= 2 HTM)
      act(() => {
        fireEvent.keyDown(window, { key: 'f' });
        fireEvent.keyDown(window, { key: 'f' });
        fireEvent.keyDown(window, { key: 'R' });
      });

      await waitFor(() => {
        expect(screen.getByText('Croix blanche résolue !')).toBeInTheDocument();
      });
      // Réutilise challenge.optimalCross précalculé sans lancer un second worker redondant
      expect(mockSolveOptimalCross).not.toHaveBeenCalled();

      const crossRec = useDailyHistoryStore.getState().historyByDate[todayKey]?.cross;
      expect(crossRec.bestMoveCount).toBe(2);
      expect(crossRec.source).toBe('virtual');

      // OptimalCrossPlayer rendu avec boutons d'étapes F2 et R' uniquement (aucune annotation textuelle)
      expect(screen.getByText('Croix blanche optimale')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'F2' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: "R'" })).toBeInTheDocument();
    });

    it('arrête le mode Smart-Cube sur la croix blanche U (targetPhase: cross_u) sans polluer sessionSolves', async () => {
      mockSolveOptimalCross.mockResolvedValue({
        moves: ["F'"],
        moveCount: 1,
        face: 'U'
      });

      // Scramble "D R F U" : U' F' R' résout la croix blanche U en 3 coups (conforme >= 3) tout en laissant la face D non résolue
      const challenge = {
        dateKey: todayKey,
        mode: 'cross',
        scramble: 'D R F U',
        moves: ['D', 'R', 'F', 'U'],
        optimalCross: { moves: ["U'", "F'", "R'"], moveCount: 3, face: 'U' }
      };

      function Harness() {
        const dayRecord = useDailyHistoryStore(s => s.historyByDate[todayKey] || null);
        return <DailyCrossView dateKey={todayKey} challenge={challenge} dayRecord={dayRecord} />;
      }

      render(
        <I18nextProvider i18n={i18n}>
          <MemoryRouter>
            <Harness />
          </MemoryRouter>
        </I18nextProvider>
      );

      fireEvent.click(screen.getByRole('tab', { name: /Smart-Cube/i }));
      expect(useSmartCubeStore.getState().targetPhase).toBe('cross_u');

      fireEvent.click(screen.getByRole('button', { name: 'Inspecter' }));
      expect(useSmartCubeStore.getState().timerStatus).toBe('inspecting');

      const baseTs = Date.now();
      act(() => {
        const st = useSmartCubeStore.getState();
        st.handleIncomingMove("U'", baseTs + 150);
        st.handleIncomingMove("F'", baseTs + 300);
      });
      expect(useSmartCubeStore.getState().timerStatus).toBe('solving');

      act(() => {
        useSmartCubeStore.getState().handleIncomingMove("R'", baseTs + 450);
      });

      await waitFor(() => {
        expect(useSmartCubeStore.getState().timerStatus).toBe('solved');
        const crossRec = useDailyHistoryStore.getState().historyByDate[todayKey]?.cross;
        expect(crossRec).toBeDefined();
        expect(crossRec.bestMoveCount).toBe(3);
        expect(crossRec.source).toBe('smart_cube');
      });

      // Ne doit pas polluer sessionSolves (réservé aux résolutions complètes)
      expect(useSmartCubeStore.getState().sessionSolves).toEqual([]);
    });
  });

  describe('DailyFewestView (Less Than X Moves)', () => {
    it('masque le scramble du DOM, restaure via Reset et valide <= X vs > X HTM', async () => {
      const challenge = {
        dateKey: todayKey,
        mode: 'fewest',
        scramble: 'U R F',
        moves: ['U', 'R', 'F'],
        targetMoves: 3
      };

      function Harness() {
        const dayRecord = useDailyHistoryStore(s => s.historyByDate[todayKey] || null);
        return <DailyFewestView dateKey={todayKey} challenge={challenge} dayRecord={dayRecord} />;
      }

      const { container } = render(
        <I18nextProvider i18n={i18n}>
          <MemoryRouter>
            <Harness />
          </MemoryRouter>
        </I18nextProvider>
      );

      // Le scramble ne doit JAMAIS apparaître dans le DOM (texte ou attributs)
      expect(container.textContent).not.toContain('U R F');
      expect(container.innerHTML).not.toContain('U R F');
      expect(screen.getByText('Objectif ≤ 3 coups')).toBeInTheDocument();
      expect(useCubeStore.getState().isSolved).toBe(false);

      // Mouvement partiel puis Reset restaure l'état mélangé initial (0 HTM)
      act(() => {
        fireEvent.keyDown(window, { key: 'u' });
      });
      expect(screen.getByText('1 HTM')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /Reset/i }));
      expect(screen.getByText('0 HTM')).toBeInTheDocument();
      expect(useCubeStore.getState().isSolved).toBe(false);

      // Résolution en > 3 HTM : détour U D' U' D (4 HTM) + F' R' U' (3 HTM) = 7 HTM -> solved: false
      act(() => {
        fireEvent.keyDown(window, { key: 'u' });
        fireEvent.keyDown(window, { key: 'd' });
        fireEvent.keyDown(window, { key: 'U' });
        fireEvent.keyDown(window, { key: 'D' });
        fireEvent.keyDown(window, { key: 'F' });
        fireEvent.keyDown(window, { key: 'R' });
        fireEvent.keyDown(window, { key: 'U' });
      });

      await waitFor(() => {
        expect(screen.getByText('Cube résolu en 7 coups HTM')).toBeInTheDocument();
      });
      let fewestRec = useDailyHistoryStore.getState().historyByDate[todayKey]?.fewest;
      expect(fewestRec.solved).toBe(false);
      expect(fewestRec.bestMoveCount).toBe(7);

      // Reset puis résolution optimale en 3 HTM <= 3 -> solved: true
      fireEvent.click(screen.getAllByRole('button', { name: /Reset/i })[0]);
      act(() => {
        fireEvent.keyDown(window, { key: 'F' });
        fireEvent.keyDown(window, { key: 'R' });
        fireEvent.keyDown(window, { key: 'U' });
      });

      await waitFor(() => {
        expect(screen.getByText('Défi réussi !')).toBeInTheDocument();
      });
      fewestRec = useDailyHistoryStore.getState().historyByDate[todayKey]?.fewest;
      expect(fewestRec.solved).toBe(true);
      expect(fewestRec.bestMoveCount).toBe(3);
      expect(fewestRec.attemptsCount).toBe(2);
    });
  });
});
