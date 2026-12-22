// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, act } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter } from 'react-router';
import { I18nextProvider } from 'react-i18next';
import i18n, { i18nReady } from '../../src/i18n/index.js';
import frMessages from '../../src/i18n/fr.js';
import enMessages from '../../src/i18n/en.js';

vi.mock('@getpapillon/papicons', async () => {
  const { papiconsMock } = await import('../helpers/papiconsMock.js');
  return papiconsMock;
});

vi.mock('@react-three/fiber', () => ({
  Canvas: () => <div data-testid="r3f-quiz-canvas" />,
  useFrame: vi.fn(),
  useThree: () => ({ camera: { position: { set: vi.fn() }, lookAt: vi.fn(), updateProjectionMatrix: vi.fn() } })
}));

vi.mock('@react-three/drei', () => ({
  TrackballControls: () => null
}));

vi.mock('../../src/utils/audioSystem', () => ({
  playSolveVictorySound: vi.fn(),
  playSuccessSound: vi.fn(),
  playErrorSound: vi.fn(),
  playCubeTurnSound: vi.fn()
}));

const mockGenerateNeutralCaseScramble = vi.fn(async () => ({ tokens: ['U'] }));
vi.mock('../../src/utils/smartCube/neutralScrambleGenerator', () => ({
  generateNeutralCaseScramble: (...args) => mockGenerateNeutralCaseScramble(...args)
}));

const drillSpies = vi.hoisted(() => ({
  pickNextWeightedDrillCase: null,
  advanceDrillCaseState: null
}));

vi.mock('../../src/utils/smartCube/weaknessDrill', async (importOriginal) => {
  const actual = await importOriginal();
  drillSpies.pickNextWeightedDrillCase = vi.fn(actual.pickNextWeightedDrillCase);
  drillSpies.advanceDrillCaseState = vi.fn(actual.advanceDrillCaseState);
  return {
    ...actual,
    pickNextWeightedDrillCase: drillSpies.pickNextWeightedDrillCase,
    advanceDrillCaseState: drillSpies.advanceDrillCaseState
  };
});

import { MethodeCFOP3x3 } from '../../src/components/algos/MethodeCFOP3x3.jsx';
import { SmartCubeQuizPage } from '../../src/pages/SmartCubeQuizPage.jsx';
import { useAlgoStatsStore } from '../../src/store/useAlgoStatsStore.js';
import { useSmartCubeStore } from '../../src/store/useSmartCubeStore.js';
import { smartCubeDriver } from '../../src/utils/smartCube/smartCubeDriverManager.js';

function makeAttempt(caseId, durationMs, extra = {}) {
  return {
    id: extra.id || `${caseId}_${durationMs}_${Math.random().toString(36).slice(2, 7)}`,
    caseId,
    category: caseId.startsWith('pll') ? 'PLL' : 'OLL',
    origin: extra.origin || 'quiz',
    timestamp: extra.timestamp || 1700000000000,
    durationMs,
    recognitionMs: extra.recognitionMs ?? Math.round(durationMs * 0.25),
    executionMs: extra.executionMs ?? Math.round(durationMs * 0.75),
    moves: extra.moves ?? 10,
    tps: extra.tps ?? 6
  };
}

