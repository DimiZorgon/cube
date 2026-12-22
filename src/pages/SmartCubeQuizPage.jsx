// src/pages/SmartCubeQuizPage.jsx
// Quiz d'exécution OLL & PLL au Smart-Cube (/play/smart-cube/quiz/).
// Scrambles neutres générés via Kociemba (cubing/search) depuis un cube résolu.
// Dès que l'état cible est atteint, le chrono démarre immédiatement.
// Arrêt auto : OLL (face U orientée + F2L intact) / PLL (cube 100% résolu).
// Enregistrement automatique dans useAlgoStatsStore avec origin: 'quiz'.
import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { Canvas } from '@react-three/fiber';
import { TrackballControls } from '@react-three/drei';
import {
  Sparkles,
  Filter,
  Check,
  ChevronRight,
  AlertTriangle
} from '@getpapillon/papicons';
import { useTranslation } from 'react-i18next';
import { BackButton } from '../components/BackButton';
import { RubiksCube } from '../components/RubiksCube';
import { CubeLighting } from '../components/CubeLighting';
import { MacAddressModal } from '../components/SmartCube/MacAddressModal';
import { useCubeStore } from '../store/useCubeStore';
import {
  useSmartCubeStore,
  applyMoveTo3D,
  processScrambleTurn
} from '../store/useSmartCubeStore';
import { useLearnedAlgosStore } from '../store/useLearnedAlgosStore';
import { useAlgoStatsStore } from '../store/useAlgoStatsStore';
import {
  smartCubeDriver,
  SMART_CUBE_BRAND_LABELS
} from '../utils/smartCube/smartCubeDriverManager';
import {
  selectWeakDrillCases,
  pickNextWeightedDrillCase,
  advanceDrillCaseState
} from '../utils/smartCube/weaknessDrill';
import { loadCachedMac } from '../utils/smartCube/macAddressUtils';
import { createCaseCubies, mapPhysicalToLogicalAlgoMove } from '../utils/algoParser';
import { CubeStateSimulator, SOLVED_FACELETS } from '../utils/cubeMath';
import { isOLLSolved } from '../utils/smartCube/solvePhaseDetector';
import { isPLLStageCompleted } from '../utils/smartCube/stageCompletion';
import { safeTps } from '../utils/smartCube/wcaStats';
import {
  filterQuizCases,
  getQuizFamilies
} from '../utils/smartCube/quizCaseCatalog';
import { generateNeutralCaseScramble } from '../utils/smartCube/neutralScrambleGenerator';
import { playSolveVictorySound } from '../utils/audioSystem';
import { paths } from '../routes/routeConfig';
import { useSeo } from '../routes/useSeo';

function formatMs(ms) {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) return '0.00';
  return (ms / 1000).toFixed(2);
}

