// src/components/Daily/DailyScrambleView.jsx
// Défi Daily Scramble (/play/daily/scramble/) : Timer classique + Smart-Cube 3D avec analyse complète.
import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import * as THREE from 'three';
import { Canvas, useFrame } from '@react-three/fiber';
import { TrackballControls } from '@react-three/drei';
import { AlertTriangle, Check, Clock, Play, Sparkles } from '@getpapillon/papicons';
import { ScrambleNetPreview } from '../ScrambleNetPreview';
import { RubiksCube } from '../RubiksCube';
import { CubeLighting } from '../CubeLighting';
import { MacAddressModal } from '../SmartCube/MacAddressModal';
import { F2LBreakdownView } from '../SmartCube/F2LBreakdownView';
import { useCubeStore } from '../../store/useCubeStore';
import {
  useSmartCubeStore,
  CFOP_PHASE_ORDER,
  CFOP_PHASE_NAMES
} from '../../store/useSmartCubeStore';
import { useDailyHistoryStore } from '../../store/useDailyHistoryStore';
import { loadCachedMac } from '../../utils/smartCube/macAddressUtils';
import {
  buildSolveAnalysis,
  getSolveElapsedMs,
  getSolveMoveCount,
  getSolveTps
} from '../../utils/smartCube/solveMetrics';
import { formatTimerValue } from '../../utils/timerUtils';
import { playTimerBeep, playSolveVictorySound } from '../../utils/audioSystem';
import { paths } from '../../routes/routeConfig';

const PHASE_BADGE_STYLES = {
  cross: 'border-[#41494c] bg-[#252b2e] text-sky-300',
  f2l: 'border-[#41494c] bg-[#252b2e] text-[#9eb5aa]',
  oll: 'border-[#41494c] bg-[#252b2e] text-amber-300',
  pll: 'border-[#41494c] bg-[#252b2e] text-violet-300'
};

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

