// src/components/Daily/DailyFewestView.jsx
// Défi Daily Less Than X Moves (/play/daily/fewest/) : Cube virtuel 3D uniquement.
// Mélange masqué (3 à 6 coups), Reset illimité, comptage HTM et validation <= X coups.
import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Canvas } from '@react-three/fiber';
import { TrackballControls } from '@react-three/drei';
import confetti from 'canvas-confetti';
import {
  ArrowLeftBox,
  Check,
  Globe,
  Grid,
  Lock,
  Unlock
} from '@getpapillon/papicons';
import { RubiksCube } from '../RubiksCube';
import { CubeLighting } from '../CubeLighting';
import { CameraMapper } from '../CameraMapper';
import { CustomLockControls } from '../LockCamera';
import { MoveButton } from '../MoveButton';
import { useCubeStore } from '../../store/useCubeStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import { useDailyHistoryStore } from '../../store/useDailyHistoryStore';
import { getMoveParams } from '../../utils/algoParser';
import { CubeStateSimulator, SOLVED_FACELETS } from '../../utils/cubeMath';
import { computeMoveMetrics, rotationToCanonicalMove } from '../../utils/virtualMoveMetrics';
import { formatTimerValue } from '../../utils/timerUtils';
import { playCubeTurnSound, playSolveVictorySound } from '../../utils/audioSystem';

const FEWEST_KEYBOARD_MAPPING = Object.freeze({
  r: 'R', R: "R'",
  l: 'L', L: "L'",
  u: 'U', U: "U'",
  d: 'D', D: "D'",
  f: 'F', F: "F'",
  b: 'B', B: "B'",
  m: 'M', M: "M'"
});

