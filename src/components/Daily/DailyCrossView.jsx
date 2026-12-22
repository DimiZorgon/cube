// src/components/Daily/DailyCrossView.jsx
// Défi Daily Cross (/play/daily/cross/) : croix blanche uniquement sur la face U (blanc en haut).
// Cube virtuel 3D + Smart-Cube + lecture 3D pas à pas de la croix optimale.
import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import * as THREE from 'three';
import { Canvas, useFrame } from '@react-three/fiber';
import { TrackballControls } from '@react-three/drei';
import confetti from 'canvas-confetti';
import {
  AlertTriangle,
  ArrowLeftBox,
  Check,
  Globe,
  Grid,
  Lock,
  Sparkles,
  Unlock
} from '@getpapillon/papicons';
import { RubiksCube } from '../RubiksCube';
import { CubeLighting } from '../CubeLighting';
import { CameraMapper } from '../CameraMapper';
import { CustomLockControls } from '../LockCamera';
import { MoveButton } from '../MoveButton';
import { MacAddressModal } from '../SmartCube/MacAddressModal';
import { OptimalCrossPlayer } from '../SmartCube/OptimalCrossPlayer';
import { useCubeStore } from '../../store/useCubeStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import { useSmartCubeStore } from '../../store/useSmartCubeStore';
import { useDailyHistoryStore } from '../../store/useDailyHistoryStore';
import { loadCachedMac } from '../../utils/smartCube/macAddressUtils';
import { solveOptimalCrossInWorker } from '../../utils/smartCube/optimalCrossClient';
import { isCrossSolved } from '../../utils/smartCube/solvePhaseDetector';
import { getMoveParams } from '../../utils/algoParser';
import { CubeStateSimulator, SOLVED_FACELETS } from '../../utils/cubeMath';
import { computeMoveMetrics, rotationToCanonicalMove } from '../../utils/virtualMoveMetrics';
import { formatTimerValue } from '../../utils/timerUtils';
import { playCubeTurnSound, playSolveVictorySound } from '../../utils/audioSystem';

const CROSS_KEYBOARD_MAPPING = Object.freeze({
  r: 'R', R: "R'",
  l: 'L', L: "L'",
  u: 'U', U: "U'",
  d: 'D', D: "D'",
  f: 'F', F: "F'",
  b: 'B', B: "B'",
  m: 'M', M: "M'"
});

function safeNormalizeQuaternion([x, y, z, w]) {
  if (![x, y, z, w].every(v => typeof v === 'number' && !Number.isNaN(v))) {
    return [0, 0, 0, 1];
  }
  const lenSq = x * x + y * y + z * z + w * w;
  if (lenSq < 0.000001) return [0, 0, 0, 1];
  const inv = 1 / Math.sqrt(lenSq);
  return [x * inv, y * inv, z * inv, w * inv];
}

function mapGanToThreeQuaternion(raw) {
  if (!raw || raw.length < 4) return [0, 0, 0, 1];
  return safeNormalizeQuaternion([raw[0], raw[2], -raw[1], raw[3]]);
}

function DailyCrossSmartScene({ controlsRef }) {
  const gyroGroupRef = useRef(null);
  const isGyroActive = useSmartCubeStore(state => state.isGyroActive);
  const gyroQuaternion = useSmartCubeStore(state => state.gyroQuaternion);
  const gyroZeroQuaternion = useSmartCubeStore(state => state.gyroZeroQuaternion);

  useFrame(() => {
    if (!gyroGroupRef.current) return;
    if (isGyroActive && gyroQuaternion) {
      if (controlsRef?.current) controlsRef.current.enabled = false;
      const liveArr = mapGanToThreeQuaternion(gyroQuaternion);
      const qLive = new THREE.Quaternion(...liveArr);
      let qTarget = qLive;
      if (gyroZeroQuaternion) {
        const isIdentity = Array.isArray(gyroQuaternion) &&
          gyroQuaternion[0] === 0 &&
          gyroQuaternion[1] === 0 &&
          gyroQuaternion[2] === 0 &&
          gyroQuaternion[3] === 1;
        if (isIdentity) {
          qTarget = new THREE.Quaternion(0, 0, 0, 1);
        } else {
          const zeroArr = mapGanToThreeQuaternion(gyroZeroQuaternion);
          const qZero = new THREE.Quaternion(...zeroArr);
          qTarget = qZero.clone().invert().multiply(qLive);
        }
      }
      gyroGroupRef.current.quaternion.slerp(qTarget, 0.3);
    } else if (controlsRef?.current) {
      controlsRef.current.enabled = true;
    }
  });

  return (
    <group ref={gyroGroupRef}>
      <RubiksCube enableSwipe={false} controlsRef={controlsRef} adaptiveSpeed={true} />
    </group>
  );
}

function isUWhiteCrossSolved(facelets) {
  return (
    typeof facelets === 'string' &&
    facelets.length === 54 &&
    facelets[4] === 'U' &&
    isCrossSolved(facelets, 'U')
  );
}