function pickRandom(list, excludeId = null) {
  if (!list || list.length === 0) return null;
  const candidates = list.length > 1 && excludeId
    ? list.filter(c => c.id !== excludeId)
    : list;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

export function SmartCubeQuizPage() {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  useSeo('smartCubeQuiz');

  const controlsRef = useRef(null);

  const connectionStatus = useSmartCubeStore(state => state.connectionStatus);
  const batteryLevel = useSmartCubeStore(state => state.batteryLevel);
  const errorMessage = useSmartCubeStore(state => state.errorMessage);
  const connect = useSmartCubeStore(state => state.connect);
  const disconnect = useSmartCubeStore(state => state.disconnect);
  const storeSelectedBrand = useSmartCubeStore(state => state.selectedBrand);
  const setStoreSelectedBrand = useSmartCubeStore(state => state.setSelectedBrand);
  const activeBrand = useSmartCubeStore(state => state.activeBrand);
  const pendingMacBrand = useSmartCubeStore(state => state.pendingMacBrand);
  const pendingMacDeviceName = useSmartCubeStore(state => state.pendingMacDeviceName);
  const isBluetoothSupported = typeof navigator !== 'undefined' && Boolean(navigator.bluetooth);
  const isMacModalOpen = useSmartCubeStore(state => state.isMacModalOpen);
  const openMacModal = useSmartCubeStore(state => state.openMacModal);
  const closeMacModal = useSmartCubeStore(state => state.closeMacModal);
  const setMacAddress = useSmartCubeStore(state => state.setMacAddress);
  const clearMac = useSmartCubeStore(state => state.clearMac);
  const macAddress = useSmartCubeStore(state => state.macAddress);

  const [localBrand, setLocalBrand] = useState(() => smartCubeDriver.selectedBrand || 'auto');
  const selectedBrand = storeSelectedBrand || localBrand;

  const handleBrandChange = useCallback((nextBrand) => {
    setLocalBrand(nextBrand);
    smartCubeDriver.setSelectedBrand(nextBrand);
    if (typeof setStoreSelectedBrand === 'function') {
      setStoreSelectedBrand(nextBrand);
    }
  }, [setStoreSelectedBrand]);

  const learnedIds = useLearnedAlgosStore(state => state.learnedIds);
  const statsByCase = useAlgoStatsStore(state => state.statsByCase);
  const isAlgoStatsHydrated = useAlgoStatsStore(state => state.isHydrated);
  const hydrateAlgoStats = useAlgoStatsStore(state => state.hydrate);
  const recordAttempt = useAlgoStatsStore(state => state.recordAttempt);
  const [hasHydratedCallSettled, setHasHydratedCallSettled] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setHasHydratedCallSettled(false);
    Promise.resolve(hydrateAlgoStats())
      .catch(() => null)
      .finally(() => {
        if (!cancelled) {
          setHasHydratedCallSettled(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [hydrateAlgoStats]);

  // Filtres
  const [categoryMode, setCategoryMode] = useState('BOTH'); // 'OLL' | 'PLL' | 'BOTH'
  const [preset, setPreset] = useState(null); // null | '2look-oll' | '2look-pll'
  const [masteryFilter, setMasteryFilter] = useState('all'); // 'all' | 'mastered' | 'unmastered'
  const [selectedFamilies, setSelectedFamilies] = useState([]);

  const availableFamilies = useMemo(
    () => getQuizFamilies(preset === '2look-oll' ? 'OLL' : preset === '2look-pll' ? 'PLL' : categoryMode),
    [categoryMode, preset]
  );

  const filteredCases = useMemo(
    () =>
      filterQuizCases({
        categoryMode,
        masteryFilter,
        selectedFamilies,
        preset,
        learnedIds
      }),
    [categoryMode, masteryFilter, selectedFamilies, preset, learnedIds]
  );

  const drillCategoryMode = preset === '2look-oll'
    ? 'OLL'
    : preset === '2look-pll'
    ? 'PLL'
    : categoryMode;

  const weakDrillSelection = useMemo(
    () => selectWeakDrillCases(statsByCase, { categoryMode: drillCategoryMode }),
    [statsByCase, drillCategoryMode]
  );

  // Machine d'états : 'setup' | 'generating' | 'scrambling' | 'solving' | 'completed'
  const [phase, setPhase] = useState('setup');
  const phaseRef = useRef('setup');
  useEffect(() => { phaseRef.current = phase; }, [phase]);

  const [isWeaknessDrill, setIsWeaknessDrill] = useState(false);
  const isWeaknessDrillRef = useRef(false);
  const drillCasesRef = useRef([]);
  const drillStateRef = useRef({ turnCount: 0, cases: {} });
  const [activeDrillCases, setActiveDrillCases] = useState([]);
  const [drillTurnCount, setDrillTurnCount] = useState(0);
  const resolvedUrlDrillRef = useRef(null);

  const [currentCase, setCurrentCase] = useState(null);
  const currentCaseRef = useRef(null);
  useEffect(() => { currentCaseRef.current = currentCase; }, [currentCase]);

  const [scrambleTokens, setScrambleTokens] = useState([]);
  const [scrambleIndex, setScrambleIndex] = useState(0);
  const [scrambleSubStep, setScrambleSubStep] = useState(0);
  const [scrambleError, setScrambleError] = useState(null);
  const [liveMs, setLiveMs] = useState(0);
  const [moveCount, setMoveCount] = useState(0);
  const [lastResult, setLastResult] = useState(null);
  const [sessionTimes, setSessionTimes] = useState([]);
  const [genError, setGenError] = useState(null);

  const simRef = useRef(new CubeStateSimulator(SOLVED_FACELETS));
  const scrambleMovesRef = useRef([]);
  const scrambleIndexRef = useRef(0);
  const scrambleSubStepRef = useRef(0);
  const subStepDirRef = useRef(null);
  const startTimeRef = useRef(0);
  const firstMoveTsRef = useRef(null);
  const movesRef = useRef([]);
  const lastMoveRef = useRef({ serial: null, move: null, ts: 0 });
  const lastCaseIdRef = useRef(null);
  const reqIdRef = useRef(0);

  const toggleFamily = (group) => {
    setPreset(null);
    setSelectedFamilies(prev =>
      prev.includes(group) ? prev.filter(g => g !== group) : [...prev, group]
    );
  };

  const applyPreset = (nextPreset) => {
    setPreset(prev => (prev === nextPreset ? null : nextPreset));
    setSelectedFamilies([]);
    if (nextPreset === '2look-oll') setCategoryMode('OLL');
    if (nextPreset === '2look-pll') setCategoryMode('PLL');
  };

  const launchNextCase = useCallback(async (options = {}) => {
    const useDrill = options.drill ?? isWeaknessDrillRef.current;
    const pool = options.pool ?? (useDrill ? drillCasesRef.current : filteredCases);
    if (!pool || pool.length === 0) return;

    const reqId = ++reqIdRef.current;
    const chosen = useDrill
      ? pickNextWeightedDrillCase(pool, drillStateRef.current, lastCaseIdRef.current)
      : pickRandom(pool, lastCaseIdRef.current);
    if (!chosen) return;
    lastCaseIdRef.current = chosen.id;

    setGenError(null);
    setLastResult(null);
    setCurrentCase(chosen);
    currentCaseRef.current = chosen;
    setPhase('generating');
    phaseRef.current = 'generating';

    try {
      const { tokens } = await generateNeutralCaseScramble(chosen);
      if (reqId !== reqIdRef.current) return;

      simRef.current = new CubeStateSimulator(SOLVED_FACELETS);
      const cubies = createCaseCubies({
        size: 3,
        alg: '',
        setup: '',
        yellowTop: true,
        maskMode: 'full',
        applySetup: false
      });
      try {
        useCubeStore.getState().setCustomCubies(3, cubies);
      } catch {
        // Ignore in non-WebGL tests
      }

      scrambleMovesRef.current = [...tokens];
      scrambleIndexRef.current = 0;
      scrambleSubStepRef.current = 0;
      subStepDirRef.current = null;
      movesRef.current = [];
      startTimeRef.current = 0;
      firstMoveTsRef.current = null;

      setScrambleTokens([...tokens]);
      setScrambleIndex(0);
      setScrambleSubStep(0);
      setScrambleError(null);
      setMoveCount(0);
      setLiveMs(0);

      if (tokens.length === 0) {
        startTimeRef.current = Date.now();
        setPhase('solving');
        phaseRef.current = 'solving';
      } else {
        setPhase('scrambling');
        phaseRef.current = 'scrambling';
      }
    } catch (err) {
      if (reqId !== reqIdRef.current) return;
      setGenError(err?.message || t('smartCube.scramble.generationError', 'Erreur de génération.'));
      setPhase('setup');
      phaseRef.current = 'setup';
    }
  }, [filteredCases, t]);

  const startNextCase = useCallback(() => {
    void launchNextCase();
  }, [launchNextCase]);

  const startNormalQuiz = useCallback(() => {
    isWeaknessDrillRef.current = false;
    setIsWeaknessDrill(false);
    drillCasesRef.current = [];
    setActiveDrillCases([]);
    lastCaseIdRef.current = null;
    void launchNextCase({ drill: false, pool: filteredCases });
  }, [filteredCases, launchNextCase]);

  const startWeaknessDrill = useCallback((casesOverride = null) => {
    const cases = Array.isArray(casesOverride) ? casesOverride : weakDrillSelection.cases;
    if (!cases || cases.length === 0) return;

    isWeaknessDrillRef.current = true;
    setIsWeaknessDrill(true);
    drillCasesRef.current = cases;
    setActiveDrillCases(cases);
    drillStateRef.current = { turnCount: 0, cases: {} };
    setDrillTurnCount(0);
    lastCaseIdRef.current = null;
    void launchNextCase({ drill: true, pool: cases });
  }, [launchNextCase, weakDrillSelection.cases]);

  // Résolution différée des paramètres ?mode=weakness-drill&category=OLL|PLL|BOTH après hydratation
  useEffect(() => {
    if (!hasHydratedCallSettled || !isAlgoStatsHydrated) return;

    const searchKey = searchParams.toString();
    const mode = searchParams.get('mode');
    if (mode !== 'weakness-drill') {
      resolvedUrlDrillRef.current = null;
      return;
    }
    if (resolvedUrlDrillRef.current === searchKey) return;
    resolvedUrlDrillRef.current = searchKey;

    const rawCat = String(searchParams.get('category') || '').toUpperCase();
    const resolvedCat = rawCat === 'OLL' || rawCat === 'PLL' ? rawCat : 'BOTH';
    setPreset(null);
    setSelectedFamilies([]);
    setCategoryMode(resolvedCat);

    const latestStats = useAlgoStatsStore.getState().statsByCase;
    const selection = selectWeakDrillCases(latestStats, { categoryMode: resolvedCat });
    if (selection.cases.length > 0) {
      startWeaknessDrill(selection.cases);
    }
  }, [hasHydratedCallSettled, isAlgoStatsHydrated, searchParams, startWeaknessDrill]);

  const handleSkipScramble = useCallback(() => {
    const tokens = scrambleMovesRef.current;
    const sim = new CubeStateSimulator(SOLVED_FACELETS);
    sim.applyMoves(tokens);
    simRef.current = sim;

    const cubies = createCaseCubies({
      size: 3,
      alg: '',
      setup: tokens.join(' '),
      yellowTop: true,
      maskMode: 'full',
      applySetup: true
    });
    try {
      useCubeStore.getState().setCustomCubies(3, cubies);
    } catch {
      // Ignore in non-WebGL tests
    }

    scrambleIndexRef.current = tokens.length;
    setScrambleIndex(tokens.length);
    setScrambleSubStep(0);
    setScrambleError(null);

    // Démarrage immédiat du chrono dès que l'état cible est atteint
    movesRef.current = [];
    firstMoveTsRef.current = null;
    startTimeRef.current = Date.now();
    setMoveCount(0);
    setLiveMs(0);
    setPhase('solving');
    phaseRef.current = 'solving';
  }, []);

  // Boucle chrono 60fps
  useEffect(() => {
    if (phase !== 'solving') return undefined;
    let rafId;
    const tick = () => {
      if (startTimeRef.current > 0) {
        setLiveMs(Math.max(0, Date.now() - startTimeRef.current));
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [phase]);

  // Réception des mouvements BLE
  const handleIncomingTurn = useCallback((event) => {
    const rawMove = typeof event === 'string' ? event : event?.move;
    if (!rawMove) return;
    const nowWall = Date.now();
    const serial = typeof event === 'object' && event?.serial !== undefined ? event.serial : null;

    if (serial !== null && serial === lastMoveRef.current.serial) return;
    if (serial === null && rawMove === lastMoveRef.current.move && Math.abs(nowWall - lastMoveRef.current.ts) < 15) return;
    lastMoveRef.current = { serial, move: rawMove, ts: nowWall };

    const move = mapPhysicalToLogicalAlgoMove(rawMove);

    if (phaseRef.current === 'completed') {
      applyMoveTo3D(move);
      return;
    }

    if (phaseRef.current === 'scrambling') {
      simRef.current.applyMove(move);
      applyMoveTo3D(move);

      const res = processScrambleTurn({
        scrambleMoves: scrambleMovesRef.current,
        scrambleIndex: scrambleIndexRef.current,
        scrambleSubStep: scrambleSubStepRef.current,
        subStepDir: subStepDirRef.current,
        _errorStack: [],
        moveNotation: move
      });

      scrambleMovesRef.current = res.scrambleMoves;
      scrambleIndexRef.current = res.scrambleIndex;
      scrambleSubStepRef.current = res.scrambleSubStep;
      subStepDirRef.current = res.subStepDir;

      setScrambleTokens([...res.scrambleMoves]);
      setScrambleIndex(res.scrambleIndex);
      setScrambleSubStep(res.scrambleSubStep);
      setScrambleError(res.scrambleError);

      // Dès que l'état cible est atteint, le chrono démarre IMMÉDIATEMENT
      if (res.isCompleted) {
        movesRef.current = [];
        firstMoveTsRef.current = null;
        startTimeRef.current = nowWall;
        setMoveCount(0);
        setLiveMs(0);
        setPhase('solving');
        phaseRef.current = 'solving';
      }
      return;
    }

    if (phaseRef.current === 'solving') {
      if (firstMoveTsRef.current === null) {
        firstMoveTsRef.current = nowWall;
      }
      simRef.current.applyMove(move);
      applyMoveTo3D(move);
      movesRef.current.push(move);
      setMoveCount(movesRef.current.length);

      const activeCase = currentCaseRef.current;
      const facelets = simRef.current.getFaceletString();
      const done = activeCase?.category === 'OLL'
        ? isOLLSolved(facelets, 'D')
        : isPLLStageCompleted(facelets);

      if (done && activeCase) {
        const durationMs = Math.max(1, nowWall - startTimeRef.current);
        const recognitionMs = firstMoveTsRef.current !== null
          ? Math.max(0, Math.min(durationMs, firstMoveTsRef.current - startTimeRef.current))
          : 0;
        const executionMs = Math.max(1, durationMs - recognitionMs);
        const moves = movesRef.current.length;
        const tps = safeTps(moves, executionMs);

        recordAttempt({
          caseId: activeCase.id,
          category: activeCase.category,
          origin: 'quiz',
          timestamp: nowWall,
          durationMs,
          recognitionMs,
          executionMs,
          moves,
          tps,
          solveId: null
        });

        if (isWeaknessDrillRef.current) {
          drillStateRef.current = advanceDrillCaseState(
            drillStateRef.current,
            activeCase.id,
            durationMs,
            activeCase.avgDurationMs
          );
          setDrillTurnCount(drillStateRef.current.turnCount);
        }

        setLastResult({
          caseItem: activeCase,
          durationMs,
          recognitionMs,
          executionMs,
          moves,
          tps
        });
        setSessionTimes(prev => [...prev, durationMs]);
        setPhase('completed');
        phaseRef.current = 'completed';
        playSolveVictorySound();
      }
    }
  }, [recordAttempt]);

  // Abonnement exclusif aux mouvements BLE multi-marques (n'écrase plus le singleton onMove ni onFacelets)
  useEffect(() => {
    const unsubscribe = smartCubeDriver.subscribeMove(
      (ev) => handleIncomingTurn(ev),
      { exclusive: true }
    );
    return unsubscribe;
  }, [handleIncomingTurn]);

  // Annulation des générations de scramble uniquement au démontage
  useEffect(() => () => {
    reqIdRef.current += 1;
  }, []);

  useEffect(() => {
    const cubies = createCaseCubies({
      size: 3,
      alg: '',
      setup: '',
      yellowTop: true,
      maskMode: 'full',
      applySetup: false
    });
    try {
      useCubeStore.getState().setCustomCubies(3, cubies);
    } catch {
      // Ignore in non-WebGL tests
    }
  }, []);

  const handleConnectClick = () => {
    if (connectionStatus === 'connected') {
      disconnect();
    } else {
      smartCubeDriver.setSelectedBrand(selectedBrand);
      void connect(null, null, { autoStartScramble: false, brand: selectedBrand }).catch((err) => {
        if (err?.code === 'MAC_REQUIRED') {
          openMacModal?.();
        }
      });
    }
  };

  const sessionAvgMs = sessionTimes.length > 0
    ? Math.round(sessionTimes.reduce((a, b) => a + b, 0) / sessionTimes.length)
    : null;

  return (
    <div className="flex flex-col h-[100dvh] w-full bg-[#171a1c] text-[#f0f1ed] overflow-hidden select-none">
      <header className="min-h-14 py-1.5 border-b border-[#2d3539] px-2.5 sm:px-5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-1.5 sm:gap-2 shrink-0 bg-[#1b2023] z-20">
        <div className="flex items-center gap-2 min-w-0 shrink-0 sm:shrink">
          <BackButton to={paths.smartCube()} label={t('smartCube.title', 'Smart Cube')} compactOnMobile />
          <h1 className="hidden sm:block text-sm font-bold text-white truncate">
            {t('smartCube.hub.quiz.title', 'Quiz OLL / PLL')}
          </h1>
          {sessionTimes.length > 0 && (
            <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#252b2e] border border-[#394144] font-mono text-[11px] text-[#9eb5aa]">
              {sessionTimes.length} · {formatMs(sessionAvgMs)}s
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 min-w-0 shrink-0 ml-auto">
          <select
            id="smart-cube-brand-quiz"
            name="smartCubeBrand"
            aria-label={t('smartCube.brand.label', { defaultValue: 'Marque du cube' })}
            value={selectedBrand}
            onChange={(e) => handleBrandChange(e.target.value)}
            disabled={connectionStatus === 'connected' || connectionStatus === 'connecting'}
            className="min-h-9 w-[84px] sm:w-auto sm:max-w-[140px] truncate px-2 rounded-full bg-[#252b2e] border border-[#394144] text-[11px] font-semibold text-slate-200 cursor-pointer disabled:opacity-60"
          >
            <option value="auto">{t('smartCube.brand.auto', { defaultValue: SMART_CUBE_BRAND_LABELS.auto })}</option>
            <option value="gan">{SMART_CUBE_BRAND_LABELS.gan}</option>
            <option value="gocube">{SMART_CUBE_BRAND_LABELS.gocube}</option>
            <option value="qiyi">{SMART_CUBE_BRAND_LABELS.qiyi}</option>
            <option value="moyu">{SMART_CUBE_BRAND_LABELS.moyu}</option>
          </select>
          {connectionStatus === 'connected' && activeBrand && (
            <span className="hidden sm:inline-flex px-2 py-0.5 rounded-full bg-[#252b2e] border border-[#385a49] text-[10px] font-bold uppercase text-[#9eb5aa]">
              {activeBrand}
            </span>
          )}
          <span className="px-2 py-1 rounded-full bg-[#252b2e] border border-[#394144] font-mono text-[11px] text-slate-300 shrink-0">
            {connectionStatus === 'connected' && typeof batteryLevel === 'number' ? `${batteryLevel}%` : '--%'}
          </span>
          <button
            type="button"
            onClick={handleConnectClick}
            disabled={connectionStatus === 'connecting'}
            className={`min-h-9 px-2.5 sm:px-3 rounded-full text-[11px] sm:text-xs font-bold border cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 ${
              connectionStatus === 'connected'
                ? 'bg-[#252b2e] border-[#56615e] text-slate-200 hover:border-rose-400'
                : 'bg-[#9eb5aa] border-[#9eb5aa] text-[#1b2023] hover:bg-[#b0c6bc]'
            }`}
          >
            {connectionStatus === 'connected'
              ? t('smartCube.action.disconnect', 'Déconnecter')
              : connectionStatus === 'connecting'
              ? t('smartCube.action.connecting', 'Connexion...')
              : t('smartCube.action.connect', 'Connecter cube')}
          </button>
        </div>
      </header>

      <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
        {/* Panneau filtres / scramble */}
        <aside className="w-full md:w-80 lg:w-96 shrink-0 border-b md:border-b-0 md:border-r border-[#2d3539] bg-[#1a1e21] p-3 sm:p-4 flex flex-col gap-3 overflow-y-auto max-h-[45vh] md:max-h-none">
          {phase === 'setup' ? (
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#9eb5aa]">
                <Filter size={14} />
                <span>{t('quiz.filter.heading', 'Sélection des cas')}</span>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {['OLL', 'PLL', 'BOTH'].map(mode => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => { setPreset(null); setCategoryMode(mode); setSelectedFamilies([]); }}
                    className={`min-h-9 rounded-lg border text-xs font-bold cursor-pointer ${
                      preset === null && categoryMode === mode
                        ? 'bg-[#9eb5aa] border-[#b9c9bf] text-[#1b2023]'
                        : 'bg-[#252b2e] border-[#394144] text-slate-200 hover:border-[#9eb5aa]'
                    }`}
                  >
                    {mode === 'BOTH' ? 'OLL + PLL' : mode}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => applyPreset('2look-oll')}
                  className={`min-h-9 rounded-lg border text-xs font-bold cursor-pointer ${
                    preset === '2look-oll'
                      ? 'bg-[#363222] border-amber-400 text-amber-200'
                      : 'bg-[#252b2e] border-[#394144] text-slate-200 hover:border-[#9eb5aa]'
                  }`}
                >
                  2-Look OLL (10)
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset('2look-pll')}
                  className={`min-h-9 rounded-lg border text-xs font-bold cursor-pointer ${
                    preset === '2look-pll'
                      ? 'bg-[#2e2a3a] border-violet-400 text-violet-200'
                      : 'bg-[#252b2e] border-[#394144] text-slate-200 hover:border-[#9eb5aa]'
                  }`}
                >
                  2-Look PLL (6)
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'all', label: t('quiz.filter.all', 'Tous') },
                  { id: 'mastered', label: t('quiz.filter.mastered', 'Maîtrisés') },
                  { id: 'unmastered', label: t('quiz.filter.unmastered', 'Non maîtrisés') }
                ].map(opt => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setMasteryFilter(opt.id)}
                    className={`min-h-8 px-2.5 rounded-md border text-[11px] font-bold cursor-pointer ${
                      masteryFilter === opt.id
                        ? 'bg-[#303a37] border-[#9eb5aa] text-white'
                        : 'bg-[#252b2e] border-[#394144] text-slate-300 hover:border-[#9eb5aa]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {availableFamilies.map(({ group, groupKey }) => {
                  const active = selectedFamilies.includes(group) && preset === null;
                  return (
                    <button
                      key={group}
                      type="button"
                      onClick={() => toggleFamily(group)}
                      className={`min-h-7 px-2 rounded border text-[10px] font-semibold cursor-pointer ${
                        active
                          ? 'bg-[#303a37] border-[#9eb5aa] text-white'
                          : 'bg-[#1b2023] border-[#394144] text-slate-300 hover:border-[#9eb5aa]'
                      }`}
                    >
                      {t(groupKey, { defaultValue: group })}
                    </button>
                  );
                })}
              </div>

              {!isBluetoothSupported && (
                <div role="alert" className="rounded-lg border border-amber-700/60 bg-amber-950/50 px-3 py-2 text-xs text-amber-200 flex items-center gap-2">
                  <AlertTriangle size={14} className="shrink-0" />
                  <span>{t('smartCube.error.unsupported', 'Web Bluetooth non pris en charge par ce navigateur.')}</span>
                </div>
              )}

              {errorMessage && (
                <div role="alert" className="rounded-lg border border-rose-700/60 bg-rose-950/50 px-3 py-2 text-xs text-rose-200 flex items-center gap-2">
                  <AlertTriangle size={14} className="shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {genError && (
                <div role="alert" className="rounded-lg border border-rose-700/60 bg-rose-950/50 px-3 py-2 text-xs text-rose-200 flex items-center gap-2">
                  <AlertTriangle size={14} />
                  <span>{genError}</span>
                </div>
              )}

              <button
                type="button"
                disabled={filteredCases.length === 0}
                onClick={startNormalQuiz}
                className="min-h-11 rounded-lg bg-[#9eb5aa] hover:bg-[#b9c9bf] disabled:opacity-40 text-[#1b2023] text-xs font-extrabold cursor-pointer flex items-center justify-center gap-2"
              >
                <Sparkles size={15} />
                <span>{t('quiz.smartCube.start', { count: filteredCases.length, defaultValue: `Démarrer (${filteredCases.length} cas)` })}</span>
              </button>

              <div className="rounded-xl bg-[#202629] border border-[#394144] p-3 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#9eb5aa]">
                    {t('smartCube.quiz.weaknessDrill.title', { defaultValue: 'Drill points faibles' })}
                  </span>
                  {weakDrillSelection.cases.length > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-[#252b2e] border border-[#394144] font-mono text-[10px] text-slate-300">
                      {weakDrillSelection.cases.length}/{weakDrillSelection.totalRanked}
                    </span>
                  )}
                </div>

                {!isAlgoStatsHydrated ? (
                  <p className="text-[11px] text-[#94a3b8]">
                    {t('smartCube.quiz.weaknessDrill.loading', { defaultValue: 'Chargement des statistiques OLL/PLL…' })}
                  </p>
                ) : weakDrillSelection.totalRanked === 0 ? (
                  <p role="status" className="text-[11px] text-[#94a3b8] leading-relaxed">
                    {t('smartCube.quiz.weaknessDrill.empty', {
                      defaultValue: 'Aucune statistique OLL/PLL enregistrée. Effectuez des essais au quiz ou des solves complets pour cibler vos cas les plus lents ou irréguliers.'
                    })}
                  </p>
                ) : (
                  <ul
                    aria-label={t('smartCube.quiz.weaknessDrill.listLabel', { defaultValue: 'Cas ciblés' })}
                    className="flex flex-col gap-1.5 max-h-44 overflow-y-auto pr-0.5"
                  >
                    {weakDrillSelection.cases.map((item) => (
                      <li
                        key={item.caseId}
                        className="rounded-lg bg-[#181c1e] border border-[#2d3539] px-2.5 py-1.5 flex flex-col gap-0.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-bold text-white truncate">
                            {item.category} {item.name}
                          </span>
                          <span className="font-mono text-[11px] font-bold text-amber-300 shrink-0">
                            {t('smartCube.quiz.weaknessDrill.score', {
                              score: item.weaknessScore.toFixed(2),
                              defaultValue: `Score ${item.weaknessScore.toFixed(2)}`
                            })}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 font-mono text-[10px] text-slate-300">
                          <span>
                            {formatMs(item.avgDurationMs)}s (±{formatMs(item.stdDevMs)}s)
                          </span>
                          <span className="text-[#94a3b8]">
                            Rec {formatMs(item.avgRecognitionMs)}s · Exéc {formatMs(item.avgExecutionMs)}s · {item.avgTps.toFixed(1)} TPS
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}

                <button
                  type="button"
                  disabled={!isAlgoStatsHydrated || weakDrillSelection.totalRanked === 0}
                  onClick={() => startWeaknessDrill()}
                  className="min-h-10 rounded-lg bg-[#2b3c35] hover:bg-[#354b42] border border-[#4e7263] disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-extrabold cursor-pointer flex items-center justify-center gap-2 px-3"
                >
                  <Sparkles size={15} />
                  <span>
                    {weakDrillSelection.cases.length > 0
                      ? t('smartCube.quiz.weaknessDrill.startButton', {
                          count: weakDrillSelection.cases.length,
                          defaultValue: `Drill points faibles (${weakDrillSelection.cases.length} cas)`
                        })
                      : t('smartCube.quiz.weaknessDrill.button', {
                          defaultValue: 'Drill points faibles'
                        })}
                  </span>
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-[#283832] border border-[#385a49] text-[#9eb5aa]">
                    {currentCase?.category}
                  </span>
                  {isWeaknessDrill && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#352b20] border border-amber-600/50 text-amber-200 truncate">
                      {t('smartCube.quiz.weaknessDrill.activeBadge', {
                        count: activeDrillCases.length,
                        turn: drillTurnCount,
                        defaultValue: `Drill (${activeDrillCases.length} cas)`
                      })}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    reqIdRef.current += 1;
                    isWeaknessDrillRef.current = false;
                    setIsWeaknessDrill(false);
                    setPhase('setup');
                  }}
                  className="text-xs font-semibold text-[#94a3b8] hover:text-white cursor-pointer"
                >
                  {t('quiz.smartCube.changeFilters', 'Filtres')}
                </button>
              </div>

              {phase === 'generating' && (
                <div className="rounded-xl bg-[#202629] border border-[#394144] p-4 text-xs text-[#94a3b8] text-center">
                  {t('smartCube.scramble.generating', 'Génération du mélange neutre…')}
                </div>
              )}

              {(phase === 'scrambling' || phase === 'solving') && (
                <div className="rounded-xl bg-[#202629] border border-[#394144] p-3 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold uppercase text-[#9eb5aa]">
                      {phase === 'scrambling'
                        ? t('quiz.smartCube.applyScramble', 'Mélange neutre (depuis cube résolu)')
                        : t('quiz.smartCube.solveNow', 'Exécutez le cas !')}
                    </span>
                    <span className="font-mono text-slate-300">
                      {scrambleIndex}/{scrambleTokens.length}
                    </span>
                  </div>

                  {scrambleError && phase === 'scrambling' && (
                    <div className="px-2 py-1 rounded bg-rose-950/60 border border-rose-700/60 text-rose-200 text-[11px] font-mono">
                      {t('smartCube.scramble.wrongMove', 'Correction :')} {scrambleError}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-1.5">
                    {scrambleTokens.map((tok, idx) => {
                      const done = phase === 'solving' || idx < scrambleIndex;
                      const current = phase === 'scrambling' && idx === scrambleIndex;
                      return (
                        <span
                          key={`${tok}-${idx}`}
                          className={`min-w-[28px] px-2 py-0.5 rounded border font-mono text-xs font-bold text-center ${
                            current
                              ? 'bg-[#303a37] border-[#9eb5aa] text-white'
                              : done
                              ? 'bg-slate-800/40 border-slate-700/40 text-slate-500'
                              : 'bg-[#181c1e] border-[#2d3539] text-slate-200'
                          }`}
                        >
                          {tok}{current && scrambleSubStep === 1 ? '½' : ''}
                        </span>
                      );
                    })}
                  </div>

                  {phase === 'scrambling' && (
                    <button
                      type="button"
                      onClick={handleSkipScramble}
                      className="min-h-9 rounded-lg bg-[#252b2e] border border-[#41494c] hover:border-[#9eb5aa] text-xs font-semibold text-slate-200 cursor-pointer"
                    >
                      {t('smartCube.algoTest.skipScramble', 'Passer le mélange')}
                    </button>
                  )}

                  <div className="text-[11px] text-[#94a3b8]">
                    {currentCase?.category === 'OLL'
                      ? t('smartCube.algoTest.stageOLL', 'Objectif : Orienter toute la face U (F2L intact)')
                      : t('smartCube.algoTest.stagePLL', 'Objectif : Résoudre 100 % du cube (AUF inclus)')}
                  </div>
                </div>
              )}

              {phase === 'completed' && lastResult && (
                <div className="rounded-xl bg-[#202629] border border-[#385a49] p-3.5 flex flex-col gap-2.5">
                  <div className="flex items-center gap-2 text-emerald-300 font-bold text-sm">
                    <Check size={18} />
                    <span>{lastResult.caseItem.category} {lastResult.caseItem.name}</span>
                  </div>
                  <div className="font-mono text-xs text-slate-200 break-words">
                    {lastResult.caseItem.alg}
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 text-center font-mono text-xs">
                    <div className="p-2 rounded bg-[#252b2e] border border-[#394144]">
                      <div className="font-sans text-[10px] text-[#94a3b8]">Rec.</div>
                      <div className="font-bold text-amber-300">{formatMs(lastResult.recognitionMs)}s</div>
                    </div>
                    <div className="p-2 rounded bg-[#252b2e] border border-[#394144]">
                      <div className="font-sans text-[10px] text-[#94a3b8]">Exéc.</div>
                      <div className="font-bold text-emerald-300">{formatMs(lastResult.executionMs)}s</div>
                    </div>
                    <div className="p-2 rounded bg-[#252b2e] border border-[#394144]">
                      <div className="font-sans text-[10px] text-[#94a3b8]">TPS</div>
                      <div className="font-bold text-white">{lastResult.tps.toFixed(1)}</div>
                    </div>
                  </div>
                  {lastResult.caseItem.category === 'OLL' && (
                    <div className="text-[11px] text-amber-200 bg-amber-950/40 border border-amber-700/50 rounded-lg px-2.5 py-1.5">
                      {t('quiz.smartCube.resetToSolvedHint', 'Terminez le cube (résolu) avant de lancer le prochain mélange neutre.')}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={startNextCase}
                    className="min-h-10 rounded-lg bg-[#9eb5aa] hover:bg-[#b9c9bf] text-[#1b2023] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <span>{t('quiz.nextCase', 'Cas suivant')}</span>
                    <ChevronRight size={15} />
                  </button>
                </div>
              )}
            </div>
          )}
        </aside>

        {/* Zone centrale 3D + chrono */}
        <main className="flex-1 min-h-0 flex flex-col relative bg-[#141719]">
          <div className="flex-1 w-full h-full">
            <Canvas camera={{ position: [3.8, 4.2, 5.5], fov: 56 }}>
              <CubeLighting />
              <RubiksCube enableSwipe={false} controlsRef={controlsRef} adaptiveSpeed={true} />
              <TrackballControls ref={controlsRef} noPan noZoom rotateSpeed={4} />
            </Canvas>
          </div>

          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 px-5 py-2.5 rounded-xl bg-[#202629]/95 border border-[#394144] flex items-baseline gap-4 pointer-events-none">
            <span className="font-mono text-3xl sm:text-4xl font-extrabold text-white tabular-nums">
              {phase === 'completed' && lastResult
                ? formatMs(lastResult.durationMs)
                : formatMs(liveMs)}
            </span>
            <span className="font-mono text-xs text-[#9eb5aa]">
              {phase === 'completed' && lastResult ? lastResult.moves : moveCount} mvt
            </span>
          </div>
        </main>
      </div>

      <MacAddressModal
        isOpen={isMacModalOpen}
        brand={pendingMacBrand}
        deviceName={pendingMacDeviceName}
        initialMac={macAddress ?? (loadCachedMac() || '')}
        onClose={closeMacModal}
        onSaveAndConnect={(mac, remember) => {
          if (!remember) clearMac();
          setMacAddress(mac, remember);
          void connect(null, mac, { autoStartScramble: false, brand: pendingMacBrand || selectedBrand }).catch(() => {});
        }}
        onForget={clearMac}
      />
    </div>
  );
}

export default SmartCubeQuizPage;