export function DailyFewestView({
  dateKey,
  challenge = null,
  isLoading = false,
  error = null,
  dayRecord = null
}) {
  const { t } = useTranslation();

  // Ne jamais exposer le scramble dans le DOM ou les attributs
  const internalScramble = challenge?.scramble || '';
  const targetMoves = typeof challenge?.targetMoves === 'number' ? challenge.targetMoves : null;

  const recordFewestAttempt = useDailyHistoryStore(state => state.recordFewestAttempt);

  const [isMobile, setIsMobile] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < 768
  );
  const [touchOnly, setTouchOnly] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < 768
  );
  const [isLocked, setIsLocked] = useState(false);

  const [moveLog, setMoveLog] = useState([]);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const [solveOutcome, setSolveOutcome] = useState(null); // null | { htm, won, timeMs }

  const controlsRef = useRef(null);
  const simRef = useRef(new CubeStateSimulator(SOLVED_FACELETS));
  const startTimeRef = useRef(0);
  const rafRef = useRef(null);
  const moveLogRef = useRef([]);
  const isSolvedRef = useRef(false);

  const cameraMapping = useCubeStore(state => state.cameraMapping);
  const activeRotation = useCubeStore(state => state.activeRotation);
  const cameraSpeed = useSettingsStore(state => state.cameraSpeed);

  const liveMetrics = useMemo(() => computeMoveMetrics(moveLog), [moveLog]);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const setupHiddenScrambledCube = useCallback(() => {
    if (!internalScramble) return;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);

    const store = useCubeStore.getState();
    store.initCube(3);
    const tokens = internalScramble.trim().split(/\s+/).filter(Boolean);
    for (const token of tokens) {
      const params = getMoveParams(token, 3);
      if (!params) continue;
      for (let i = 0; i < params.quarterTurns; i += 1) {
        store.startRotation(params.axis, params.value, params.direction);
      }
    }
    store.snapQueue(0);

    const sim = new CubeStateSimulator(SOLVED_FACELETS);
    sim.applyMoves(internalScramble);
    simRef.current = sim;

    moveLogRef.current = [];
    isSolvedRef.current = false;
    startTimeRef.current = 0;
    setMoveLog([]);
    setElapsedMs(0);
    setIsRunning(false);
    setSolveOutcome(null);
  }, [internalScramble]);

  useEffect(() => {
    if (internalScramble) {
      setupHiddenScrambledCube();
    }
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      try {
        useCubeStore.getState().initCube(3);
      } catch {
        // Ignore en environnement Node sans WebGL
      }
    };
  }, [internalScramble, setupHiddenScrambledCube]);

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

  const applyVirtualAxisRotation = useCallback((axis, sliceArr, direction) => {
    if (!internalScramble || isSolvedRef.current || targetMoves === null) return;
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

    if (simRef.current.isSolved()) {
      isSolvedRef.current = true;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      const finalMs = startTimeRef.current > 0
        ? Math.max(10, Math.round(performance.now() - startTimeRef.current))
        : 10;
      const metrics = computeMoveMetrics(nextLog);
      const didWin = metrics.htm <= targetMoves;

      setElapsedMs(finalMs);
      setIsRunning(false);
      setSolveOutcome({
        htm: metrics.htm,
        won: didWin,
        timeMs: finalMs
      });

      if (didWin) {
        try {
          confetti({ particleCount: 90, spread: 70, origin: { y: 0.6 } });
          playSolveVictorySound();
        } catch {
          // Ignore en environnement Node/jsdom
        }
      }

      recordFewestAttempt(dateKey, {
        targetMoves,
        moveCount: metrics.htm,
        solved: didWin,
        completedAt: Date.now()
      });
    }
  }, [
    internalScramble,
    targetMoves,
    isRunning,
    activeRotation,
    recordFewestAttempt,
    dateKey
  ]);

  const handleSwipeMove = useCallback((axis, value, direction) => {
    applyVirtualAxisRotation(axis, value, direction);
  }, [applyVirtualAxisRotation]);

  const handleMove = useCallback((move) => {
    if (!internalScramble || isSolvedRef.current) return;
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
  }, [internalScramble, cameraMapping, applyVirtualAxisRotation]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA') {
        return;
      }
      const mapped = FEWEST_KEYBOARD_MAPPING[e.key];
      if (mapped) {
        handleMove(mapped);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleMove]);

  const fewestRecord = dayRecord?.fewest || null;

  if (isLoading) {
    return (
      <div className="daily-view-state rounded-xl bg-[#202629] border border-[#394144] p-6 text-center text-sm text-[#94a3b8]" role="status">
        {t('app.daily.loading', 'Génération du défi du jour…')}
      </div>
    );
  }

  if (error || !internalScramble || targetMoves === null) {
    return (
      <div className="daily-view-state rounded-xl bg-[#2b2123] border border-rose-900/60 p-5 text-sm text-rose-200" role="alert">
        {error?.message || t('app.daily.loadError', 'Impossible de générer le défi du jour.')}
      </div>
    );
  }

  const isOverTarget = liveMetrics.htm > targetMoves;

  return (
    <div className="daily-challenge-shell daily-fewest-view flex flex-col gap-3 w-full">
      {/* Barre de contrôle compacte mobile-first : Objectif <= X, HTM en direct, Reset, Tactile/Boutons, Verrou */}
      <div className="daily-fewest-bar rounded-xl bg-[#202629] border border-[#394144] p-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="px-2.5 py-1 rounded-lg bg-[#263831] border border-[#4e7a67] text-xs font-extrabold font-mono text-[#e7f3ed]">
            {t('app.daily.fewest.targetBadge', {
              target: targetMoves,
              defaultValue: `Objectif ≤ ${targetMoves} coups`
            })}
          </span>
          <span
            className={`px-2.5 py-1 rounded-lg border text-xs font-extrabold font-mono ${
              isOverTarget
                ? 'bg-[#2f2224] border-rose-700/70 text-rose-300'
                : 'bg-[#252b2e] border-[#41494c] text-[#9eb5aa]'
            }`}
          >
            {t('app.daily.fewest.liveHtm', {
              count: liveMetrics.htm,
              defaultValue: `${liveMetrics.htm} HTM`
            })}
          </span>
          {fewestRecord?.bestMoveCount !== null && fewestRecord?.bestMoveCount !== undefined && (
            <span className="px-2.5 py-1 rounded-lg bg-[#1b2023] border border-[#394144] text-[11px] font-mono text-slate-300">
              {t('app.daily.fewest.bestHtm', 'Meilleur')}: {fewestRecord.bestMoveCount}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={setupHiddenScrambledCube}
            className="inline-flex items-center gap-1.5 min-h-10 px-3 rounded-lg bg-[#9eb5aa] hover:bg-[#b9c9bf] text-[#1b2023] text-xs font-bold cursor-pointer"
          >
            <ArrowLeftBox size={15} />
            <span>{t('app.daily.action.reset', 'Reset')}</span>
          </button>
          <button
            type="button"
            onClick={() => setTouchOnly(prev => !prev)}
            className={`inline-flex items-center gap-1.5 min-h-10 px-3 rounded-lg border text-xs font-bold cursor-pointer ${
              touchOnly
                ? 'bg-[#263831] border-[#4e7a67] text-[#e7f3ed]'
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

      {/* Indication règle (sans révéler le scramble) */}
      <div className="px-3 py-1.5 rounded-lg bg-[#202629] border border-[#394144] text-xs text-[#94a3b8] text-center">
        {t('app.daily.fewest.hiddenScrambleNotice', {
          target: targetMoves,
          defaultValue: `Mélange masqué — résolvez en ${targetMoves} coups HTM ou moins`
        })}
      </div>

      {/* Scène 3D scopée .daily-3d-stage */}
      <div className={`daily-3d-stage ${!touchOnly ? 'daily-3d-stage--buttons' : ''}`}>
        <div className="daily-3d-hud">
          <div className="daily-3d-hud-timer font-mono font-extrabold text-xl sm:text-2xl text-white">
            {formatTimerValue(elapsedMs)}
          </div>
          <div className="daily-3d-hud-metrics font-mono text-xs sm:text-sm font-bold text-[#9eb5aa]">
            HTM {liveMetrics.htm} / ≤{targetMoves}
          </div>
        </div>

        {solveOutcome && (
          <div
            className={`daily-3d-result-banner ${
              solveOutcome.won ? 'daily-3d-result-banner--win' : 'daily-3d-result-banner--retry'
            }`}
            role="status"
            aria-live="polite"
          >
            {solveOutcome.won ? (
              <>
                <div className="flex items-center gap-2 text-emerald-300 font-bold text-sm">
                  <Check size={18} />
                  <span>{t('app.daily.fewest.winTitle', 'Défi réussi !')}</span>
                </div>
                <div className="font-mono text-xs text-[#f0f1ed]">
                  {t('app.daily.fewest.winDesc', {
                    htm: solveOutcome.htm,
                    target: targetMoves,
                    defaultValue: `Résolu en ${solveOutcome.htm} HTM (objectif ≤ ${targetMoves}).`
                  })}
                </div>
              </>
            ) : (
              <>
                <div className="font-bold text-sm text-amber-200">
                  {t('app.daily.fewest.overTargetTitle', {
                    htm: solveOutcome.htm,
                    defaultValue: `Cube résolu en ${solveOutcome.htm} coups HTM`
                  })}
                </div>
                <div className="text-xs text-slate-300">
                  {t('app.daily.fewest.overTargetDesc', {
                    target: targetMoves,
                    defaultValue: `L’objectif est ≤ ${targetMoves} coups. Cliquez sur Reset pour réessayer.`
                  })}
                </div>
              </>
            )}
            <button
              type="button"
              onClick={setupHiddenScrambledCube}
              className="min-h-9 px-3.5 rounded-lg bg-[#9eb5aa] hover:bg-[#b9c9bf] text-[#1b2023] text-xs font-bold cursor-pointer"
            >
              {t('app.daily.action.reset', 'Reset')}
            </button>
          </div>
        )}

        <div
          className="daily-3d-canvas-wrap"
          role="group"
          aria-label={t('game.cubeCanvasLabel', { size: 3 })}
          aria-describedby="daily-fewest-canvas-help"
        >
          <p id="daily-fewest-canvas-help" className="sr-only">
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
    </div>
  );
}

export default DailyFewestView;
