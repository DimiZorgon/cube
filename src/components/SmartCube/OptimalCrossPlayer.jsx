// src/components/SmartCube/OptimalCrossPlayer.jsx
// Comparaison "Ta croix vs Croix optimale" + lecture 3D pas à pas.
// Orientation : Blanc en haut (face U, convention CubeStateSimulator — aucun flip z2).
// Aucune annotation textuelle automatique sur les mouvements (conforme au cahier des charges).
import React, { useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Canvas, useFrame } from '@react-three/fiber';
import { TrackballControls } from '@react-three/drei';
import {
  Play,
  Pause,
  ChevronLeft,
  ChevronRight,
  ArrowLeftBox
} from '@getpapillon/papicons';
import { Cubie } from '../Cubie';
import { CubeLighting } from '../CubeLighting';
import {
  createCaseCubies,
  getMoveParams,
  applyQuarterTurn,
  applyMoveInstant,
  invertSingleMove
} from '../../utils/algoParser';
import { useSettingsStore } from '../../store/useSettingsStore';

const AXIS_INDEX = { x: 0, y: 1, z: 2 };
const SPEED_OPTIONS = [0.5, 1, 2];

function AnimatedCrossCube({ cubies, activeAnim, onFinishAnim }) {
  const pivotRefs = useRef({});
  const currentAngle = useRef(0);
  const finishedRef = useRef(false);

  useLayoutEffect(() => {
    currentAngle.current = 0;
    finishedRef.current = false;
    Object.values(pivotRefs.current).forEach(grp => {
      if (grp) grp.rotation.set(0, 0, 0);
    });
  }, [cubies, activeAnim]);

  useFrame((_, delta) => {
    if (!activeAnim || finishedRef.current) return;
    const targetAngle = (Math.PI / 2) * activeAnim.quarterTurns;
    const durationSec = Math.max(0.06, (activeAnim.durationMs || 260) / 1000);
    currentAngle.current += (targetAngle / durationSec) * Math.min(delta, 0.1);
    const clamped = Math.min(currentAngle.current, targetAngle);
    const rotValue = clamped * -activeAnim.direction;

    for (const c of cubies) {
      const grp = pivotRefs.current[c.id];
      if (!grp) continue;
      const isMoving = activeAnim.value.some(
        v => Math.abs(c.position[AXIS_INDEX[activeAnim.axis]] - v) < 0.1
      );
      if (isMoving) grp.rotation[activeAnim.axis] = rotValue;
      else grp.rotation.set(0, 0, 0);
    }

    if (currentAngle.current >= targetAngle) {
      finishedRef.current = true;
      onFinishAnim();
    }
  });

  return (
    <group>
      {cubies.map(data => (
        <group
          key={data.id}
          ref={el => {
            pivotRefs.current[data.id] = el;
          }}
        >
          <Cubie
            position={data.position}
            initialPosition={data.initialPosition}
            rotation={data.rotation}
            faceColors={data.faceColors}
          />
        </group>
      ))}
    </group>
  );
}