function DailySmartCubeScene({ controlsRef }) {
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

function formatAttemptDisplay(attempt) {
  if (!attempt) return '--';
  const penalty = attempt.penalty === 'dnf' ? 'DNF' : attempt.penalty === '+2' ? '+2' : null;
  return formatTimerValue(attempt.timeMs, penalty);
}

function getEffectiveMs(attempt) {
  if (!attempt || attempt.penalty === 'dnf') return Infinity;
  return attempt.penalty === '+2' ? attempt.timeMs + 2000 : attempt.timeMs;
}

export function DailyScrambleView({
  dateKey,
  challenge = null,
  isLoading = false,
  error = null,
  dayRecord = null
}) {
  const { t } = useTranslation();

  const recordScrambleAttempt = useDailyHistoryStore(state => state.recordScrambleAttempt);
  const updateLatestScramblePenalty = useDailyHistoryStore(state => state.updateLatestScramblePenalty);

  const [playMode, setPlayMode] = useState('timer'); // 'timer' | 'smart_cube'
  const [currentAttempt, setCurrentAttempt] = useState(null);
  const [lastSmartSolve, setLastSmartSolve] = useState(null);

  // --- Timer mode state ---
  const [timerStatus, setTimerStatus] = useState('idle'); // 'idle' | 'holding' | 'ready' | 'running'
  const [displayTime, setDisplayTime] = useState(0);
  const timerStatusRef = useRef('idle');
  const holdTimeoutRef = useRef(null);
  const startTimeRef = useRef(0);
  const rafRef = useRef(null);
  const justStoppedRef = useRef(false);

  const updateTimerStatus = useCallback((nextStatus) => {
    timerStatusRef.current = nextStatus;
    setTimerStatus(nextStatus);
  }, []);

  // --- Smart-Cube store subscriptions ---
  const controlsRef = useRef(null);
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
  const smartMoveCount = useSmartCubeStore(state => state.moveCount);
  const smartCurrentTps = useSmartCubeStore(state => state.currentTps);
  const smartFinalTps = useSmartCubeStore(state => state.finalTps);
  const smartMoveHistory = useSmartCubeStore(state => state.moveHistory);
  const smartScrambleMoves = useSmartCubeStore(state => state.scrambleMoves);
  const smartScrambleIndex = useSmartCubeStore(state => state.scrambleIndex);
  const smartScrambleSubStep = useSmartCubeStore(state => state.scrambleSubStep);
  const smartScrambleError = useSmartCubeStore(state => state.scrambleError);
  const currentPhase = useSmartCubeStore(state => state.currentPhase);
  const phaseSplits = useSmartCubeStore(state => state.phaseSplits);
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
  const updateSolvePenalty = useSmartCubeStore(state => state.updateSolvePenalty);

  const [smartTickMs, setSmartTickMs] = useState(0);
  const [inspectionElapsedMs, setInspectionElapsedMs] = useState(0);

  const scrambleText = challenge?.scramble || '';

  // Nettoyage global au démontage
  useEffect(() => {
    return () => {
      clearTimeout(holdTimeoutRef.current);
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

  // Boucle RAF Timer classique
  useEffect(() => {
    if (timerStatus !== 'running') return undefined;
    const update = () => {
      setDisplayTime(performance.now() - startTimeRef.current);
      rafRef.current = requestAnimationFrame(update);
    };
    rafRef.current = requestAnimationFrame(update);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [timerStatus]);

  const stopClassicTimer = useCallback(() => {
    if (timerStatusRef.current !== 'running') return;
    playTimerBeep('stop');
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    clearTimeout(holdTimeoutRef.current);
    const finalMs = Math.max(10, Math.round(performance.now() - startTimeRef.current));
    setDisplayTime(finalMs);
    updateTimerStatus('idle');
    justStoppedRef.current = true;

    const attempt = {
      timeMs: finalMs,
      penalty: 'none',
      moveCount: 0,
      tps: 0,
      source: 'timer',
      timestamp: Date.now()
    };
    setCurrentAttempt(attempt);
    recordScrambleAttempt(dateKey, attempt);
  }, [dateKey, recordScrambleAttempt, updateTimerStatus]);

  const beginHold = useCallback(() => {
    if (playMode !== 'timer' || isLoading || !scrambleText) return;
    if (timerStatusRef.current === 'running') {
      stopClassicTimer();
      return;
    }
    justStoppedRef.current = false;
    updateTimerStatus('holding');
    setDisplayTime(0);
    clearTimeout(holdTimeoutRef.current);
    holdTimeoutRef.current = setTimeout(() => {
      if (timerStatusRef.current === 'holding') {
        updateTimerStatus('ready');
      }
    }, 300);
  }, [playMode, isLoading, scrambleText, stopClassicTimer, updateTimerStatus]);

  const releaseHold = useCallback(() => {
    clearTimeout(holdTimeoutRef.current);
    if (justStoppedRef.current) {
      justStoppedRef.current = false;
      if (timerStatusRef.current === 'holding' || timerStatusRef.current === 'ready') {
        updateTimerStatus('idle');
      }
      return;
    }
    if (timerStatusRef.current === 'ready') {
      playTimerBeep('start');
      startTimeRef.current = performance.now();
      updateTimerStatus('running');
    } else if (timerStatusRef.current === 'holding') {
      updateTimerStatus('idle');
    }
  }, [updateTimerStatus]);

  const cancelHold = useCallback(() => {
    clearTimeout(holdTimeoutRef.current);
    justStoppedRef.current = false;
    if (timerStatusRef.current === 'holding' || timerStatusRef.current === 'ready') {
      updateTimerStatus('idle');
    }
  }, [updateTimerStatus]);

  // Raccourcis clavier (Espace) pour le mode Timer uniquement
  useEffect(() => {
    if (playMode !== 'timer') return undefined;

    const onKeyDown = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA') {
        return;
      }
      if (timerStatusRef.current === 'running') {
        e.preventDefault();
        stopClassicTimer();
        return;
      }
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        if (document.activeElement && document.activeElement.tagName === 'BUTTON') {
          document.activeElement.blur();
        }
        beginHold();
      }
    };

    const onKeyUp = (e) => {
      if (e.code === 'Space') {
        e.preventDefault();
        releaseHold();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [playMode, beginHold, releaseHold, stopClassicTimer]);

  // Armement Smart-Cube à l'entrée dans le mode smart_cube
  const armSmartCube = useCallback(() => {
    if (!scrambleText) return;
    try {
      useCubeStore.getState().initCube(3);
    } catch {
      // Ignore en environnement Node
    }
    useSmartCubeStore.getState().startScrambleTracking(scrambleText, {
      autoInspect: true,
      targetPhase: 'full'
    });
    prevSmartStatusRef.current = 'scrambling';
    isArmedRef.current = true;
    setLastSmartSolve(null);
  }, [scrambleText]);

  useEffect(() => {
    if (playMode === 'smart_cube' && scrambleText) {
      armSmartCube();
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
  }, [playMode, scrambleText, armSmartCube]);

  // Chronos live Smart-Cube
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

  // Enregistrement automatique lors de la transition solving -> solved armée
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
      try {
        playSolveVictorySound();
      } catch {
        // Fallback sécurisé
      }

      const solves = useSmartCubeStore.getState().sessionSolves || [];
      const latestSolve = solves.length > 0 ? solves[solves.length - 1] : null;
      const attempt = {
        timeMs: latestSolve ? getSolveElapsedMs(latestSolve) : Math.max(1, smartElapsedMs),
        penalty: latestSolve?.penalty === '+2' ? '+2' : latestSolve?.penalty === 'dnf' ? 'dnf' : 'none',
        moveCount: latestSolve ? getSolveMoveCount(latestSolve) : smartMoveCount,
        tps: latestSolve ? getSolveTps(latestSolve) : (smartFinalTps ?? 0),
        source: 'smart_cube',
        timestamp: latestSolve?.timestamp || Date.now()
      };

      setLastSmartSolve(latestSolve);
      setCurrentAttempt(attempt);
      recordScrambleAttempt(dateKey, attempt);
    }

    prevSmartStatusRef.current = smartTimerStatus;
  }, [
    playMode,
    smartTimerStatus,
    smartElapsedMs,
    smartMoveCount,
    smartFinalTps,
    dateKey,
    recordScrambleAttempt
  ]);

  const handleSwitchMode = (nextMode) => {
    if (nextMode === playMode) return;
    clearTimeout(holdTimeoutRef.current);
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    updateTimerStatus('idle');
    setDisplayTime(0);
    setCurrentAttempt(null);
    setLastSmartSolve(null);
    setPlayMode(nextMode);
  };

  const handleTogglePenalty = (penaltyType) => {
    if (!currentAttempt) return;
    const nextPenalty = currentAttempt.penalty === penaltyType ? 'none' : penaltyType;
    const updatedSnapshot = { ...currentAttempt, penalty: nextPenalty };
    setCurrentAttempt(updatedSnapshot);
    updateLatestScramblePenalty(dateKey, currentAttempt.timestamp, nextPenalty, updatedSnapshot);
    if (lastSmartSolve?.id) {
      updateSolvePenalty(lastSmartSolve.id, nextPenalty);
      setLastSmartSolve(prev => (prev ? { ...prev, penalty: nextPenalty } : prev));
    }
  };

  const handleRetryTimer = () => {
    clearTimeout(holdTimeoutRef.current);
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    updateTimerStatus('idle');
    setDisplayTime(0);
    setCurrentAttempt(null);
  };

  const handleRetrySmartCube = () => {
    setCurrentAttempt(null);
    setLastSmartSolve(null);
    armSmartCube();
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

  const scrambleRecord = dayRecord?.scramble || null;
  const firstAttempt = scrambleRecord?.firstAttempt || null;
  const bestAttempt = scrambleRecord?.bestAttempt || null;
  const attemptsCount = scrambleRecord?.attemptsCount || 0;

  const deltaText = useMemo(() => {
    if (!firstAttempt || !bestAttempt) return null;
    const effFirst = getEffectiveMs(firstAttempt);
    const effBest = getEffectiveMs(bestAttempt);
    if (!Number.isFinite(effFirst) || !Number.isFinite(effBest)) return null;
    const diff = effBest - effFirst;
    if (diff >= 0) return null;
    return `-${(Math.abs(diff) / 1000).toFixed(2)}s`;
  }, [firstAttempt, bestAttempt]);

  const smartAnalysis = useMemo(() => {
    if (!lastSmartSolve) return null;
    return buildSolveAnalysis(lastSmartSolve, smartMoveHistory);
  }, [lastSmartSolve, smartMoveHistory]);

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
    <div className="daily-challenge-shell daily-scramble-view flex flex-col gap-4 w-full">
      {/* Cartes récapitulatives 1er essai / Meilleur essai / Essais */}
      <div className="daily-summary-grid grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div className="daily-summary-card rounded-xl bg-[#202629] border border-[#394144] p-3.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#94a3b8]">
            {t('app.daily.scramble.firstAttempt', '1er essai')}
          </div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-mono font-extrabold text-[#f0f1ed]">
              {firstAttempt ? formatAttemptDisplay(firstAttempt) : '--'}
            </span>
            {firstAttempt && (
              <span className="px-2 py-0.5 rounded bg-[#252b2e] border border-[#41494c] text-[10px] font-semibold text-[#9eb5aa]">
                {firstAttempt.source === 'smart_cube'
                  ? t('app.daily.source.smartCube', 'Smart-Cube')
                  : t('app.daily.source.timer', 'Timer')}
              </span>
            )}
          </div>
          {!firstAttempt && (
            <div className="text-[11px] text-[#64748b] mt-0.5">
              {t('app.daily.scramble.noAttemptYet', 'Aucun essai')}
            </div>
          )}
        </div>

        <div className="daily-summary-card rounded-xl bg-[#202629] border border-[#394144] p-3.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#94a3b8]">
            {t('app.daily.scramble.bestAttempt', 'Meilleur essai')}
          </div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-mono font-extrabold text-[#9eb5aa]">
              {bestAttempt ? formatAttemptDisplay(bestAttempt) : '--'}
            </span>
            {bestAttempt && (
              <span className="px-2 py-0.5 rounded bg-[#252b2e] border border-[#41494c] text-[10px] font-semibold text-[#f0f1ed]">
                {bestAttempt.source === 'smart_cube'
                  ? t('app.daily.source.smartCube', 'Smart-Cube')
                  : t('app.daily.source.timer', 'Timer')}
              </span>
            )}
          </div>
          {deltaText && (
            <div className="text-[11px] font-mono font-bold text-emerald-300 mt-0.5">
              {t('app.daily.scramble.deltaImproved', { delta: deltaText, defaultValue: `${deltaText} vs 1er` })}
            </div>
          )}
        </div>

        <div className="daily-summary-card rounded-xl bg-[#202629] border border-[#394144] p-3.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#94a3b8]">
            {t('app.daily.scramble.attemptsCount', 'Essais')}
          </div>
          <div className="mt-1 text-2xl font-mono font-extrabold text-[#f0f1ed]">
            {attemptsCount}
          </div>
        </div>
      </div>

      {/* Sélecteur Timer vs Smart-Cube */}
      <div className="daily-mode-switch inline-flex self-start rounded-xl bg-[#202629] border border-[#394144] p-1 gap-1" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={playMode === 'timer'}
          onClick={() => handleSwitchMode('timer')}
          className={`inline-flex items-center gap-1.5 px-3.5 min-h-10 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
            playMode === 'timer'
              ? 'bg-[#9eb5aa] text-[#1b2023]'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          <Clock size={14} />
          <span>{t('app.daily.mode.timer', 'Timer')}</span>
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

      {/* MODE TIMER */}
      {playMode === 'timer' && (
        <div className="flex flex-col gap-3">
          <div className="rounded-xl bg-[#202629] border border-[#394144] p-4 flex flex-col lg:flex-row items-center justify-between gap-4">
            <div className="flex flex-col gap-1.5 text-center lg:text-left min-w-0">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#9eb5aa]">
                {t('smartCube.telemetry.scramble', 'Mélange')}
              </span>
              <div className="font-mono text-base sm:text-lg font-bold text-[#f0f1ed] select-text break-words">
                {scrambleText}
              </div>
            </div>
            <ScrambleNetPreview scramble={scrambleText} cellSize={13} className="shrink-0" />
          </div>

          {/* Zone chrono interactive */}
          <div
            role="button"
            tabIndex={0}
            aria-label={t('app.daily.scramble.timerAria', 'Zone du chronomètre Daily Scramble')}
            onPointerDown={(e) => {
              if (e.target.closest('button')) return;
              if (e.cancelable) e.preventDefault();
              beginHold();
            }}
            onPointerUp={() => releaseHold()}
            onPointerCancel={cancelHold}
            className={`daily-timer-arena rounded-2xl border px-4 py-10 sm:py-14 flex flex-col items-center justify-center gap-3 select-none touch-none transition-colors cursor-pointer ${
              timerStatus === 'ready'
                ? 'bg-[#202d28] border-emerald-500'
                : timerStatus === 'holding'
                ? 'bg-[#2b2220] border-rose-500'
                : timerStatus === 'running'
                ? 'bg-[#1b2023] border-[#9eb5aa]'
                : 'bg-[#202629] border-[#394144] hover:border-[#56615e]'
            }`}
          >
            <div
              className={`text-6xl sm:text-7xl font-mono font-extrabold tracking-tight leading-none ${
                timerStatus === 'ready'
                  ? 'text-emerald-300'
                  : timerStatus === 'holding'
                  ? 'text-rose-300'
                  : 'text-[#f0f1ed]'
              }`}
            >
              {currentAttempt && timerStatus === 'idle'
                ? formatAttemptDisplay(currentAttempt)
                : formatTimerValue(displayTime)}
            </div>

            <div className="text-xs font-medium text-[#94a3b8] text-center">
              {timerStatus === 'ready'
                ? t('app.daily.scramble.readyHint', 'Relâchez pour lancer le chrono')
                : timerStatus === 'running'
                ? t('app.daily.scramble.runningHint', 'Appuyez sur une touche ou touchez pour arrêter')
                : t('app.daily.scramble.holdHint', 'Maintenez Espace ou touchez pour démarrer')}
            </div>

            {currentAttempt && timerStatus === 'idle' && (
              <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => handleTogglePenalty('+2')}
                  className={`min-h-10 px-3.5 rounded-lg border text-xs font-bold cursor-pointer ${
                    currentAttempt.penalty === '+2'
                      ? 'bg-amber-600 border-amber-500 text-white'
                      : 'bg-[#252b2e] border-[#41494c] text-slate-200 hover:border-[#9eb5aa]'
                  }`}
                >
                  {t('smartCube.history.penaltyPlus2', '+2')}
                </button>
                <button
                  type="button"
                  onClick={() => handleTogglePenalty('dnf')}
                  className={`min-h-10 px-3.5 rounded-lg border text-xs font-bold cursor-pointer ${
                    currentAttempt.penalty === 'dnf'
                      ? 'bg-rose-700 border-rose-500 text-white'
                      : 'bg-[#252b2e] border-[#41494c] text-slate-200 hover:border-[#9eb5aa]'
                  }`}
                >
                  {t('smartCube.history.penaltyDnf', 'DNF')}
                </button>
                <button
                  type="button"
                  onClick={handleRetryTimer}
                  className="min-h-10 px-4 rounded-lg bg-[#9eb5aa] hover:bg-[#b9c9bf] text-[#1b2023] text-xs font-bold cursor-pointer"
                >
                  {t('app.daily.action.retry', 'Nouvel essai')}
                </button>
              </div>
            )}
          </div>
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

          {/* Barre connexion BLE */}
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
                <span className="text-xs font-mono text-slate-300">
                  {t('smartCube.telemetry.battery', 'Batterie')}: {batteryLevel}%
                </span>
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

          {/* Guide de mélange quotidien */}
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
                      onClick={() => newScramble(scrambleText, { autoInspect: true, targetPhase: 'full' })}
                      className="min-h-8 px-2.5 rounded bg-[#252b2e] border border-[#41494c] hover:border-[#9eb5aa] text-[11px] font-semibold text-slate-200 cursor-pointer"
                    >
                      {t('smartCube.action.inspect', 'Passer')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleRetrySmartCube}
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

          {/* Vue 3D Smart Cube */}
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
              <DailySmartCubeScene controlsRef={controlsRef} />
              <TrackballControls ref={controlsRef} noPan noZoom rotateSpeed={4} />
            </Canvas>
          </div>

          {/* Dock d'état Smart-Cube */}
          {smartTimerStatus === 'scrambling' && (
            <div className="rounded-xl bg-[#202629] border border-[#394144] p-3 text-xs text-slate-300 flex items-center justify-between">
              <span>{t('app.daily.scramble.armSmartCube', 'Mélangez le cube guidé puis résolvez')}</span>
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
            <div className="rounded-xl bg-[#202629] border border-[#394144] p-3.5 flex flex-col gap-2.5">
              <div className="flex items-baseline justify-between">
                <div className="text-4xl sm:text-5xl font-mono font-extrabold text-white">
                  {formatTimerValue(smartTickMs)}
                </div>
                <div className="flex items-center gap-3 font-mono text-xs text-slate-300">
                  <span><strong className="text-white">{smartMoveCount}</strong> {t('smartCube.telemetry.moves', 'mvt')}</span>
                  <span className="text-[#9eb5aa] font-bold">{smartCurrentTps.toFixed(2)} TPS</span>
                </div>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {CFOP_PHASE_ORDER.map((phase) => {
                  const split = phaseSplits?.[phase];
                  const isDone = Boolean(split);
                  const isCurrent = currentPhase === phase && !isDone;
                  return (
                    <div
                      key={phase}
                      className={`px-2 py-1.5 rounded-lg border text-center ${
                        isDone
                          ? 'bg-[#252b2e] border-[#385a49] text-[#9eb5aa]'
                          : isCurrent
                          ? 'bg-[#252b2e] border-[#9eb5aa] text-white'
                          : 'bg-[#1c2124] border-[#343c3f] text-slate-500'
                      }`}
                    >
                      <div className="text-[10px] font-bold uppercase">{CFOP_PHASE_NAMES[phase]}</div>
                      <div className="text-xs font-mono font-bold mt-0.5">
                        {isDone
                          ? (split.skipped ? t('smartCube.cfop.skipped', 'Ignorée') : `${(split.durationMs / 1000).toFixed(2)}s`)
                          : isCurrent
                          ? t('smartCube.cfop.inProgress', '...')
                          : '--'}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Analyse post-solve Smart-Cube */}
          {smartAnalysis && (
            <div className="rounded-xl bg-[#202629] border border-[#394144] p-4 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#252b2e] border border-[#385a49] text-[#9eb5aa] text-xs font-bold">
                    <Check size={13} />
                    <span>{t('smartCube.timer.solved', 'Terminé')}</span>
                  </span>
                  <span className="text-3xl font-mono font-extrabold text-white">
                    {formatAttemptDisplay(currentAttempt || { timeMs: smartAnalysis.totalMs, penalty: smartAnalysis.solve.penalty })}
                  </span>
                </div>
                <div className="flex items-center gap-3 font-mono text-xs text-slate-300">
                  <span><strong className="text-white">{smartAnalysis.moveCount}</strong> m</span>
                  <span><strong className="text-[#9eb5aa]">{smartAnalysis.tps.toFixed(2)}</strong> TPS</span>
                  <span>{t('smartCube.history.colFluency', 'Fluence')} <strong className="text-slate-200">{smartAnalysis.fluency}</strong></span>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {smartAnalysis.breakdown.map((item) => (
                  <div key={item.phase} className={`p-2 rounded-lg border ${PHASE_BADGE_STYLES[item.phase]}`}>
                    <div className="flex items-center justify-between text-[10px] font-bold">
                      <span>{item.name}</span>
                      <span className="font-mono">{item.skipped ? '0%' : `${item.pct}%`}</span>
                    </div>
                    <div className="text-sm font-mono font-extrabold text-white mt-0.5">
                      {item.skipped ? t('smartCube.cfop.skipped', 'Ignorée') : `${(item.durationMs / 1000).toFixed(2)}s`}
                    </div>
                    <div className="text-[10px] font-mono opacity-85 flex items-center justify-between">
                      <span>{item.moves}m</span>
                      <span>{item.tps.toFixed(1)}t/s</span>
                    </div>
                  </div>
                ))}
              </div>

              <F2LBreakdownView solve={smartAnalysis.solve} />

              {smartAnalysis.solve.analysis && (
                <div className="p-3 rounded-xl bg-[#1b2023] border border-[#394144] flex flex-col gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#9eb5aa]">
                    {t('smartCube.analysis.efficiencyTitle', 'Lookahead & Efficacité')}
                  </span>
                  <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                    {smartAnalysis.solve.analysis.inefficiencies && (
                      <span className="px-2 py-1 rounded bg-[#252b2e] border border-[#394144] text-slate-200">
                        {smartAnalysis.solve.analysis.inefficiencies.cancelledCount + smartAnalysis.solve.analysis.inefficiencies.redundantCount} {t('smartCube.analysis.inefficienciesShort', 'ineff.')}
                      </span>
                    )}
                    {smartAnalysis.solve.analysis.rotations && (
                      <span className={`px-2 py-1 rounded bg-[#252b2e] border border-[#394144] ${smartAnalysis.solve.analysis.rotations.f2lCount >= 3 ? 'text-amber-300' : 'text-slate-200'}`}>
                        {smartAnalysis.solve.analysis.rotations.count} rot. ({smartAnalysis.solve.analysis.rotations.f2lCount} F2L)
                      </span>
                    )}
                    {smartAnalysis.solve.analysis.detectedCases?.ollId && (
                      <span className="px-2 py-1 rounded bg-[#363222] border border-[#6b6036] text-amber-200">
                        OLL {smartAnalysis.solve.analysis.detectedCases.ollId.replace('foll_', '#')}
                      </span>
                    )}
                    {smartAnalysis.solve.analysis.detectedCases?.pllId && (
                      <span className="px-2 py-1 rounded bg-[#2e2a3a] border border-[#574c75] text-violet-200 uppercase">
                        PLL {smartAnalysis.solve.analysis.detectedCases.pllId.replace('pll_', '')}
                      </span>
                    )}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-1.5">
                  {currentAttempt && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleTogglePenalty('+2')}
                        className={`min-h-9 px-3 rounded-lg border text-xs font-bold cursor-pointer ${
                          currentAttempt.penalty === '+2'
                            ? 'bg-amber-600 border-amber-500 text-white'
                            : 'bg-[#252b2e] border-[#41494c] text-slate-200'
                        }`}
                      >
                        +2
                      </button>
                      <button
                        type="button"
                        onClick={() => handleTogglePenalty('dnf')}
                        className={`min-h-9 px-3 rounded-lg border text-xs font-bold cursor-pointer ${
                          currentAttempt.penalty === 'dnf'
                            ? 'bg-rose-700 border-rose-500 text-white'
                            : 'bg-[#252b2e] border-[#41494c] text-slate-200'
                        }`}
                      >
                        DNF
                      </button>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {typeof smartAnalysis.solve.solveNumber === 'number' && (
                    <Link
                      to={paths.smartCubeReplay(smartAnalysis.solve.solveNumber)}
                      className="min-h-9 inline-flex items-center gap-1.5 px-3.5 rounded-lg bg-[#252b2e] border border-[#41494c] hover:border-[#9eb5aa] text-xs font-semibold text-[#f0f1ed]"
                    >
                      <Play size={13} className="text-[#9eb5aa]" />
                      <span>{t('smartCube.replay.openPage', 'Replay 3D')}</span>
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={handleRetrySmartCube}
                    className="min-h-9 px-4 rounded-lg bg-[#9eb5aa] hover:bg-[#b9c9bf] text-[#1b2023] text-xs font-bold cursor-pointer"
                  >
                    {t('app.daily.action.retry', 'Nouvel essai')}
                  </button>
                </div>
              </div>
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
    </div>
  );
}

export default DailyScrambleView;
