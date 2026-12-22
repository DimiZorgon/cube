// src/components/SmartCube/SolveReplayPlayer.jsx
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Canvas, useFrame } from '@react-three/fiber';
import { TrackballControls } from '@react-three/drei';
import {
  Play,
  Pause,
  ChevronLeft,
  ChevronRight,
  ArrowLeftBox,
  ArrowRightBox,
  Paper,
  Check,
  Clock,
  Globe
} from '@getpapillon/papicons';
import { AnimatedCube3D } from './AnimatedCube3D';
import { CubeLighting } from '../CubeLighting';
import {
  createCaseCubies,
  getMoveParams,
  applyQuarterTurn,
  applyMoveInstant,
  invertSingleMove
} from '../../utils/algoParser';
import {
  buildAnnotatedReconstruction,
  getSolveElapsedMs,
  getSolveMovesArray,
  getSolvePauses
} from '../../utils/smartCube/solveMetrics';
import { useSettingsStore } from '../../store/useSettingsStore';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { useClipboardCopy } from '../../hooks/useClipboardCopy';
import {
  createReplayGyroTrack,
  createReplayGyroScratch,
  sampleReplayTrackAtMs
} from '../../utils/smartCube/replayGyro';

const SPEED_OPTIONS = [0.25, 0.5, 1, 2];

/**
 * Groupe 3D qui applique l'orientation gyroscopique (ou fallback rotations x/y/z)
 * pendant le replay sans allocation par frame.
 */
function ReplayGyroGroup({ track, relMs, enabled, controlsRef, children }) {
  const groupRef = useRef(null);
  const scratchRef = useRef(null);

  useFrame(() => {
    if (!groupRef.current) return;
    if (!scratchRef.current) {
      scratchRef.current = createReplayGyroScratch();
    }
    const scratch = scratchRef.current;

    if (enabled && track?.source) {
      if (controlsRef?.current) controlsRef.current.enabled = false;
      sampleReplayTrackAtMs(track, relMs, scratch.target, scratch);
      groupRef.current.quaternion.slerp(scratch.target, 0.28);
    } else {
      if (controlsRef?.current) controlsRef.current.enabled = true;
      scratch.target.set(0, 0, 0, 1);
      groupRef.current.quaternion.slerp(scratch.target, 0.25);
    }
  });

  return <group ref={groupRef}>{children}</group>;
}
const DEFAULT_STEP_MS = 350;

function formatReplayMs(ms) {
  if (typeof ms !== 'number' || isNaN(ms) || ms < 0) return '0.00s';
  const totalSec = ms / 1000;
  if (totalSec < 60) return `${totalSec.toFixed(2)}s`;
  const mins = Math.floor(totalSec / 60);
  const secs = (totalSec % 60).toFixed(2).padStart(5, '0');
  return `${mins}:${secs}`;
}