describe('Weakness Drill Quiz & CFOP integration (R2 + R4)', () => {
  let initialAlgoState;
  let initialSmartCubeState;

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
    mockGenerateNeutralCaseScramble.mockClear();
    mockGenerateNeutralCaseScramble.mockImplementation(async () => ({ tokens: ['U'] }));
    drillSpies.pickNextWeightedDrillCase?.mockClear();
    drillSpies.advanceDrillCaseState?.mockClear();

    initialAlgoState = {
      statsByCase: useAlgoStatsStore.getState().statsByCase,
      isHydrated: useAlgoStatsStore.getState().isHydrated,
      hydrate: useAlgoStatsStore.getState().hydrate,
      recordAttempt: useAlgoStatsStore.getState().recordAttempt
    };
    initialSmartCubeState = {
      connectionStatus: useSmartCubeStore.getState().connectionStatus,
      isMacModalOpen: useSmartCubeStore.getState().isMacModalOpen,
      macAddress: useSmartCubeStore.getState().macAddress,
      connect: useSmartCubeStore.getState().connect,
      disconnect: useSmartCubeStore.getState().disconnect,
      openMacModal: useSmartCubeStore.getState().openMacModal
    };

    useAlgoStatsStore.setState({
      statsByCase: {},
      isHydrated: true
    });
    useSmartCubeStore.setState({
      connectionStatus: 'disconnected',
      isMacModalOpen: false,
      macAddress: null,
      errorMessage: null
    });
    smartCubeDriver.setSelectedBrand('auto');
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    useAlgoStatsStore.setState(initialAlgoState);
    useSmartCubeStore.setState(initialSmartCubeState);
  });

  it('MethodeCFOP3x3 expose un lien direct dans .trainer-topbar-actions avec catégorie contextuelle OLL/PLL', () => {
    const onSectionChange = vi.fn();
    const { container, rerender } = render(
      <MemoryRouter>
        <I18nextProvider i18n={i18n}>
          <MethodeCFOP3x3 activeSection="F2L" onSectionChange={onSectionChange} />
        </I18nextProvider>
      </MemoryRouter>
    );

    const actions = container.querySelector('.trainer-topbar-actions');
    expect(actions).not.toBeNull();
    let drillLink = actions.querySelector('a[href*="mode=weakness-drill"]');
    expect(drillLink).not.toBeNull();
    expect(drillLink.getAttribute('href')).toBe('/play/smart-cube/quiz/?mode=weakness-drill');

    rerender(
      <MemoryRouter>
        <I18nextProvider i18n={i18n}>
          <MethodeCFOP3x3 activeSection="OLL" onSectionChange={onSectionChange} />
        </I18nextProvider>
      </MemoryRouter>
    );
    drillLink = container.querySelector('.trainer-topbar-actions a[href*="mode=weakness-drill"]');
    expect(drillLink.getAttribute('href')).toBe('/play/smart-cube/quiz/?mode=weakness-drill&category=OLL');

    rerender(
      <MemoryRouter>
        <I18nextProvider i18n={i18n}>
          <MethodeCFOP3x3 activeSection="2-LOOK PLL" onSectionChange={onSectionChange} />
        </I18nextProvider>
      </MemoryRouter>
    );
    drillLink = container.querySelector('.trainer-topbar-actions a[href*="mode=weakness-drill"]');
    expect(drillLink.getAttribute('href')).toBe('/play/smart-cube/quiz/?mode=weakness-drill&category=PLL');
  });

  it('SmartCubeQuizPage désactive le drill si 0 cas classés, puis affiche 1..4 ou 5..10 cas avec métriques', async () => {
    const { rerender } = render(
      <MemoryRouter initialEntries={['/play/smart-cube/quiz/']}>
        <I18nextProvider i18n={i18n}>
          <SmartCubeQuizPage />
        </I18nextProvider>
      </MemoryRouter>
    );

    const emptyBtn = await screen.findByRole('button', { name: /Drill points faibles/i });
    expect(emptyBtn).toBeDisabled();
    expect(await screen.findByText(/Aucune statistique OLL\/PLL enregistrée/i)).toBeInTheDocument();

    // Cas 1..4 : 2 cas enregistrés
    act(() => {
      useAlgoStatsStore.setState({
        statsByCase: {
          pll_t: [makeAttempt('pll_t', 1800, { tps: 7.5 })],
          pll_y: [
            makeAttempt('pll_y', 2200, { recognitionMs: 800, executionMs: 1400, tps: 4.5 }),
            makeAttempt('pll_y', 3400, { recognitionMs: 1000, executionMs: 2400, tps: 3.5 })
          ]
        }
      });
    });

    rerender(
      <MemoryRouter initialEntries={['/play/smart-cube/quiz/']}>
        <I18nextProvider i18n={i18n}>
          <SmartCubeQuizPage />
        </I18nextProvider>
      </MemoryRouter>
    );

    const fewBtn = await screen.findByRole('button', { name: /Drill points faibles \(2 cas\)/i });
    expect(fewBtn).toBeEnabled();
    const list = screen.getByRole('list', { name: /Cas ciblés/i });
    expect(list.querySelectorAll('li')).toHaveLength(2);
    expect(list).toHaveTextContent(/±/);
    expect(list).toHaveTextContent(/TPS/);
    expect(list).toHaveTextContent(/Score/i);

    // Cas >= 5 : 11 cas enregistrés -> borne 5..10 (8 par défaut)
    const richStats = {};
    const ids = [
      'pll_t', 'pll_y', 'pll_ua', 'pll_ub', 'pll_z', 'pll_h',
      'foll_21', 'foll_22', 'foll_23', 'foll_24', 'foll_25'
    ];
    ids.forEach((id, idx) => {
      richStats[id] = [makeAttempt(id, 1400 + idx * 350)];
    });
    act(() => {
      useAlgoStatsStore.setState({ statsByCase: richStats });
    });

    const richBtn = await screen.findByRole('button', { name: /Drill points faibles \(8 cas\)/i });
    expect(richBtn).toBeEnabled();
    expect(screen.getByRole('list', { name: /Cas ciblés/i }).querySelectorAll('li')).toHaveLength(8);
  });

  it('attend hydrateAlgoStats() / isHydrated avant de résoudre ?mode=weakness-drill&category=OLL', async () => {
    let resolveHydrate;
    const hydratePromise = new Promise((resolve) => {
      resolveHydrate = resolve;
    });

    const hydrateSpy = vi.fn(async () => {
      await hydratePromise;
      const loaded = {
        pll_t: [makeAttempt('pll_t', 5000)],
        foll_21: [makeAttempt('foll_21', 3500)]
      };
      useAlgoStatsStore.setState({ statsByCase: loaded, isHydrated: true });
      return loaded;
    });

    useAlgoStatsStore.setState({
      statsByCase: {},
      isHydrated: false,
      hydrate: hydrateSpy
    });

    render(
      <MemoryRouter initialEntries={['/play/smart-cube/quiz/?mode=weakness-drill&category=OLL']}>
        <I18nextProvider i18n={i18n}>
          <SmartCubeQuizPage />
        </I18nextProvider>
      </MemoryRouter>
    );

    expect(hydrateSpy).toHaveBeenCalled();
    // Tant que l'hydratation n'est pas terminée, aucun scramble de drill ne doit démarrer
    expect(mockGenerateNeutralCaseScramble).not.toHaveBeenCalled();

    await act(async () => {
      resolveHydrate();
      await hydratePromise;
    });

    await waitFor(() => {
      expect(mockGenerateNeutralCaseScramble).toHaveBeenCalledTimes(1);
    });
    // Seul le cas OLL (foll_21) doit être lancé malgré pll_t plus lent
    expect(mockGenerateNeutralCaseScramble.mock.calls[0][0].id).toBe('foll_21');
    expect(screen.getByText(/Drill \(1 cas\)/i)).toBeInTheDocument();
  });

  it('enchaîne les cas en répétition espacée via pickNextWeightedDrillCase et advanceDrillCaseState', async () => {
    const recordSpy = vi.fn();

    useAlgoStatsStore.setState({
      isHydrated: true,
      statsByCase: {
        pll_y: [makeAttempt('pll_y', 3600)],
        pll_t: [makeAttempt('pll_t', 2100)]
      },
      recordAttempt: recordSpy
    });

    render(
      <MemoryRouter initialEntries={['/play/smart-cube/quiz/']}>
        <I18nextProvider i18n={i18n}>
          <SmartCubeQuizPage />
        </I18nextProvider>
      </MemoryRouter>
    );

    const drillBtn = await screen.findByRole('button', { name: /Drill points faibles \(2 cas\)/i });
    await act(async () => {
      fireEvent.click(drillBtn);
    });

    await waitFor(() => {
      expect(drillSpies.pickNextWeightedDrillCase).toHaveBeenCalledTimes(1);
      expect(screen.getByRole('button', { name: /Ignorer le mélange/i })).toBeInTheDocument();
    });

    // Compléter le 1er cas via mouvements physiques via smartCubeDriver
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Ignorer le mélange/i }));
    });
    await act(async () => {
      // D' physique -> U' logique (annule le scramble ['U'])
      smartCubeDriver._emitMove({ move: "D'", serial: 1 });
    });

    await waitFor(() => {
      expect(drillSpies.advanceDrillCaseState).toHaveBeenCalledTimes(1);
      expect(recordSpy).toHaveBeenCalledWith(expect.objectContaining({ origin: 'quiz' }));
      expect(screen.getByRole('button', { name: /Cas suivant/i })).toBeInTheDocument();
    });

    const firstCaseId = drillSpies.advanceDrillCaseState.mock.calls[0][1];
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Cas suivant/i }));
    });

    await waitFor(() => {
      expect(drillSpies.pickNextWeightedDrillCase).toHaveBeenCalledTimes(2);
    });
    // Le 2e appel exclut le 1er cas résolu (lastCaseId)
    expect(drillSpies.pickNextWeightedDrillCase.mock.calls[1][2]).toBe(firstCaseId);
  });

  it('R4: câble smartCubeDriver + sélecteur de marque sans garde préventive !loadCachedMac()', async () => {
    const subscribeSpy = vi.spyOn(smartCubeDriver, 'subscribeMove');
    const connectSpy = vi.fn(async () => null);
    const openMacModalSpy = vi.fn();

    useSmartCubeStore.setState({
      macAddress: null,
      isMacModalOpen: false,
      connect: connectSpy,
      openMacModal: openMacModalSpy
    });

    render(
      <MemoryRouter initialEntries={['/play/smart-cube/quiz/']}>
        <I18nextProvider i18n={i18n}>
          <SmartCubeQuizPage />
        </I18nextProvider>
      </MemoryRouter>
    );

    await act(async () => {});
    expect(subscribeSpy).toHaveBeenCalledWith(expect.any(Function), { exclusive: true });

    const brandSelect = screen.getByRole('combobox', { name: /Marque du cube/i });
    const optionValues = Array.from(brandSelect.options).map((o) => o.value);
    expect(optionValues).toEqual(['auto', 'gan', 'gocube', 'qiyi', 'moyu']);

    fireEvent.change(brandSelect, { target: { value: 'gocube' } });
    expect(smartCubeDriver.selectedBrand).toBe('gocube');

    const connectBtn = screen.getByRole('button', { name: /Connecter/i });
    await act(async () => {
      fireEvent.click(connectBtn);
    });

    expect(openMacModalSpy).not.toHaveBeenCalled();
    expect(connectSpy).toHaveBeenCalledWith(
      null,
      null,
      expect.objectContaining({ autoStartScramble: false, brand: 'gocube' })
    );
  });
});