export function DailyCrossView({
  dateKey,
  challenge = null,
  isLoading = false,
  error = null,
  dayRecord = null
}) {
  const { t } = useTranslation();
  const scrambleText = challenge?.scramble || '';

  const recordCrossAttempt = useDailyHistoryStore(state => state.recordCrossAttempt);

  const [playMode, setPlayMode] = useState('virtual'); // 'virtual' | 'smart_cube'
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < 768
  );
  const [touchOnly, setTouchOnly] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < 768
  );
  const [isLocked, setIsLocked] = useState(false);

  // Virtual 3D state
  const [moveLog, setMoveLog] = useState([]);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const [crossResult, setCrossResult] = useState(null);

  const controlsRef = useRef(null);
  const smartControlsRef = useRef(null);
  const simRef = useRef(new CubeStateSimulator(SOLVED_FACELETS));
  const startTimeRef = useRef(0);
  const rafRef = useRef(null);
  const moveLogRef = useRef([]);
  const isCrossDoneRef = useRef(false);

  const cameraMapping = useCubeStore(state => state.cameraMapping);
  const activeRotation = useCubeStore(state => state.activeRotation);
  const cameraSpeed = useSettingsStore(state => state.cameraSpeed);

  // Smart-Cube subscriptions
  const isArmedRef = useRef(false);
  const prevSmartStatusRef = useRef('idle');

  const isBluetoothSupported = useMemo(
    () => typeof navigator !== 'undefined' && Boolean(navigator.bluetooth),
    []
  );

  const connectionStatus = useSmartCubeStore(state => state.connectionStatus);
  const batteryLevel = useSmartCubeStore(state => state.batteryLevel);
  const smartTimerStatus = useSmartCubeStore(state => state.timerStatus);
  const timerStartTime = useSmartCubeStore(state => state.timerStartTime);
  const wallStartTime = useSmartCubeStore(state => state.wallStartTime);
  const inspectionStartTime = useSmartCubeStore(state => state.inspectionStartTime);
  const smartElapsedMs = useSmartCubeStore(state => state.elapsedMs);
  const smartMoveHistory = useSmartCubeStore(state => state.moveHistory);
  const smartScrambleMoves = useSmartCubeStore(state => state.scrambleMoves);
  const smartScrambleIndex = useSmartCubeStore(state => state.scrambleIndex);
  const smartScrambleSubStep = useSmartCubeStore(state => state.scrambleSubStep);
  const smartScrambleError = useSmartCubeStore(state => state.scrambleError);
  const isGyroActive = useSmartCubeStore(state => state.isGyroActive);
  const isMacModalOpen = useSmartCubeStore(state => state.isMacModalOpen);
  const macAddress = useSmartCubeStore(state => state.macAddress);
  const errorMessage = useSmartCubeStore(state => state.errorMessage);

  const connect = useSmartCubeStore(state => state.connect);
  const disconnect = useSmartCubeStore(state => state.disconnect);
  const newScramble = useSmartCubeStore(state => state.newScramble);
  const recalibrateGyro = useSmartCubeStore(state => state.recalibrateGyro);
  const toggleGyroActive = useSmartCubeStore(state => state.toggleGyroActive);
  const openMacModal = useSmartCubeStore(state => state.openMacModal);
  const closeMacModal = useSmartCubeStore(state => state.closeMacModal);
  const setMacAddress = useSmartCubeStore(state => state.setMacAddress);
  const clearMac = useSmartCubeStore(state => state.clearMac);

  const [smartTickMs, setSmartTickMs] = useState(0);
  const [inspectionElapsedMs, setInspectionElapsedMs] = useState(0);

  // Optimal cross worker state
  const [optimalCross, setOptimalCross] = useState(challenge?.optimalCross || null);
  const [optimalLoading, setOptimalLoading] = useState(false);
  const [optimalError, setOptimalError] = useState(null);

  const liveMetrics = useMemo(() => computeMoveMetrics(moveLog), [moveLog]);
  const liveSmartHtm = useMemo(
    () => computeMoveMetrics((smartMoveHistory || []).map(m => m.move)).htm,
    [smartMoveHistory]
  );

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Initialise le cube 3D virtuel à l'état mélangé du jour
  const setupVirtualScrambledCube = useCallback(() => {
    if (!scrambleText) return;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);

    const store = useCubeStore.getState();
    store.initCube(3);
    const tokens = scrambleText.trim().split(/\s+/).filter(Boolean);
    for (const token of tokens) {
      const params = getMoveParams(token, 3);
      if (!params) continue;
      for (let i = 0; i < params.quarterTurns; i += 1) {
        store.startRotation(params.axis, params.value, params.direction);
      }
    }
    store.snapQueue(0);

    const sim = new CubeStateSimulator(SOLVED_FACELETS);
    sim.applyMoves(scrambleText);
    simRef.current = sim;

    moveLogRef.current = [];
    isCrossDoneRef.current = false;
    startTimeRef.current = 0;
    setMoveLog([]);
    setElapsedMs(0);
    setIsRunning(false);
    setCrossResult(null);
  }, [scrambleText]);

  useEffect(() => {
    if (playMode === 'virtual' && scrambleText) {
      setupVirtualScrambledCube();
    }
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [playMode, scrambleText, setupVirtualScrambledCube]);

  // Nettoyage global au démontage
  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      isArmedRef.current = false;
      const st = useSmartCubeStore.getState();
      st.resetTargetPhase?.();
      if (st.connectionStatus !== 'connected') {
        st.cancelPendingScramble?.();
      }
      try {
        useCubeStore.getState().initCube(3);
      } catch {
        // Ignore en environnement Node sans WebGL
      }
    };
  }, []);

  // Boucle RAF Timer virtuel
  useEffect(() => {
    if (!isRunning) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return undefined;
    }
    if (startTimeRef.current === 0) {
      startTimeRef.current = performance.now();
    }
    const tick = () => {
      setElapsedMs(performance.now() - startTimeRef.current);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [isRunning]);

  // Chargement de la croix optimale via optimalCrossClient.js (dès qu'un essai existe ou vient de finir)
  const shouldLoadOptimalCross = Boolean(scrambleText && (crossResult || dayRecord?.cross));
  useEffect(() => {
    if (!shouldLoadOptimalCross) return undefined;
    let cancelled = false;
    setOptimalLoading(true);
    setOptimalError(null);
    solveOptimalCrossInWorker(scrambleText, 'U')
      .then((res) => {
        if (cancelled) return;
        setOptimalCross(res);
        setOptimalLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setOptimalError(err?.message || t('smartCube.optimalCross.error', 'Impossible de calculer la croix optimale.'));
        setOptimalLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [shouldLoadOptimalCross, scrambleText, t]);

  const applyVirtualAxisRotation = useCallback((axis, sliceArr, direction) => {
    if (!scrambleText || isCrossDoneRef.current) return;
    if (!isRunning && moveLogRef.current.length === 0 && activeRotation !== null) return;

    const canonical = rotationToCanonicalMove(axis, sliceArr, direction, 3);
    if (!canonical) return;

    if (!isRunning && startTimeRef.current === 0) {
      startTimeRef.current = performance.now();
      setIsRunning(true);
    }

    playCubeTurnSound();
    useCubeStore.getState().startRotation(axis, sliceArr, direction);

    const nextLog = [...moveLogRef.current, canonical];
    moveLogRef.current = nextLog;
    setMoveLog(nextLog);

    simRef.current.applyMove(canonical);
    const facelets = simRef.current.getFaceletString();

    if (isUWhiteCrossSolved(facelets)) {
      isCrossDoneRef.current = true;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      const finalMs = startTimeRef.current > 0
        ? Math.max(10, Math.round(performance.now() - startTimeRef.current))
        : 10;
      const metrics = computeMoveMetrics(nextLog);
      setElapsedMs(finalMs);
      setIsRunning(false);
      setCrossResult({
        timeMs: finalMs,
        htm: metrics.htm,
        source: 'virtual'
      });

      try {
        confetti({ particleCount: 70, spread: 60, origin: { y: 0.6 } });
        playSolveVictorySound();
      } catch {
        // Ignore en environnement Node/jsdom
      }

      recordCrossAttempt(dateKey, {
        timeMs: finalMs,
        moveCount: metrics.htm,
        optimalMoveCount: optimalCross?.moveCount ?? challenge?.optimalCross?.moveCount ?? null,
        source: 'virtual',
        completedAt: Date.now()
      });
    }
  }, [
    scrambleText,
    isRunning,
    activeRotation,
    recordCrossAttempt,
    dateKey,
    optimalCross,
    challenge
  ]);

  const handleSwipeMove = useCallback((axis, value, direction) => {
    applyVirtualAxisRotation(axis, value, direction);
  }, [applyVirtualAxisRotation]);

  const handleMove = useCallback((move) => {
    if (!scrambleText || isCrossDoneRef.current) return;
    const { Right, Left, Up, Down, Front, Back } = cameraMapping;

    switch (move) {
      case 'R': applyVirtualAxisRotation(Right.axis, [Right.value], 1 * Right.dirMultiplier); break;
      case 'L': applyVirtualAxisRotation(Left.axis, [Left.value], 1 * Left.dirMultiplier); break;
      case 'U': applyVirtualAxisRotation(Up.axis, [Up.value], 1 * Up.dirMultiplier); break;
      case 'D': applyVirtualAxisRotation(Down.axis, [Down.value], 1 * Down.dirMultiplier); break;
      case 'F': applyVirtualAxisRotation(Front.axis, [Front.value], 1 * Front.dirMultiplier); break;
      case 'B': applyVirtualAxisRotation(Back.axis, [Back.value], 1 * Back.dirMultiplier); break;
      case 'M': applyVirtualAxisRotation(Left.axis, [0], 1 * Left.dirMultiplier); break;

      case "R'": applyVirtualAxisRotation(Right.axis, [Right.value], -1 * Right.dirMultiplier); break;
      case "L'": applyVirtualAxisRotation(Left.axis, [Left.value], -1 * Left.dirMultiplier); break;
      case "U'": applyVirtualAxisRotation(Up.axis, [Up.value], -1 * Up.dirMultiplier); break;
      case "D'": applyVirtualAxisRotation(Down.axis, [Down.value], -1 * Down.dirMultiplier); break;
      case "F'": applyVirtualAxisRotation(Front.axis, [Front.value], -1 * Front.dirMultiplier); break;
      case "B'": applyVirtualAxisRotation(Back.axis, [Back.value], -1 * Back.dirMultiplier); break;
      case "M'": applyVirtualAxisRotation(Left.axis, [0], -1 * Left.dirMultiplier); break;
      default: break;
    }
  }, [scrambleText, cameraMapping, applyVirtualAxisRotation]);

  // Raccourcis clavier (U, D, L, R, F, B, M uniquement — aucune rotation x/z)
  useEffect(() => {
    if (playMode !== 'virtual') return undefined;
    const onKeyDown = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA') {
        return;
      }
      const mapped = CROSS_KEYBOARD_MAPPING[e.key];
      if (mapped) {
        handleMove(mapped);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [playMode, handleMove]);

  // --- Smart-Cube mode lifecycle ---
  const armSmartCubeCross = useCallback(() => {
    if (!scrambleText) return;
    try {
      useCubeStore.getState().initCube(3);
    } catch {
      // Ignore en environnement Node
    }
    useSmartCubeStore.getState().startScrambleTracking(scrambleText, {
      autoInspect: true,
      targetPhase: 'cross_u'
    });
    prevSmartStatusRef.current = 'scrambling';
    isArmedRef.current = true;
    setCrossResult(null);
  }, [scrambleText]);

  useEffect(() => {
    if (playMode === 'smart_cube' && scrambleText) {
      armSmartCubeCross();
      return () => {
        isArmedRef.current = false;
        const st = useSmartCubeStore.getState();
        st.resetTargetPhase?.();
        if (st.connectionStatus !== 'connected') {
          st.cancelPendingScramble?.();
        }
      };
    }
    isArmedRef.current = false;
    return undefined;
  }, [playMode, scrambleText, armSmartCubeCross]);

  useEffect(() => {
    if (playMode !== 'smart_cube' || smartTimerStatus !== 'solving') return undefined;
    let animId;
    const tick = () => {
      const start = wallStartTime || timerStartTime || Date.now();
      setSmartTickMs(Math.max(1, Date.now() - start));
      animId = requestAnimationFrame(tick);
    };
    animId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animId);
  }, [playMode, smartTimerStatus, wallStartTime, timerStartTime]);

  useEffect(() => {
    if (playMode !== 'smart_cube' || smartTimerStatus !== 'inspecting') return undefined;
    let animId;
    const start = inspectionStartTime || Date.now();
    const tick = () => {
      setInspectionElapsedMs(Math.max(0, Date.now() - start));
      animId = requestAnimationFrame(tick);
    };
    animId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animId);
  }, [playMode, smartTimerStatus, inspectionStartTime]);

  useEffect(() => {
    if (playMode !== 'smart_cube') {
      prevSmartStatusRef.current = smartTimerStatus;
      return;
    }

    if (
      prevSmartStatusRef.current === 'solving' &&
      smartTimerStatus === 'solved' &&
      isArmedRef.current
    ) {
      isArmedRef.current = false;
      const freshState = useSmartCubeStore.getState();
      const rawMoves = (freshState.moveHistory || []).map(m => m.move).filter(Boolean);
      const htm = computeMoveMetrics(rawMoves).htm;
      const finalMs = Math.max(1, Math.round(freshState.elapsedMs || smartElapsedMs || 1));

      setCrossResult({
        timeMs: finalMs,
        htm,
        source: 'smart_cube'
      });

      try {
        confetti({ particleCount: 70, spread: 60, origin: { y: 0.6 } });
        playSolveVictorySound();
      } catch {
        // Ignore en environnement Node/jsdom
      }

      recordCrossAttempt(dateKey, {
        timeMs: finalMs,
        moveCount: htm,
        optimalMoveCount: optimalCross?.moveCount ?? challenge?.optimalCross?.moveCount ?? null,
        source: 'smart_cube',
        completedAt: Date.now()
      });
    }

    prevSmartStatusRef.current = smartTimerStatus;
  }, [
    playMode,
    smartTimerStatus,
    smartElapsedMs,
    dateKey,
    recordCrossAttempt,
    optimalCross,
    challenge
  ]);

  const handleSwitchMode = (nextMode) => {
    if (nextMode === playMode) return;
    setPlayMode(nextMode);
  };

  const handleConnectClick = () => {
    if (connectionStatus === 'connected') {
      disconnect();
    } else {
      const cached = loadCachedMac();
      if (!cached) {
        openMacModal();
      } else {
        void connect(null, null, { autoStartScramble: false }).catch(() => {});
      }
    }
  };

  const handleSaveMacAndConnect = (mac, remember) => {
    if (!remember) clearMac();
    setMacAddress(mac, remember);
    void connect(null, mac, { autoStartScramble: false }).catch(() => {});
  };

  const crossRecord = dayRecord?.cross || null;
  const displayedOptimalCount =
    optimalCross?.moveCount ?? crossRecord?.optimalMoveCount ?? challenge?.optimalCross?.moveCount ?? null;

  const activeScrambleTokens = useMemo(() => {
    if (Array.isArray(smartScrambleMoves) && smartScrambleMoves.length > 0) return smartScrambleMoves;
    return scrambleText.trim().split(/\s+/).filter(Boolean);
  }, [smartScrambleMoves, scrambleText]);

  const visibleScrambleTokens = useMemo(() => {
    const list = activeScrambleTokens.map((moveToken, idx) => ({ moveToken, idx }));
    if (smartScrambleError && smartTimerStatus === 'scrambling') {
      return list.filter(item => item.idx >= smartScrambleIndex);
    }
    return list;
  }, [activeScrambleTokens, smartScrambleError, smartTimerStatus, smartScrambleIndex]);

  const inspectionRemainingSec = Math.max(0, 15 - inspectionElapsedMs / 1000);

  if (isLoading) {
    return (
      <div className="daily-view-state rounded-xl bg-[#202629] border border-[#394144] p-6 text-center text-sm text-[#94a3b8]" role="status">
        {t('app.daily.loading', 'Génération du défi du jour…')}
      </div>
    );
  }

  if (error || !scrambleText) {
    return (
      <div className="daily-view-state rounded-xl bg-[#2b2123] border border-rose-900/60 p-5 text-sm text-rose-200" role="alert">
        {error?.message || t('app.daily.loadError', 'Impossible de générer le défi du jour.')}
      </div>
    );
  }

  return (
    <div className="daily-challenge-shell daily-cross-view flex flex-col gap-3 w-full">
      {/* Cartes récapitulatives + Objectif face U */}
      <div className="daily-summary-grid grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div className="daily-summary-card rounded-xl bg-[#202629] border border-[#394144] p-3">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#94a3b8]">
            {t('app.daily.cross.bestMoves', 'Meilleur HTM')}
          </div>
          <div className="text-xl font-mono font-extrabold text-[#9eb5aa] mt-0.5">
            {crossRecord?.bestMoveCount !== null && crossRecord?.bestMoveCount !== undefined
              ? t('app.daily.cross.movesHtm', { count: crossRecord.bestMoveCount, defaultValue: `${crossRecord.bestMoveCount} HTM` })
              : '--'}
          </div>
        </div>
        <div className="daily-summary-card rounded-xl bg-[#202629] border border-[#394144] p-3">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#94a3b8]">
            {t('app.daily.cross.bestTime', 'Meilleur temps')}
          </div>
          <div className="text-xl font-mono font-extrabold text-[#f0f1ed] mt-0.5">
            {crossRecord?.bestTimeMs !== null && crossRecord?.bestTimeMs !== undefined
              ? formatTimerValue(crossRecord.bestTimeMs)
              : '--'}
          </div>
        </div>
        <div className="daily-summary-card rounded-xl bg-[#202629] border border-[#394144] p-3">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#94a3b8]">
            {t('app.daily.cross.optimalTarget', 'Croix optimale')}
          </div>
          <div className="text-xl font-mono font-extrabold text-emerald-300 mt-0.5">
            {displayedOptimalCount !== null
              ? t('app.daily.cross.movesHtm', { count: displayedOptimalCount, defaultValue: `${displayedOptimalCount} HTM` })
              : '--'}
          </div>
        </div>
        <div className="daily-summary-card rounded-xl bg-[#202629] border border-[#394144] p-3">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#94a3b8]">
            {t('app.daily.scramble.attemptsCount', 'Essais')}
          </div>
          <div className="text-xl font-mono font-extrabold text-[#f0f1ed] mt-0.5">
            {crossRecord?.attemptsCount || 0}
          </div>
        </div>
      </div>

      {/* Sélecteur Virtuel 3D vs Smart-Cube + barre info objectif */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="daily-mode-switch inline-flex rounded-xl bg-[#202629] border border-[#394144] p-1 gap-1" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={playMode === 'virtual'}
            onClick={() => handleSwitchMode('virtual')}
            className={`inline-flex items-center gap-1.5 px-3.5 min-h-10 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
              playMode === 'virtual'
                ? 'bg-[#9eb5aa] text-[#1b2023]'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Grid size={14} />
            <span>{t('app.daily.mode.virtual', 'Cube 3D')}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={playMode === 'smart_cube'}
            onClick={() => handleSwitchMode('smart_cube')}
            className={`inline-flex items-center gap-1.5 px-3.5 min-h-10 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
              playMode === 'smart_cube'
                ? 'bg-[#9eb5aa] text-[#1b2023]'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Sparkles size={14} />
            <span>{t('app.daily.mode.smartCube', 'Smart-Cube')}</span>
          </button>
        </div>

        <span className="px-3 py-1.5 rounded-lg bg-[#202629] border border-[#394144] text-xs font-semibold text-[#9eb5aa]">
          {t('app.daily.cross.objective', 'Objectif : croix blanche sur la face U (blanc en haut)')}
        </span>
      </div>

      {/* MODE VIRTUEL 3D */}
      {playMode === 'virtual' && (
        <div className="flex flex-col gap-3">
          <div className="rounded-xl bg-[#202629] border border-[#394144] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#9eb5aa]">
                {t('smartCube.telemetry.scramble', 'Mélange')}
              </div>
              <div className="font-mono text-xs sm:text-sm font-bold text-[#f0f1ed] select-text break-words">
                {scrambleText}
              </div>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={setupVirtualScrambledCube}
                className="inline-flex items-center gap-1.5 min-h-10 px-3 rounded-lg bg-[#252b2e] border border-[#41494c] hover:border-[#9eb5aa] text-xs font-bold text-[#f0f1ed] cursor-pointer"
              >
                <ArrowLeftBox size={15} />
                <span>{t('app.daily.action.reset', 'Reset')}</span>
              </button>
              <button
                type="button"
                onClick={() => setTouchOnly(prev => !prev)}
                className={`inline-flex items-center gap-1.5 min-h-10 px-3 rounded-lg border text-xs font-bold cursor-pointer ${
                  touchOnly
                    ? 'bg-[#9eb5aa] border-[#b9c9bf] text-[#1b2023]'
                    : 'bg-[#252b2e] border-[#41494c] text-[#f0f1ed]'
                }`}
              >
                {touchOnly ? <Globe size={15} /> : <Grid size={15} />}
                <span>
                  {touchOnly
                    ? t('game.touchMode', { defaultValue: 'Tactile' })
                    : t('game.buttonsMode', { defaultValue: 'Boutons' })}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setIsLocked(prev => !prev)}
                className="inline-flex items-center gap-1.5 min-h-10 px-3 rounded-lg bg-[#252b2e] border border-[#41494c] hover:border-[#9eb5aa] text-xs font-bold text-[#f0f1ed] cursor-pointer"
              >
                {isLocked ? <Lock size={15} /> : <Unlock size={15} />}
                <span>{isLocked ? t('game.locked', 'Verrouillé') : t('game.free', 'Libre')}</span>
              </button>
            </div>
          </div>

          <div className={`daily-3d-stage ${!touchOnly ? 'daily-3d-stage--buttons' : ''}`}>
            <div className="daily-3d-hud">
              <div className="daily-3d-hud-timer font-mono font-extrabold text-xl sm:text-2xl text-white">
                {formatTimerValue(elapsedMs)}
              </div>
              <div className="daily-3d-hud-metrics font-mono text-xs sm:text-sm font-bold text-[#9eb5aa]">
                HTM {liveMetrics.htm}
              </div>
            </div>

            {crossResult && (
              <div
                className="daily-3d-result-banner"
                role="status"
                aria-live="polite"
              >
                <div className="flex items-center gap-2 text-emerald-300 font-bold text-sm">
                  <Check size={18} />
                  <span>{t('app.daily.cross.solvedBanner', 'Croix blanche résolue !')}</span>
                </div>
                <div className="font-mono text-xs text-[#f0f1ed]">
                  {t('app.daily.cross.solvedSummary', {
                    time: formatTimerValue(crossResult.timeMs),
                    htm: crossResult.htm,
                    defaultValue: `${formatTimerValue(crossResult.timeMs)} · ${crossResult.htm} coups HTM`
                  })}
                </div>
                <button
                  type="button"
                  onClick={setupVirtualScrambledCube}
                  className="min-h-9 px-3.5 rounded-lg bg-[#9eb5aa] hover:bg-[#b9c9bf] text-[#1b2023] text-xs font-bold cursor-pointer"
                >
                  {t('app.daily.action.retry', 'Nouvel essai')}
                </button>
              </div>
            )}

            <div
              className="daily-3d-canvas-wrap"
              role="group"
              aria-label={t('game.cubeCanvasLabel', { size: 3 })}
              aria-describedby="daily-cross-canvas-help"
            >
              <p id="daily-cross-canvas-help" className="sr-only">
                {t('game.cubeCanvasHelp')}
              </p>
              <Canvas
                role="img"
                aria-label={t('game.cubeCanvasLabel', { size: 3 })}
                camera={{ position: [3.8, 4.2, 5.5], fov: isMobile ? 76 : 62 }}
              >
                <CubeLighting />
                <RubiksCube
                  enableSwipe={true}
                  onSwipeMove={handleSwipeMove}
                  controlsRef={controlsRef}
                  isLocked={isLocked}
                />
                <CameraMapper />
                <TrackballControls
                  ref={controlsRef}
                  enabled={!isLocked}
                  noPan={true}
                  noZoom={true}
                  rotateSpeed={(isMobile ? 2 : 7) * cameraSpeed}
                />
                <CustomLockControls isLocked={isLocked} cameraMapping={cameraMapping} cameraSpeed={cameraSpeed} />
              </Canvas>
            </div>

            {!touchOnly && (
              <div className="controls-layer daily-controls-layer">
                <div className="pos-top">
                  <div className="btn-group">
                    <MoveButton label="B" onMove={handleMove} />
                    <MoveButton label="B'" onMove={handleMove} />
                  </div>
                  <div className="btn-group">
                    <MoveButton label="U" onMove={handleMove} />
                    <MoveButton label="U'" onMove={handleMove} />
                  </div>
                </div>
                <div className="pos-left">
                  <div className="btn-group">
                    <MoveButton label="L" onMove={handleMove} />
                    <MoveButton label="L'" onMove={handleMove} />
                  </div>
                </div>
                <div className="pos-right">
                  <div className="btn-group">
                    <MoveButton label="R" onMove={handleMove} />
                    <MoveButton label="R'" onMove={handleMove} />
                  </div>
                </div>
                <div className="pos-bottom">
                  <div className="btn-group">
                    <MoveButton label="F" onMove={handleMove} />
                    <MoveButton label="F'" onMove={handleMove} />
                  </div>
                  <div className="btn-group">
                    <MoveButton label="M" onMove={handleMove} />
                    <MoveButton label="M'" onMove={handleMove} />
                  </div>
                  <div className="btn-group">
                    <MoveButton label="D" onMove={handleMove} />
                    <MoveButton label="D'" onMove={handleMove} />
                  </div>
                </div>
              </div>
            )}
          </div>

          {!isRunning && !crossResult && moveLog.length === 0 && (
            <p className="text-xs text-[#94a3b8] text-center">
              {t('app.daily.cross.turnHint', 'Effectuez un mouvement sur la croix U pour démarrer')}
            </p>
          )}
        </div>
      )}

      {/* MODE SMART-CUBE */}
      {playMode === 'smart_cube' && (
        <div className="flex flex-col gap-3">
          {!isBluetoothSupported && (
            <div className="flex items-center gap-2.5 px-3 py-2 rounded-lg bg-amber-950/70 border border-amber-600/70 text-amber-200 text-xs">
              <AlertTriangle size={16} className="shrink-0 text-amber-400" />
              <span>
                {t('smartCube.bluetoothUnavailableTitle', 'Web Bluetooth non pris en charge')} — {t('smartCube.bluetoothUnavailableDesc', 'Utilisez Chrome, Edge, Brave ou Bluefy sur iOS.')}
              </span>
            </div>
          )}

          <div className="rounded-xl bg-[#202629] border border-[#394144] p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${
                  connectionStatus === 'connected'
                    ? 'bg-[#252b2e] border-[#385a49] text-[#9eb5aa]'
                    : connectionStatus === 'error'
                    ? 'bg-[#252b2e] border-rose-900/60 text-rose-300'
                    : 'bg-[#252b2e] border-[#394144] text-slate-400'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    connectionStatus === 'connected'
                      ? 'bg-[#9eb5aa]'
                      : connectionStatus === 'connecting'
                      ? 'bg-amber-400'
                      : connectionStatus === 'error'
                      ? 'bg-rose-500'
                      : 'bg-slate-500'
                  }`}
                />
                <span>
                  {connectionStatus === 'connected'
                    ? t('smartCube.status.connected', 'Connecté')
                    : connectionStatus === 'connecting'
                    ? t('smartCube.status.connecting', 'Connexion...')
                    : connectionStatus === 'error'
                    ? t('smartCube.status.error', 'Erreur')
                    : t('smartCube.status.disconnected', 'Non connecté')}
                </span>
              </span>
              {connectionStatus === 'connected' && typeof batteryLevel === 'number' && (
                <span className="text-xs font-mono text-slate-300">{batteryLevel}%</span>
              )}
              {connectionStatus === 'error' && errorMessage && (
                <span className="text-xs text-rose-300">{errorMessage}</span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={openMacModal}
                className="min-h-9 px-2.5 rounded-lg bg-[#252b2e] border border-[#41494c] hover:border-[#9eb5aa] text-xs font-semibold text-slate-200 cursor-pointer"
              >
                {t('smartCube.action.changeMac', 'MAC')}
              </button>
              <button
                type="button"
                onClick={handleConnectClick}
                disabled={!isBluetoothSupported || connectionStatus === 'connecting'}
                className={`min-h-9 px-3.5 rounded-lg text-xs font-bold border cursor-pointer ${
                  connectionStatus === 'connected'
                    ? 'bg-[#252b2e] border-[#56615e] text-slate-200 hover:border-rose-400'
                    : 'bg-[#9eb5aa] border-[#9eb5aa] text-[#1b2023] hover:bg-[#b0c6bc]'
                } ${!isBluetoothSupported ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                {connectionStatus === 'connected'
                  ? t('smartCube.action.disconnect', 'Déconnecter')
                  : connectionStatus === 'connecting'
                  ? t('smartCube.action.connecting', 'Connexion...')
                  : t('smartCube.action.connect', 'Connecter cube')}
              </button>
            </div>
          </div>

          {(smartTimerStatus === 'scrambling' || smartTimerStatus === 'idle' || smartTimerStatus === 'solved') && (
            <div className="rounded-xl bg-[#202629] border border-[#394144] p-3.5 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-bold uppercase tracking-wider text-[#9eb5aa]">
                    {t('smartCube.telemetry.scramble', 'Mélange')}
                  </span>
                  {smartTimerStatus === 'scrambling' && (
                    <span className="px-1.5 py-0.5 rounded font-mono text-[10px] font-bold bg-[#252b2e] border border-[#41494c] text-slate-300">
                      {smartScrambleIndex}/{activeScrambleTokens.length}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  {smartTimerStatus === 'scrambling' && (
                    <button
                      type="button"
                      onClick={() => newScramble(scrambleText, { autoInspect: true, targetPhase: 'cross_u' })}
                      className="min-h-8 px-2.5 rounded bg-[#252b2e] border border-[#41494c] hover:border-[#9eb5aa] text-[11px] font-semibold text-slate-200 cursor-pointer"
                    >
                      {t('smartCube.action.inspect', 'Passer')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={armSmartCubeCross}
                    className="min-h-8 px-2.5 rounded bg-[#252b2e] border border-[#41494c] hover:border-[#9eb5aa] text-[11px] font-semibold text-[#f0f1ed] cursor-pointer"
                  >
                    {t('app.daily.action.retry', 'Nouvel essai')}
                  </button>
                </div>
              </div>

              {smartTimerStatus === 'scrambling' && smartScrambleError && (
                <div className="px-2.5 py-1 rounded-lg bg-[#2f2224] border border-rose-900/70 text-rose-200 text-xs flex items-center justify-between">
                  <span>{t('smartCube.scramble.wrongMove', 'Mouvement incorrect')}</span>
                  <span className="font-mono font-bold px-2 py-0.5 rounded bg-rose-900/80 text-white">{smartScrambleError}</span>
                </div>
              )}

              <div className="flex flex-wrap gap-1.5">
                {visibleScrambleTokens.map(({ moveToken, idx }) => {
                  const isDone = smartTimerStatus === 'scrambling' ? idx < smartScrambleIndex : smartTimerStatus === 'solved';
                  const isCurrent = smartTimerStatus === 'scrambling' && idx === smartScrambleIndex;
                  const isHalfDone = isCurrent && smartScrambleSubStep === 1;
                  return (
                    <span
                      key={`${moveToken}-${idx}`}
                      className={`inline-flex items-center px-2 py-0.5 rounded border font-mono text-xs sm:text-sm font-semibold ${
                        isDone
                          ? 'text-slate-500 border-transparent'
                          : isCurrent
                          ? smartScrambleError
                            ? 'bg-rose-900/60 text-rose-200 border-rose-500/70'
                            : 'bg-[#303a37] text-white border-[#9eb5aa]'
                          : 'text-slate-300 border-transparent'
                      }`}
                    >
                      <span>{moveToken}</span>
                      {isHalfDone && <span className="ml-0.5 text-[9px] text-amber-200">½</span>}
                    </span>
                  );
                })}
              </div>
            </div>
          )}

          <div className="relative h-64 sm:h-80 w-full rounded-xl bg-[#1b2023] border border-[#394144] overflow-hidden touch-none">
            <div className="absolute top-2.5 left-2.5 right-2.5 z-10 flex items-center justify-between pointer-events-none">
              <button
                type="button"
                onClick={() => toggleGyroActive()}
                className={`pointer-events-auto px-2.5 min-h-8 rounded-md text-[11px] font-semibold border cursor-pointer ${
                  isGyroActive
                    ? 'bg-[#202629] border-[#385a49] text-[#9eb5aa]'
                    : 'bg-[#202629] border-[#394144] text-slate-400'
                }`}
              >
                {t('smartCube.telemetry.gyroToggle', 'Gyro')}: {isGyroActive ? t('smartCube.telemetry.gyroActive', 'Actif') : t('smartCube.telemetry.gyroInactive', 'Inactif')}
              </button>
              <button
                type="button"
                onClick={recalibrateGyro}
                className="pointer-events-auto px-2.5 min-h-8 rounded-md bg-[#202629] border border-[#394144] hover:border-[#9eb5aa] text-[11px] font-semibold text-[#f0f1ed] cursor-pointer"
              >
                {t('smartCube.action.recalibrateShort', 'Recentrer')}
              </button>
            </div>

            <Canvas
              role="img"
              aria-label={t('smartCube.view3d', 'Vue 3D temps réel')}
              camera={{ position: [3.8, 4.2, 5.5], fov: 62 }}
            >
              <CubeLighting />
              <DailyCrossSmartScene controlsRef={smartControlsRef} />
              <TrackballControls ref={smartControlsRef} noPan noZoom rotateSpeed={4} />
            </Canvas>
          </div>

          {smartTimerStatus === 'scrambling' && (
            <div className="rounded-xl bg-[#202629] border border-[#394144] p-3 text-xs text-slate-300">
              {t('app.daily.cross.smartCubeHint', 'Mélangez puis réalisez uniquement la croix blanche en haut (face U)')}
            </div>
          )}

          {(smartTimerStatus === 'inspecting' || smartTimerStatus === 'scrambled') && (
            <div className="rounded-xl bg-[#202629] border border-[#394144] p-4 flex flex-col items-center gap-1.5">
              <div className="text-xs font-semibold text-slate-300">
                {smartTimerStatus === 'inspecting'
                  ? t('smartCube.timer.inspecting', 'Inspection WCA')
                  : t('smartCube.timer.scrambled', 'Cube mélangé')}
              </div>
              <div className="text-4xl font-mono font-extrabold text-amber-200">
                {smartTimerStatus === 'inspecting' ? `${inspectionRemainingSec.toFixed(1)}s` : '0.00'}
              </div>
              <div className="text-[11px] text-[#94a3b8]">
                {t('smartCube.telemetry.waitingMove', 'En attente du premier mouvement')}
              </div>
            </div>
          )}

          {smartTimerStatus === 'solving' && (
            <div className="rounded-xl bg-[#202629] border border-[#394144] p-3.5 flex items-baseline justify-between">
              <div className="text-4xl font-mono font-extrabold text-white">
                {formatTimerValue(smartTickMs)}
              </div>
              <div className="font-mono text-sm font-bold text-[#9eb5aa]">
                HTM {liveSmartHtm}
              </div>
            </div>
          )}

          {crossResult && crossResult.source === 'smart_cube' && (
            <div className="rounded-xl bg-[#202d28] border border-[#385a49] p-4 flex flex-wrap items-center justify-between gap-2" role="status">
              <div>
                <div className="flex items-center gap-1.5 text-emerald-300 font-bold text-sm">
                  <Check size={16} />
                  <span>{t('app.daily.cross.solvedBanner', 'Croix blanche résolue !')}</span>
                </div>
                <div className="font-mono text-xs text-[#f0f1ed] mt-0.5">
                  {t('app.daily.cross.solvedSummary', {
                    time: formatTimerValue(crossResult.timeMs),
                    htm: crossResult.htm,
                    defaultValue: `${formatTimerValue(crossResult.timeMs)} · ${crossResult.htm} coups HTM`
                  })}
                </div>
              </div>
              <button
                type="button"
                onClick={armSmartCubeCross}
                className="min-h-9 px-4 rounded-lg bg-[#9eb5aa] hover:bg-[#b9c9bf] text-[#1b2023] text-xs font-bold cursor-pointer"
              >
                {t('app.daily.action.retry', 'Nouvel essai')}
              </button>
            </div>
          )}

          <MacAddressModal
            isOpen={isMacModalOpen}
            initialMac={macAddress ?? (loadCachedMac() || '')}
            onClose={closeMacModal}
            onSaveAndConnect={handleSaveMacAndConnect}
            onForget={clearMac}
          />
        </div>
      )}

      {/* Résolution 3D pas à pas de la croix optimale (sans annotation textuelle automatique) */}
      {shouldLoadOptimalCross && (
        <OptimalCrossPlayer
          scramble={scrambleText}
          userCrossMovesCount={crossResult?.htm ?? crossRecord?.bestMoveCount ?? null}
          optimalCross={optimalCross}
          isLoading={optimalLoading}
          error={optimalError}
        />
      )}
    </div>
  );
}

export default DailyCrossView;