function parseSolveSteps(solve) {
  if (!solve) return [];

  if (Array.isArray(solve.moveTimings) && solve.moveTimings.length > 0) {
    const firstItem = solve.moveTimings[0];
    const firstTs = firstItem && typeof firstItem === 'object' && !Array.isArray(firstItem) && typeof firstItem.timestamp === 'number'
      ? firstItem.timestamp
      : null;
    const steps = [];
    let runningMs = 0;

    for (let i = 0; i < solve.moveTimings.length; i++) {
      const item = solve.moveTimings[i];
      let move = '';
      let stepTime = DEFAULT_STEP_MS;
      let hasExplicitStepTime = false;

      if (Array.isArray(item)) {
        move = String(item[0] ?? '').trim();
        if (typeof item[1] === 'number' && Number.isFinite(item[1]) && item[1] >= 0) {
          stepTime = item[1];
          hasExplicitStepTime = true;
        } else if (steps.length === 0) {
          stepTime = 0;
          hasExplicitStepTime = true;
        }
      } else if (typeof item === 'string') {
        move = item.trim();
        if (steps.length === 0) {
          stepTime = 0;
          hasExplicitStepTime = true;
        }
      } else if (item && typeof item === 'object') {
        move = String(item.move ?? '').trim();
        if (typeof item.stepTime === 'number' && Number.isFinite(item.stepTime) && item.stepTime >= 0) {
          stepTime = item.stepTime;
          hasExplicitStepTime = true;
        } else if (
          i > 0 &&
          typeof item.timestamp === 'number' &&
          typeof solve.moveTimings[i - 1]?.timestamp === 'number'
        ) {
          stepTime = Math.max(0, item.timestamp - solve.moveTimings[i - 1].timestamp);
          hasExplicitStepTime = true;
        } else if (steps.length === 0) {
          stepTime = 0;
          hasExplicitStepTime = true;
        }
      }

      if (!move) continue;

      let relMs;
      if (item && typeof item === 'object' && !Array.isArray(item) && typeof item.relMs === 'number' && Number.isFinite(item.relMs)) {
        relMs = Math.max(0, item.relMs);
        runningMs = relMs;
      } else if (item && typeof item === 'object' && !Array.isArray(item) && typeof item.elapsedMs === 'number' && Number.isFinite(item.elapsedMs)) {
        relMs = Math.max(0, item.elapsedMs);
        runningMs = relMs;
      } else if (
        firstTs !== null &&
        item &&
        typeof item === 'object' &&
        !Array.isArray(item) &&
        typeof item.timestamp === 'number' &&
        Number.isFinite(item.timestamp)
      ) {
        relMs = Math.max(0, item.timestamp - firstTs);
        runningMs = relMs;
      } else {
        const delta = hasExplicitStepTime ? stepTime : (steps.length === 0 ? 0 : DEFAULT_STEP_MS);
        runningMs = steps.length === 0 ? delta : runningMs + delta;
        relMs = runningMs;
      }

      steps.push({
        index: steps.length,
        move,
        stepTime,
        relMs
      });
    }
    return steps;
  }

  const rawMoves = getSolveMovesArray(solve);

  return rawMoves.map((move, index) => ({
    index,
    move,
    stepTime: DEFAULT_STEP_MS,
    relMs: (index + 1) * DEFAULT_STEP_MS
  }));
}

function getPhasePillColor(phase) {
  switch (phase) {
    case 'cross': return 'bg-[#2a3439] border-[#4d636e] text-[#cbd5e1]';
    case 'f2l': return 'bg-[#253630] border-[#426658] text-[#a7f3d0]';
    case 'oll': return 'bg-[#363222] border-[#6b6036] text-[#fde68a]';
    case 'pll': return 'bg-[#2e2a3a] border-[#574c75] text-[#ddd6fe]';
    case 'centers': return 'bg-[#24323b] border-[#3d6478] text-[#bae6fd]';
    case 'edges': return 'bg-[#243631] border-[#3d6d5e] text-[#a7f3d0]';
    case 'parity': return 'bg-[#3a262c] border-[#784352] text-[#fecdd3]';
    case 'face1': return 'bg-[#2a3439] border-[#4d636e] text-[#cbd5e1]';
    case 'pbl': return 'bg-[#2e2a3a] border-[#574c75] text-[#ddd6fe]';
    case 'kociemba':
    case 'optimal': return 'bg-[#253630] border-[#426658] text-[#9eb5aa]';
    default: return 'bg-[#252b2e] border-[#394144] text-[#9eb5aa]';
  }
}

function getSegmentBarColor(phase, idx) {
  if (phase === 'cross' || phase === 'face1') return 'bg-[#5c7684]';
  if (phase === 'centers') return 'bg-[#46758f]';
  if (phase === 'edges') return 'bg-[#3d7a61]';
  if (phase === 'parity') return 'bg-[#9f4f63]';
  if (phase === 'f2l') {
    const f2lShades = ['bg-[#3d7a61]', 'bg-[#4b8f72]', 'bg-[#5aa485]', 'bg-[#6bb897]'];
    return f2lShades[idx % f2lShades.length];
  }
  if (phase === 'oll') return 'bg-[#c29b38]';
  if (phase === 'pll' || phase === 'pbl') return 'bg-[#7c69a8]';
  if (phase === 'kociemba' || phase === 'optimal') return 'bg-[#4f806d]';
  return 'bg-[#9eb5aa]';
}