export function OptimalCrossPlayer({
  scramble = '',
  userCrossMovesCount = null,
  optimalCross = null,
  isLoading = false,
  error = null
}) {
  const { t } = useTranslation();
  const cameraSpeed = useSettingsStore(state => state.cameraSpeed);
  const moves = useMemo(
    () => (Array.isArray(optimalCross?.moves) ? optimalCross.moves : []),
    [optimalCross]
  );

  // Convention CubeStateSimulator : Blanc en haut (yellowTop: false, aucun flip z2)
  const initialCubies = useMemo(
    () =>
      createCaseCubies({
        size: 3,
        alg: '',
        setup: scramble || '',
        yellowTop: false,
        maskMode: 'full',
        applySetup: true
      }),
    [scramble]
  );

  const [cubies, setCubies] = useState(initialCubies);
  const [stepIndex, setStepIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [activeAnim, setActiveAnim] = useState(null);

  useEffect(() => {
    setCubies(initialCubies);
    setStepIndex(0);
    setIsPlaying(false);
    setActiveAnim(null);
  }, [initialCubies, moves]);

  const seekTo = useCallback((idx, stop = true) => {
    if (stop) setIsPlaying(false);
    setActiveAnim(null);
    const clamped = Math.max(0, Math.min(moves.length, idx));
    let next = initialCubies;
    for (let i = 0; i < clamped; i++) {
      next = applyMoveInstant(next, moves[i], 3);
    }
    setCubies(next);
    setStepIndex(clamped);
  }, [initialCubies, moves]);

  const stepForward = useCallback((manual = false) => {
    if (stepIndex >= moves.length) {
      setIsPlaying(false);
      return;
    }
    if (activeAnim) {
      if (manual) seekTo(stepIndex + 1, true);
      return;
    }
    const params = getMoveParams(moves[stepIndex], 3);
    if (!params) {
      seekTo(stepIndex + 1, manual);
      return;
    }
    setActiveAnim({
      ...params,
      durationMs: 280 / speed,
      nextIdx: stepIndex + 1
    });
  }, [activeAnim, moves, seekTo, speed, stepIndex]);

  const stepBackward = useCallback(() => {
    if (stepIndex <= 0) return;
    setIsPlaying(false);
    if (activeAnim) {
      seekTo(stepIndex - 1, true);
      return;
    }
    const prevIdx = stepIndex - 1;
    const params = getMoveParams(invertSingleMove(moves[prevIdx]), 3);
    if (!params) {
      seekTo(prevIdx, true);
      return;
    }
    setActiveAnim({
      ...params,
      durationMs: 220 / speed,
      nextIdx: prevIdx
    });
  }, [activeAnim, moves, seekTo, speed, stepIndex]);

  const handleFinishAnim = useCallback(() => {
    if (!activeAnim) return;
    setCubies(prev => {
      let next = prev;
      for (let i = 0; i < activeAnim.quarterTurns; i++) {
        next = applyQuarterTurn(next, activeAnim.axis, activeAnim.value, activeAnim.direction);
      }
      return next;
    });
    const nextIdx = activeAnim.nextIdx;
    setStepIndex(nextIdx);
    setActiveAnim(null);
    if (nextIdx >= moves.length) setIsPlaying(false);
  }, [activeAnim, moves.length]);

  useEffect(() => {
    if (!isPlaying || activeAnim) return;
    if (stepIndex >= moves.length) {
      setIsPlaying(false);
      return;
    }
    const timer = setTimeout(() => stepForward(false), Math.max(80, 260 / speed));
    return () => clearTimeout(timer);
  }, [activeAnim, isPlaying, moves.length, speed, stepForward, stepIndex]);

  const optimalCount = optimalCross ? (optimalCross.moveCount ?? moves.length) : null;
  const diff = typeof userCrossMovesCount === 'number' && typeof optimalCount === 'number'
    ? userCrossMovesCount - optimalCount
    : null;

  return (
    <div className="p-3.5 rounded-xl bg-[#202629] border border-[#394144] flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold uppercase tracking-wider text-[#9eb5aa]">
          {t('smartCube.optimalCross.title', 'Croix blanche optimale')}
        </span>
        {optimalCount !== null && (
          <div className="flex items-center gap-1.5 font-mono text-[11px]">
            {typeof userCrossMovesCount === 'number' && (
              <span className="px-2 py-0.5 rounded bg-[#252b2e] border border-[#394144] text-slate-200">
                {t('smartCube.optimalCross.userCross', { count: userCrossMovesCount, defaultValue: `Ta croix : ${userCrossMovesCount}` })}
              </span>
            )}
            <span className="px-2 py-0.5 rounded bg-[#202d28] border border-[#385a49] text-emerald-300 font-bold">
              {t('smartCube.optimalCross.optimalCount', { count: optimalCount, defaultValue: `Optimale : ${optimalCount}` })}
            </span>
            {diff !== null && (
              <span className={`px-2 py-0.5 rounded border font-bold ${
                diff <= 0
                  ? 'bg-emerald-950/60 border-emerald-700/60 text-emerald-300'
                  : 'bg-amber-950/60 border-amber-700/60 text-amber-200'
              }`}>
                {diff <= 0
                  ? t('smartCube.optimalCross.isOptimal', 'Optimal')
                  : `-${diff}`}
              </span>
            )}
          </div>
        )}
      </div>

      {isLoading && (
        <div className="py-4 text-center text-xs text-[#94a3b8]">
          {t('smartCube.optimalCross.computing', 'Calcul en cours…')}
        </div>
      )}

      {!isLoading && error && (
        <div className="rounded-lg border border-rose-700/60 bg-rose-950/50 px-3 py-2 text-xs text-rose-200">
          {error}
        </div>
      )}

      {!isLoading && !error && optimalCross && (
        <>
          <div className="relative w-full h-56 sm:h-64 rounded-lg bg-[#1b2023] border border-[#394144] overflow-hidden touch-none">
            <Canvas camera={{ position: [4.2, 3.8, 4.5], fov: 48 }}>
              <CubeLighting />
              <AnimatedCrossCube
                cubies={cubies}
                activeAnim={activeAnim}
                onFinishAnim={handleFinishAnim}
              />
              <TrackballControls noPan noZoom rotateSpeed={4 * cameraSpeed} />
            </Canvas>
          </div>

          {moves.length === 0 ? (
            <div className="text-xs font-mono text-emerald-300 text-center">
              0
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-1.5">
                {moves.map((mv, idx) => {
                  const isCurrent = idx === stepIndex - 1;
                  const isDone = idx < stepIndex - 1;
                  return (
                    <button
                      key={`${mv}-${idx}`}
                      type="button"
                      onClick={() => seekTo(idx + 1, true)}
                      className={`min-h-8 min-w-[34px] px-2 py-0.5 rounded border font-mono text-xs font-bold cursor-pointer transition-colors ${
                        isCurrent
                          ? 'bg-[#9eb5aa] border-[#b9c9bf] text-[#1b2023]'
                          : isDone
                          ? 'bg-[#252b2e] border-[#385a49] text-emerald-300'
                          : 'bg-[#1b2023] border-[#394144] text-[#f0f1ed] hover:border-[#9eb5aa]'
                      }`}
                    >
                      {mv}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => seekTo(0, true)}
                    disabled={stepIndex === 0 && !activeAnim}
                    className="min-h-9 px-2.5 rounded-lg bg-[#252b2e] border border-[#394144] hover:border-[#9eb5aa] disabled:opacity-40 text-xs text-[#f0f1ed] cursor-pointer"
                    aria-label={t('smartCube.replay.start', 'Début')}
                  >
                    <ArrowLeftBox size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={stepBackward}
                    disabled={stepIndex <= 0}
                    className="min-h-9 px-2.5 rounded-lg bg-[#252b2e] border border-[#394144] hover:border-[#9eb5aa] disabled:opacity-40 text-xs text-[#f0f1ed] cursor-pointer"
                    aria-label={t('smartCube.replay.prevAria', 'Mouvement précédent')}
                  >
                    <ChevronLeft size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (stepIndex >= moves.length && !activeAnim) {
                        seekTo(0, false);
                        setIsPlaying(true);
                      } else {
                        setIsPlaying(p => !p);
                      }
                    }}
                    className="min-h-9 px-3.5 rounded-lg bg-[#9eb5aa] border border-[#b9c9bf] hover:bg-[#b9c9bf] text-[#1b2023] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    aria-label={isPlaying ? t('smartCube.replay.pause', 'Pause') : t('smartCube.replay.play', 'Lecture')}
                  >
                    {isPlaying ? <Pause size={15} /> : <Play size={15} />}
                    <span>{stepIndex}/{moves.length}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      stepForward(true);
                    }}
                    disabled={stepIndex >= moves.length}
                    className="min-h-9 px-2.5 rounded-lg bg-[#252b2e] border border-[#394144] hover:border-[#9eb5aa] disabled:opacity-40 text-xs text-[#f0f1ed] cursor-pointer"
                    aria-label={t('smartCube.replay.nextAria', 'Mouvement suivant')}
                  >
                    <ChevronRight size={15} />
                  </button>
                </div>

                <div className="flex items-center gap-1">
                  {SPEED_OPTIONS.map(s => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSpeed(s)}
                      className={`min-h-8 px-2 rounded border font-mono text-[11px] font-bold cursor-pointer ${
                        speed === s
                          ? 'bg-[#9eb5aa] border-[#b9c9bf] text-[#1b2023]'
                          : 'bg-[#252b2e] border-[#394144] text-[#cbd5e1] hover:border-[#9eb5aa]'
                      }`}
                    >
                      {s}x
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}

export default OptimalCrossPlayer;