export function SolveReplayPlayer({
  solve,
  layout = 'compact',
  enableKeyboardShortcuts = false,
  rightPanelHeader = null,
  size = 3,
  initialCubiesOverride = null,
  customSegments = null,
  flipZ2 = true,
  showTimingModeToggle = true,
  reconstructionTitle = null
}) {
  const { t } = useTranslation();
  const cameraSpeed = useSettingsStore(state => state.cameraSpeed);
  const isMobile = useMediaQuery('(max-width: 767px)');
  const steps = useMemo(() => parseSolveSteps(solve), [solve]);
  const pauses = useMemo(() => getSolvePauses(solve), [solve]);
  const pauseByMoveIndex = useMemo(() => {
    const map = new Map();
    for (const item of pauses?.items || []) {
      if (typeof item?.moveIndex === 'number' && item.moveIndex >= 1) {
        map.set(item.moveIndex - 1, item);
      }
    }
    return map;
  }, [pauses]);

  const initialCubies = useMemo(
    () =>
      initialCubiesOverride
        ? initialCubiesOverride
        : createCaseCubies({
            size,
            alg: '',
            setup: solve?.scramble || '',
            yellowTop: false,
            maskMode: 'full',
            applySetup: true
          }),
    [initialCubiesOverride, size, solve?.scramble]
  );

  const reconstruction = useMemo(() => {
    if (Array.isArray(customSegments) && customSegments.length > 0) {
      const text = customSegments
        .filter(s => Array.isArray(s.moves) && s.moves.length > 0)
        .map(s => `${s.moves.join(' ')} // ${s.label} (${s.moves.length}m)`)
        .join('\n');
      return { segments: customSegments, text };
    }
    if (!solve || steps.length === 0) return { segments: [], text: '' };
    try {
      const result = buildAnnotatedReconstruction(solve);
      return {
        segments: Array.isArray(result?.segments) ? result.segments : [],
        text: typeof result?.text === 'string' ? result.text : ''
      };
    } catch {
      return { segments: [], text: '' };
    }
  }, [customSegments, solve, steps.length]);

  const [cubies, setCubies] = useState(initialCubies);
  const [stepIndex, setStepIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [timingMode, setTimingMode] = useState(showTimingModeToggle ? 'realtime' : 'uniform');
  const [activeAnim, setActiveAnim] = useState(null);
  const controlsRef = useRef(null);
  const gyroTrack = useMemo(() => createReplayGyroTrack(solve), [solve]);
  const [gyroEnabled, setGyroEnabled] = useState(() => Boolean(gyroTrack.source));
  const { copied, error: copyError, copy: copyReconstruction } = useClipboardCopy(1600);

  // Synchronise le mode gyro/rotations lorsqu'un nouveau solve est chargé
  useEffect(() => {
    setGyroEnabled(Boolean(gyroTrack.source));
  }, [gyroTrack.source, solve?.id]);

  // Réinitialise l'état de lecture 3D dès que le solve ou le scramble change
  useEffect(() => {
    setCubies(initialCubies);
    setStepIndex(0);
    setIsPlaying(false);
    setActiveAnim(null);
  }, [initialCubies, solve?.id]);

  const computeCubiesAtStep = useCallback(
    targetIdx => {
      const clamped = Math.max(0, Math.min(steps.length, targetIdx));
      let next = initialCubies;
      for (let i = 0; i < clamped; i++) {
        next = applyMoveInstant(next, steps[i].move, size);
      }
      return { next, clamped };
    },
    [initialCubies, size, steps]
  );

  const seekToStep = useCallback(
    (targetIdx, stopPlayback = true) => {
      if (stopPlayback) setIsPlaying(false);
      setActiveAnim(null);
      const { next, clamped } = computeCubiesAtStep(targetIdx);
      setCubies(next);
      setStepIndex(clamped);
    },
    [computeCubiesAtStep]
  );

  const triggerStepForward = useCallback(
    (manual = false) => {
      if (stepIndex >= steps.length) {
        setIsPlaying(false);
        return;
      }
      if (activeAnim) {
        if (manual) seekToStep(stepIndex + 1, true);
        return;
      }
      const step = steps[stepIndex];
      const params = getMoveParams(step.move, size);
      if (!params) {
        seekToStep(stepIndex + 1, manual);
        return;
      }
      const stepDurationMs = timingMode === 'realtime'
        ? Math.min(2000, Math.max(80, step.stepTime)) / playbackSpeed
        : DEFAULT_STEP_MS / playbackSpeed;
      const turnDurationMs = manual
        ? Math.min(180, 180 / playbackSpeed)
        : Math.min(stepDurationMs, 200 / playbackSpeed);

      setActiveAnim({
        ...params,
        durationMs: turnDurationMs,
        nextStepIndex: stepIndex + 1,
        isBackward: false
      });
    },
    [activeAnim, playbackSpeed, seekToStep, size, stepIndex, steps, timingMode]
  );

  const triggerStepBackward = useCallback(() => {
    if (stepIndex <= 0) return;
    setIsPlaying(false);
    if (activeAnim) {
      seekToStep(stepIndex - 1, true);
      return;
    }
    const prevIdx = stepIndex - 1;
    const invMove = invertSingleMove(steps[prevIdx].move);
    const params = getMoveParams(invMove, size);
    if (!params) {
      seekToStep(prevIdx, true);
      return;
    }
    setActiveAnim({
      ...params,
      durationMs: Math.min(180, 180 / playbackSpeed),
      nextStepIndex: prevIdx,
      isBackward: true
    });
  }, [activeAnim, playbackSpeed, seekToStep, size, stepIndex, steps]);

  const handleFinishAnim = useCallback(() => {
    if (!activeAnim) return;
    setCubies(prev => {
      let next = prev;
      for (let i = 0; i < activeAnim.quarterTurns; i++) {
        next = applyQuarterTurn(next, activeAnim.axis, activeAnim.value, activeAnim.direction);
      }
      return next;
    });
    const nextIdx = activeAnim.nextStepIndex;
    setStepIndex(nextIdx);
    setActiveAnim(null);
    if (nextIdx >= steps.length) {
      setIsPlaying(false);
    }
  }, [activeAnim, steps.length]);

  useEffect(() => {
    if (!isPlaying || activeAnim) return;
    if (stepIndex >= steps.length) {
      setIsPlaying(false);
      return;
    }
    const step = steps[stepIndex];
    const stepDurationMs = timingMode === 'realtime'
      ? Math.min(2000, Math.max(80, step.stepTime)) / playbackSpeed
      : DEFAULT_STEP_MS / playbackSpeed;
    const turnDurationMs = Math.min(stepDurationMs, 200 / playbackSpeed);
    const pauseMs = Math.max(0, stepDurationMs - turnDurationMs);

    const timer = setTimeout(() => {
      triggerStepForward(false);
    }, pauseMs);
    return () => clearTimeout(timer);
  }, [activeAnim, isPlaying, playbackSpeed, stepIndex, steps, timingMode, triggerStepForward]);

  const handlePlayPause = useCallback(() => {
    if (stepIndex >= steps.length && !activeAnim) {
      seekToStep(0, false);
      setIsPlaying(true);
      return;
    }
    setIsPlaying(prev => !prev);
  }, [activeAnim, seekToStep, stepIndex, steps.length]);

  useEffect(() => {
    if (!enableKeyboardShortcuts || typeof window === 'undefined' || steps.length === 0) {
      return undefined;
    }
    const handleKeyDown = (e) => {
      const target = e.target;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        handlePlayPause();
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        triggerStepBackward();
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        setIsPlaying(false);
        triggerStepForward(true);
      } else if (e.code === 'Home') {
        e.preventDefault();
        seekToStep(0, true);
      } else if (e.code === 'End') {
        e.preventDefault();
        seekToStep(steps.length, true);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    enableKeyboardShortcuts,
    handlePlayPause,
    seekToStep,
    steps.length,
    triggerStepBackward,
    triggerStepForward
  ]);

  const segmentsWithMoves = useMemo(() => {
    if (reconstruction.segments.length > 0) {
      let runningStart = 0;
      return reconstruction.segments.map(seg => {
        const startIdx = typeof seg.startIndex === 'number' ? seg.startIndex : runningStart;
        const segMoves = Array.isArray(seg.moves)
          ? seg.moves
          : typeof seg.moves === 'string'
          ? seg.moves.trim().split(/\s+/).filter(Boolean)
          : steps
              .slice(startIdx, (seg.endIndex ?? startIdx) + 1)
              .map(s => s.move);
        runningStart = startIdx + segMoves.length;
        return {
          ...seg,
          startIndex: startIdx,
          segMoves
        };
      });
    }
    if (steps.length > 0) {
      return [
        {
          key: 'solve',
          label: t('smartCube.replay.reconstructionLabel', 'Reconstruction'),
          phase: 'solve',
          startIndex: 0,
          endIndex: steps.length - 1,
          segMoves: steps.map(s => s.move)
        }
      ];
    }
    return [];
  }, [reconstruction.segments, steps, t]);

  const copyText = useMemo(() => {
    if (reconstruction.text) return reconstruction.text;
    if (segmentsWithMoves.length > 0) {
      return segmentsWithMoves
        .map(seg => `// ${seg.label}\n${seg.segMoves.join(' ')}`)
        .join('\n');
    }
    return steps.map(s => s.move).join(' ');
  }, [reconstruction.text, segmentsWithMoves, steps]);

  const handleCopyReconstruction = () => {
    void copyReconstruction(copyText);
  };

  if (!solve || steps.length === 0) {
    return (
      <div className="rounded-xl bg-[#202629] border border-[#394144] p-4 text-center text-xs text-[#94a3b8]">
        {t('smartCube.replay.noMoves', 'Aucun mouvement disponible pour rejouer cette résolution.')}
      </div>
    );
  }

  const totalMs = Math.max(
    getSolveElapsedMs(solve),
    steps[steps.length - 1]?.relMs || 0
  );
  const currentRelMs = stepIndex > 0 ? steps[stepIndex - 1]?.relMs ?? 0 : 0;
  const activeMoveIdx = activeAnim
    ? (activeAnim.isBackward ? stepIndex - 1 : stepIndex)
    : stepIndex - 1;

  const activeSegmentKey = (() => {
    for (let i = segmentsWithMoves.length - 1; i >= 0; i--) {
      if (stepIndex >= segmentsWithMoves[i].startIndex) {
        return segmentsWithMoves[i].key;
      }
    }
    return segmentsWithMoves[0]?.key || null;
  })();

  const isSplitLayout = layout === 'split';
  const focusClass = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9eb5aa]';

  const playerControlsBlock = (
    <div className="rounded-xl bg-[#202629] border border-[#394144] p-3 sm:p-4 flex flex-col gap-3 text-[#f0f1ed]">
      {/* 3D Canvas */}
      <div
        className={`relative w-full ${
          isSplitLayout ? 'h-[320px] sm:h-[420px] lg:h-[500px]' : 'h-56 sm:h-64'
        } rounded-lg bg-[#1b2023] border border-[#394144] overflow-hidden touch-none`}
      >
        <div className="absolute top-2.5 left-2.5 right-2.5 z-10 flex items-center justify-between gap-2 pointer-events-none">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#202629]/90 border border-[#394144] text-[11px] font-semibold text-[#9eb5aa]">
            <Globe size={13} />
            <span className="hidden min-[380px]:inline">
              {t('smartCube.replay.dragToRotate', 'Glisser pour orienter')}
            </span>
          </span>
          <div className="flex items-center gap-1.5">
            <span className="px-2.5 py-1 rounded-full bg-[#202629]/90 border border-[#394144] font-mono tabular-nums text-[11px] font-bold text-[#f0f1ed]">
              {formatReplayMs(currentRelMs)} / {formatReplayMs(totalMs)}
            </span>
            <span className="px-2.5 py-1 rounded-full bg-[#252b2e]/95 border border-[#41494c] font-mono tabular-nums text-[11px] font-bold text-[#9eb5aa]">
              {stepIndex} / {steps.length}
            </span>
          </div>
        </div>

        <Canvas dpr={[1, 2]} camera={{ position: size === 5 ? [6.4, 5.8, 6.8] : size === 4 ? [5.3, 4.8, 5.6] : size === 2 ? [3.3, 2.9, 3.6] : [4.2, 3.8, 4.5], fov: 48 }}>
          <CubeLighting />
          <ReplayGyroGroup
            track={gyroTrack}
            relMs={currentRelMs}
            enabled={gyroEnabled}
            controlsRef={controlsRef}
          >
            <group rotation={flipZ2 && !(gyroEnabled && gyroTrack.source === 'gyro') ? [0, 0, Math.PI] : [0, 0, 0]}>
              <AnimatedCube3D
                cubies={cubies}
                activeAnim={activeAnim}
                onFinishAnim={handleFinishAnim}
              />
            </group>
          </ReplayGyroGroup>
          <TrackballControls
            ref={controlsRef}
            noPan={true}
            noZoom={true}
            rotateSpeed={(isMobile ? 2 : 7) * cameraSpeed}
          />
        </Canvas>
      </div>

      {/* Interactive CFOP Timeline */}
      <div className="flex flex-col gap-2">
        {segmentsWithMoves.length > 0 && (
          <div className="relative w-full h-2.5 rounded-full bg-[#1b2023] border border-[#394144] overflow-visible flex">
            {segmentsWithMoves.map((seg, idx) => {
              const count = seg.segMoves.length || 1;
              const widthPct = (count / steps.length) * 100;
              return (
                <button
                  key={`${seg.key}-${idx}`}
                  type="button"
                  onClick={() => seekToStep(seg.startIndex, true)}
                  style={{ width: `${widthPct}%` }}
                  className={`${getSegmentBarColor(seg.phase, idx)} h-full first:rounded-l-full last:rounded-r-full cursor-pointer transition-opacity ${
                    activeSegmentKey === seg.key ? 'opacity-100' : 'opacity-70 hover:opacity-100'
                  } ${focusClass}`}
                  title={`${seg.label} (${count})`}
                  aria-label={t('smartCube.replay.jumpToSegment', {
                    label: seg.label,
                    defaultValue: `Aller à ${seg.label}`
                  })}
                />
              );
            })}
            {(pauses?.items || []).map((pause, pIdx) => {
              const globalIdx = Math.max(0, Math.min(steps.length - 1, (pause.moveIndex || 1) - 1));
              const leftPct = steps.length > 0 ? ((globalIdx + 0.5) / steps.length) * 100 : 0;
              return (
                <button
                  key={`pause-${pIdx}-${pause.moveIndex}`}
                  type="button"
                  onClick={() => seekToStep(globalIdx, true)}
                  style={{ left: `${leftPct}%` }}
                  className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-2.5 h-4 rounded-sm bg-amber-400 border border-[#1b2023] hover:scale-125 transition-transform cursor-pointer z-10"
                  title={`${t('smartCube.replay.pauseMarker', 'Pause')} ${pause.move || ''} · +${(pause.durationMs / 1000).toFixed(2)}s`}
                  aria-label={`${t('smartCube.replay.pauseMarker', 'Pause')} ${pause.move || ''} ${(pause.durationMs / 1000).toFixed(2)}s`}
                />
              );
            })}
          </div>
        )}

        <input
          type="range"
          min={0}
          max={steps.length}
          value={stepIndex}
          onChange={e => seekToStep(Number(e.target.value), true)}
          aria-label={t('smartCube.replay.seekLabel', 'Position de la lecture')}
          className={`w-full accent-[#9eb5aa] cursor-pointer h-6 ${focusClass}`}
        />

        {segmentsWithMoves.length > 1 && (
          <div className="flex flex-wrap gap-1.5">
            {segmentsWithMoves.map((seg, idx) => {
              const isActive = activeSegmentKey === seg.key;
              return (
                <button
                  key={`${seg.key}-pill-${idx}`}
                  type="button"
                  onClick={() => seekToStep(seg.startIndex, true)}
                  className={`min-h-[44px] sm:min-h-[34px] px-2.5 py-1 rounded-md border text-xs font-semibold cursor-pointer transition-colors ${
                    isActive
                      ? 'bg-[#303a37] border-[#9eb5aa] text-white'
                      : `${getPhasePillColor(seg.phase)} hover:border-[#9eb5aa]`
                  } ${focusClass}`}
                >
                  {seg.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Transport Controls */}
      <div className="grid grid-cols-5 gap-1.5">
        <button
          type="button"
          onClick={() => seekToStep(0, true)}
          disabled={stepIndex === 0 && !activeAnim}
          className={`min-h-[44px] inline-flex items-center justify-center gap-1 rounded-lg bg-[#252b2e] border border-[#394144] hover:border-[#9eb5aa] disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold text-[#f0f1ed] cursor-pointer ${focusClass}`}
          title={t('smartCube.replay.start', 'Début')}
          aria-label={t('smartCube.replay.start', 'Début')}
        >
          <ArrowLeftBox size={16} />
          <span className="hidden sm:inline">{t('smartCube.replay.start', 'Début')}</span>
        </button>

        <button
          type="button"
          onClick={triggerStepBackward}
          disabled={stepIndex <= 0}
          className={`min-h-[44px] inline-flex items-center justify-center gap-1 rounded-lg bg-[#252b2e] border border-[#394144] hover:border-[#9eb5aa] disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold text-[#f0f1ed] cursor-pointer ${focusClass}`}
          title={t('smartCube.replay.prevTitle', 'Précédent (-1)')}
          aria-label={t('smartCube.replay.prevAria', 'Mouvement précédent')}
        >
          <ChevronLeft size={16} />
          <span>-1</span>
        </button>

        <button
          type="button"
          onClick={handlePlayPause}
          className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#9eb5aa] border border-[#b9c9bf] hover:bg-[#b9c9bf] text-xs font-bold text-[#1b2023] cursor-pointer ${focusClass}`}
          aria-label={
            isPlaying
              ? t('smartCube.replay.pause', 'Pause')
              : t('smartCube.replay.play', 'Lecture')
          }
        >
          {isPlaying ? <Pause size={16} /> : <Play size={16} />}
          <span className="hidden min-[400px]:inline">
            {isPlaying
              ? t('smartCube.replay.pause', 'Pause')
              : stepIndex >= steps.length
              ? t('smartCube.replay.replay', 'Rejouer')
              : t('smartCube.replay.playAction', 'Lire')}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setIsPlaying(false);
            triggerStepForward(true);
          }}
          disabled={stepIndex >= steps.length}
          className={`min-h-[44px] inline-flex items-center justify-center gap-1 rounded-lg bg-[#252b2e] border border-[#394144] hover:border-[#9eb5aa] disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold text-[#f0f1ed] cursor-pointer ${focusClass}`}
          title={t('smartCube.replay.nextTitle', 'Suivant (+1)')}
          aria-label={t('smartCube.replay.nextAria', 'Mouvement suivant')}
        >
          <span>+1</span>
          <ChevronRight size={16} />
        </button>

        <button
          type="button"
          onClick={() => seekToStep(steps.length, true)}
          disabled={stepIndex >= steps.length && !activeAnim}
          className={`min-h-[44px] inline-flex items-center justify-center gap-1 rounded-lg bg-[#252b2e] border border-[#394144] hover:border-[#9eb5aa] disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold text-[#f0f1ed] cursor-pointer ${focusClass}`}
          title={t('smartCube.replay.end', 'Fin')}
          aria-label={t('smartCube.replay.end', 'Fin')}
        >
          <span className="hidden sm:inline">{t('smartCube.replay.end', 'Fin')}</span>
          <ArrowRightBox size={16} />
        </button>
      </div>

      {/* Speed & Timing Mode */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 flex-wrap">
          {SPEED_OPTIONS.map(spd => (
            <button
              key={spd}
              type="button"
              onClick={() => setPlaybackSpeed(spd)}
              className={`min-h-[44px] sm:min-h-[34px] min-w-[44px] px-2.5 rounded-md border font-mono tabular-nums text-xs font-bold cursor-pointer transition-colors ${
                playbackSpeed === spd
                  ? 'bg-[#9eb5aa] border-[#b9c9bf] text-[#1b2023]'
                  : 'bg-[#252b2e] border-[#394144] text-[#cbd5e1] hover:border-[#9eb5aa]'
              } ${focusClass}`}
            >
              {spd}x
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {gyroTrack.source && (
            <button
              type="button"
              onClick={() => setGyroEnabled(v => !v)}
              aria-pressed={gyroEnabled}
              className={`min-h-[44px] sm:min-h-[34px] inline-flex items-center gap-1.5 px-3 rounded-md border text-xs font-semibold cursor-pointer transition-colors ${
                gyroEnabled
                  ? 'bg-[#253630] border-[#426658] text-emerald-200'
                  : 'bg-[#252b2e] border-[#394144] text-slate-300 hover:border-[#9eb5aa]'
              } ${focusClass}`}
            >
              <Globe size={14} />
              <span>
                {gyroEnabled
                  ? gyroTrack.source === 'gyro'
                    ? t('smartCube.replay.gyroOn', 'Gyro ON')
                    : t('smartCube.replay.rotationsOn', 'Rotations x/y/z')
                  : t('smartCube.replay.gyroOff', 'Caméra libre')}
              </span>
            </button>
          )}

          {showTimingModeToggle && (
            <button
              type="button"
              onClick={() => setTimingMode(m => (m === 'realtime' ? 'uniform' : 'realtime'))}
              className={`min-h-[44px] sm:min-h-[34px] inline-flex items-center gap-1.5 px-3 rounded-md bg-[#252b2e] border border-[#394144] hover:border-[#9eb5aa] text-xs font-semibold text-[#9eb5aa] cursor-pointer ${focusClass}`}
            >
              <Clock size={14} />
              <span>
                {timingMode === 'realtime'
                  ? t('smartCube.replay.timingRealtime', 'Temps réel')
                  : t('smartCube.replay.timingUniform', 'Uniforme')}
              </span>
            </button>
          )}
        </div>
      </div>

      {enableKeyboardShortcuts && (
        <div className="hidden sm:flex flex-wrap items-center gap-3 text-[11px] text-[#94a3b8] pt-1 border-t border-[#394144]/60">
          <span>
            <kbd className="px-1.5 py-0.5 rounded bg-[#1b2023] border border-[#394144] font-mono text-[10px] text-[#cbd5e1]">
              {t('smartCube.replay.shortcutSpaceKey', 'Espace')}
            </kbd>{' '}
            {t('smartCube.replay.shortcutPlayPause', 'Lecture / Pause')}
          </span>
          <span>
            <kbd className="px-1.5 py-0.5 rounded bg-[#1b2023] border border-[#394144] font-mono text-[10px] text-[#cbd5e1]">
              ← / →
            </kbd>{' '}
            -1 / +1
          </span>
          <span>
            <kbd className="px-1.5 py-0.5 rounded bg-[#1b2023] border border-[#394144] font-mono text-[10px] text-[#cbd5e1]">
              {t('smartCube.replay.shortcutHomeEndKey', 'Début / Fin')}
            </kbd>{' '}
            {t('smartCube.replay.shortcutHomeEndDesc', 'Aller aux extrémités')}
          </span>
        </div>
      )}
    </div>
  );

  const reconstructionBlock = (
    <div className="rounded-xl bg-[#202629] border border-[#394144] p-3 sm:p-4 flex flex-col gap-2.5 text-[#f0f1ed]">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold uppercase tracking-wider text-[#9eb5aa]">
          {reconstructionTitle || t('smartCube.replay.reconstructionTitle', 'Reconstruction CFOP')}
        </span>
        <button
          type="button"
          onClick={handleCopyReconstruction}
          aria-live="polite"
          className={`min-h-[44px] sm:min-h-[34px] inline-flex items-center gap-1.5 px-3 rounded-md bg-[#252b2e] border border-[#394144] hover:border-[#9eb5aa] text-xs font-semibold text-[#f0f1ed] cursor-pointer ${focusClass}`}
        >
          {copied ? <Check size={14} /> : <Paper size={14} />}
          <span>
            {copied
              ? t('smartCube.replay.copied', 'Copié')
              : t('smartCube.replay.copy', 'Copier')}
          </span>
        </button>
      </div>

      {copyError && (
        <p role="alert" className="text-[11px] text-rose-300">
          {copyError}
        </p>
      )}

      <div
        className={`flex flex-col gap-2.5 ${
          isSplitLayout ? 'max-h-80 lg:max-h-[420px]' : 'max-h-56'
        } overflow-y-auto pr-1`}
      >
        {segmentsWithMoves.map((seg, sIdx) => (
          <div key={`${seg.key}-block-${sIdx}`} className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
              <span className="font-bold text-[#9eb5aa]">
                {`// ${seg.label}`}
              </span>
              <span className="text-[#94a3b8]">
                {typeof seg.durationMs === 'number' ? formatReplayMs(seg.durationMs) : ''}
                {typeof seg.tps === 'number' && seg.tps > 0 ? ` · ${seg.tps.toFixed(1)} TPS` : ''}
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {seg.segMoves.map((tok, mIdx) => {
                const globalIdx = seg.startIndex + mIdx;
                const isCurrent = globalIdx === activeMoveIdx;
                const isDone = globalIdx < stepIndex && !isCurrent;
                const pauseInfo = pauseByMoveIndex.get(globalIdx);
                return (
                  <button
                    key={`${globalIdx}-${tok}`}
                    type="button"
                    onClick={() => seekToStep(globalIdx + 1, true)}
                    title={pauseInfo ? `+${(pauseInfo.durationMs / 1000).toFixed(2)}s` : undefined}
                    className={`min-h-[36px] sm:min-h-[28px] min-w-[34px] inline-flex items-center gap-1 px-2 py-0.5 rounded border font-mono text-xs font-bold cursor-pointer transition-colors ${
                      isCurrent
                        ? 'bg-[#9eb5aa] border-[#b9c9bf] text-[#1b2023]'
                        : pauseInfo
                        ? 'bg-amber-950/50 border-amber-500/80 text-amber-200 hover:border-amber-300'
                        : isDone
                        ? 'bg-[#252b2e] border-[#385a49] text-[#86efac]'
                        : 'bg-[#1b2023] border-[#394144] text-[#f0f1ed] hover:border-[#9eb5aa]'
                    } ${focusClass}`}
                  >
                    <span>{tok}</span>
                    {pauseInfo && (
                      <span className={`text-[9px] font-semibold ${isCurrent ? 'text-[#1b2023]/80' : 'text-amber-300'}`}>
                        +{(pauseInfo.durationMs / 1000).toFixed(1)}s
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  if (isSplitLayout) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-7 flex flex-col gap-3">
          {playerControlsBlock}
        </div>
        <div className="lg:col-span-5 flex flex-col gap-3">
          {rightPanelHeader}
          {reconstructionBlock}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {playerControlsBlock}
      {reconstructionBlock}
    </div>
  );
}

export default SolveReplayPlayer;
