// src/store/smartCubeStoreHelpers.js
// Helpers métier purs pour le Smart-Cube (suivi de scramble, phases CFOP, construction de solve, gyro).
import { safeTps } from '../utils/smartCube/wcaStats.js';
import { detectSolvePhase, detectF2LSlots, F2L_SLOT_NAMES, isCrossSolved } from '../utils/smartCube/solvePhaseDetector.js';
import { generateRandomStateScramble } from '../utils/scrambleGenerator.js';
import {
  SESSIONS_STORAGE_KEY,
  loadSmartCubeSolves,
  saveSmartCubeSolves,
  normalizeSolveToV3
} from '../utils/smartCube/sessionStorage.js';
import {
  enrichPhaseSplits,
  detectRegrips,
  PAUSE_THRESHOLD_MS,
  analyzeSolvePauses
} from '../utils/smartCube/solveMetrics.js';
import { analyzeSmartCubeSolve } from '../utils/smartCube/solveAnalysis.js';
import { compactGyroSamples } from '../utils/smartCube/replayGyro.js';
import { useAlgoStatsStore } from './useAlgoStatsStore.js';
import { useCubeStore } from './useCubeStore.js';
import { playCubeTurnSound } from '../utils/audioSystem.js';

export const CFOP_PHASE_ORDER = Object.freeze(['cross', 'f2l', 'oll', 'pll']);
export const CFOP_PHASE_NAMES = Object.freeze({
  cross: 'Cross',
  f2l: 'F2L',
  oll: 'OLL',
  pll: 'PLL'
});

export const FIXED_SMART_CUBE_MAPPING = Object.freeze({
  U: { axis: 'y', value: 1, direction: -1 },
  D: { axis: 'y', value: -1, direction: 1 },
  R: { axis: 'x', value: 1, direction: -1 },
  L: { axis: 'x', value: -1, direction: 1 },
  F: { axis: 'z', value: 1, direction: -1 },
  B: { axis: 'z', value: -1, direction: 1 }
});

export const POST_CONNECT_GAP_MS = 120;
export const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

export { SESSIONS_STORAGE_KEY, PAUSE_THRESHOLD_MS, analyzeSolvePauses };
export const loadSessionSolves = loadSmartCubeSolves;

export function saveSessionSolves(solves) {
  const result = saveSmartCubeSolves(solves);
  if (!result.ok) console.error('Unable to persist Smart Cube solves:', result.error);
  return result;
}

export function normalizeTargetPhase(raw) {
  return raw === 'cross_u' ? 'cross_u' : 'full';
}

export function isTargetPhaseComplete(simulator, targetPhase) {
  if (!simulator) return false;
  if (targetPhase === 'cross_u') {
    const facelets = simulator.getFaceletString();
    return typeof facelets === 'string' && facelets.length === 54 && facelets[4] === 'U' && isCrossSolved(facelets, 'U');
  }
  return simulator.isSolved();
}

export function parseScramble(scrambleString) {
  if (!scrambleString || typeof scrambleString !== 'string') return [];
  return scrambleString.trim().split(/\s+/).filter(Boolean);
}

export function buildScrambleTracking(moves, index = 0, subStep = 0, error = null) {
  const safeMoves = Array.isArray(moves) ? moves : [];
  const safeIndex = typeof index === 'number' ? index : 0;
  const isComplete = safeIndex >= safeMoves.length && !error;
  return {
    moves: safeMoves,
    expectedMoves: safeMoves,
    index: safeIndex,
    currentMoveIndex: safeIndex,
    subStep: typeof subStep === 'number' ? subStep : 0,
    error: error || null,
    isComplete
  };
}

export function inverseMove(move) {
  if (!move || typeof move !== 'string') return '';
  const match = move.trim().match(/^([URFDLB])(.*)$/);
  if (!match) return '';
  const face = match[1];
  const mod = match[2];
  if (mod.includes("'")) return face;
  if (mod.includes('2')) return face + '2';
  return face + "'";
}

export function processScrambleTurn({
  scrambleMoves,
  scrambleIndex,
  scrambleSubStep,
  subStepDir,
  moveNotation
}) {
  const moves = Array.isArray(scrambleMoves) ? [...scrambleMoves] : [];
  let index = typeof scrambleIndex === 'number' ? scrambleIndex : 0;
  let subStep = typeof scrambleSubStep === 'number' ? scrambleSubStep : 0;
  let currentSubStepDir = subStepDir || null;
  let currentError = null;

  if (index >= moves.length) {
    return {
      scrambleMoves: moves,
      scrambleIndex: moves.length,
      scrambleSubStep: 0,
      subStepDir: null,
      errorStack: [],
      scrambleError: null,
      isCompleted: true
    };
  }

  const expectedMove = moves[index];
  const face = expectedMove[0];
  const isDouble = expectedMove.includes('2');

  let isMatch = false;

  if (!isDouble) {
    if (moveNotation === expectedMove) {
      index++;
      subStep = 0;
      currentSubStepDir = null;
      isMatch = true;
    }
  } else {
    if (moveNotation === expectedMove || moveNotation === face + '2') {
      index++;
      subStep = 0;
      currentSubStepDir = null;
      isMatch = true;
    } else if (subStep === 0) {
      if (moveNotation === face) {
        subStep = 1;
        currentSubStepDir = 1;
        isMatch = true;
      } else if (moveNotation === face + "'") {
        subStep = 1;
        currentSubStepDir = -1;
        isMatch = true;
      }
    } else {
      const expectedSecond = currentSubStepDir === 1 ? face : face + "'";
      const undoFirst = currentSubStepDir === 1 ? face + "'" : face;
      if (moveNotation === expectedSecond) {
        index++;
        subStep = 0;
        currentSubStepDir = null;
        isMatch = true;
      } else if (moveNotation === undoFirst) {
        subStep = 0;
        currentSubStepDir = null;
        isMatch = true;
      }
    }
  }

  if (!isMatch) {
    const inv = inverseMove(moveNotation);
    if (subStep === 1) {
      const remainingHalf = currentSubStepDir === 1 ? face : face + "'";
      moves.splice(0, index + 1, inv, remainingHalf);
      subStep = 0;
      currentSubStepDir = null;
    } else {
      moves.splice(0, index, inv);
    }
    index = 0;
    currentError = inv;
  }

  const isCompleted = index >= moves.length;

  return {
    scrambleMoves: moves,
    scrambleIndex: index,
    scrambleSubStep: subStep,
    subStepDir: currentSubStepDir,
    errorStack: currentError ? [currentError] : [],
    scrambleError: currentError,
    isCompleted
  };
}

export function advanceSolvePhases({
  currentPhase,
  facelets,
  elapsedMs,
  currentMoveCount,
  lastPhaseSplitMs,
  lastPhaseMoves,
  phaseSplits,
  phaseSteps,
  crossFace = 'auto',
  forceComplete = false,
  f2lBreakdown = null,
  completedF2LSlots = null,
  lastF2LSplitMs = null,
  lastF2LMoves = null,
  moveHistory = null
}) {
  const splits = { ...(phaseSplits || {}) };
  const steps = Array.isArray(phaseSteps) ? [...phaseSteps] : [];
  let phase = currentPhase || 'cross';
  let splitMarker = lastPhaseSplitMs || 0;
  let moveMarker = lastPhaseMoves || 0;
  let resolvedCrossFace = crossFace || 'auto';

  const breakdown = { ...(f2lBreakdown || {}) };
  const completedSlots = Array.isArray(completedF2LSlots)
    ? [...completedF2LSlots]
    : Object.values(breakdown).map(b => b?.slot).filter(Boolean);
  let f2lMarker = typeof lastF2LSplitMs === 'number'
    ? lastF2LSplitMs
    : (splits.cross?.splitMs || splitMarker || 0);
  let f2lMoveMarker = typeof lastF2LMoves === 'number'
    ? lastF2LMoves
    : (splits.cross?.moves ?? splits.cross?.moveCount ?? moveMarker ?? 0);
  const history = Array.isArray(moveHistory) ? moveHistory : [];
  const pairKeys = ['f1', 'f2', 'f3', 'f4'];

  const ranks = { cross: 0, f2l: 1, oll: 2, pll: 3, complete: 4 };

  let targetPhase = phase;
  if (forceComplete) {
    targetPhase = 'complete';
  } else if (facelets) {
    const detection = detectSolvePhase(facelets, phase, resolvedCrossFace);
    targetPhase = detection.phase;
    if (detection.detectedCrossFace && resolvedCrossFace === 'auto') {
      resolvedCrossFace = detection.detectedCrossFace;
    }
  }

  const currentRank = ranks[phase] ?? 0;
  const targetRank = ranks[targetPhase] ?? currentRank;

  if (targetRank > currentRank) {
    for (let r = currentRank; r < targetRank; r++) {
      const stepPhase = CFOP_PHASE_ORDER[r];
      if (!stepPhase) continue;

      if (!splits[stepPhase]) {
        if (r === currentRank) {
          const durationMs = Math.max(0, elapsedMs - splitMarker);
          const moveCount = Math.max(0, currentMoveCount - moveMarker);
          const tps = safeTps(moveCount, durationMs);
          const record = {
            phase: stepPhase,
            name: CFOP_PHASE_NAMES[stepPhase],
            durationMs,
            splitMs: elapsedMs,
            moveCount,
            moves: moveCount,
            tps,
            skipped: false
          };
          splits[stepPhase] = record;
          steps.push(record);
          splitMarker = elapsedMs;
          moveMarker = currentMoveCount;
          if (stepPhase === 'cross') {
            f2lMarker = elapsedMs;
            f2lMoveMarker = currentMoveCount;
          }
        } else {
          const record = {
            phase: stepPhase,
            name: CFOP_PHASE_NAMES[stepPhase],
            durationMs: 0,
            splitMs: elapsedMs,
            moveCount: 0,
            moves: 0,
            tps: 0,
            skipped: true
          };
          splits[stepPhase] = record;
          steps.push(record);
        }
      }
    }
    phase = targetPhase;
  }

  if (facelets && (targetRank >= ranks.f2l || currentRank >= ranks.f2l)) {
    const currentSlots = detectF2LSlots(facelets, resolvedCrossFace);
    for (const s of currentSlots) {
      if (s.solved && !completedSlots.includes(s.slot)) {
        completedSlots.push(s.slot);
        const nextKey = pairKeys[Object.keys(breakdown).length];
        if (nextKey) {
          const durationMs = Math.max(0, elapsedMs - f2lMarker);
          const hasMoves = currentMoveCount > f2lMoveMarker;
          const startMoveIndex = hasMoves ? f2lMoveMarker : null;
          const endMoveIndex = hasMoves ? currentMoveCount - 1 : null;
          const moveCount = hasMoves ? currentMoveCount - f2lMoveMarker : 0;
          const firstStep = hasMoves ? (Number(history[startMoveIndex]?.stepTime) || 0) : 0;
          const recognitionMs = moveCount > 0 ? Math.min(durationMs, Math.max(0, firstStep)) : 0;
          const executionMs = Math.max(0, durationMs - recognitionMs);

          breakdown[nextKey] = {
            slot: s.slot,
            durationMs,
            splitMs: elapsedMs,
            moves: moveCount,
            startMoveIndex,
            endMoveIndex,
            recognitionMs,
            executionMs
          };
          f2lMarker = elapsedMs;
          f2lMoveMarker = currentMoveCount;
        }
      }
    }
  }

  if (forceComplete || targetPhase === 'complete') {
    for (let r = 0; r < 4; r++) {
      const stepPhase = CFOP_PHASE_ORDER[r];
      if (!splits[stepPhase]) {
        const isCurrentActive = ranks[stepPhase] === currentRank;
        const durationMs = isCurrentActive ? Math.max(0, elapsedMs - splitMarker) : 0;
        const moveCount = isCurrentActive ? Math.max(0, currentMoveCount - moveMarker) : 0;
        const tps = safeTps(moveCount, durationMs);
        const record = {
          phase: stepPhase,
          name: CFOP_PHASE_NAMES[stepPhase],
          durationMs,
          splitMs: elapsedMs,
          moveCount,
          moves: moveCount,
          tps,
          skipped: !isCurrentActive && durationMs === 0 && moveCount === 0
        };
        splits[stepPhase] = record;
        steps.push(record);
        if (isCurrentActive) {
          splitMarker = elapsedMs;
          moveMarker = currentMoveCount;
        }
      }
    }
    phase = 'complete';
  }

  if ((targetRank >= ranks.oll || forceComplete || phase === 'complete') && Object.keys(breakdown).length < 4) {
    const slotList = F2L_SLOT_NAMES || ['FR', 'FL', 'BR', 'BL'];
    const remaining = slotList.filter(s => !completedSlots.includes(s));
    for (const s of remaining) {
      const nextKey = pairKeys[Object.keys(breakdown).length];
      if (!nextKey) break;
      completedSlots.push(s);
      breakdown[nextKey] = {
        slot: s,
        durationMs: 0,
        splitMs: elapsedMs,
        moves: 0,
        startMoveIndex: null,
        endMoveIndex: null,
        recognitionMs: 0,
        executionMs: 0
      };
    }
  }

  const enrichedSplits = enrichPhaseSplits(splits, history);

  return {
    currentPhase: phase,
    phaseSplits: enrichedSplits,
    phaseSteps: steps,
    lastPhaseSplitMs: splitMarker,
    lastPhaseMoves: moveMarker,
    crossFace: resolvedCrossFace,
    f2lBreakdown: breakdown,
    completedF2LSlots: completedSlots,
    lastF2LSplitMs: f2lMarker,
    lastF2LMoves: f2lMoveMarker
  };
}

export function normalizeBatteryValue(payload) {
  const raw = typeof payload === 'object' && payload !== null
    ? (payload.batteryLevel ?? payload.level ?? payload.value)
    : payload;
  if (typeof raw !== 'number' || isNaN(raw)) return null;
  return Math.max(0, Math.min(100, Math.round(raw)));
}

export function processSerialPacket(moveData, lastSerial, droppedPackets, isSolving) {
  const incomingSerial =
    moveData && typeof moveData === 'object' && typeof moveData.serial === 'number' && Number.isFinite(moveData.serial)
      ? moveData.serial
      : null;

  if (incomingSerial === null) {
    return { duplicate: false, lastSerial, droppedPackets, serial: null };
  }
  if (lastSerial !== null && incomingSerial === lastSerial) {
    return { duplicate: true, lastSerial, droppedPackets, serial: incomingSerial };
  }

  let nextDropped = droppedPackets;
  if (isSolving && lastSerial !== null) {
    const delta = (incomingSerial - lastSerial + 65536) % 65536;
    if (delta > 1) {
      nextDropped += delta - 1;
    }
  }

  return {
    duplicate: false,
    lastSerial: incomingSerial,
    droppedPackets: nextDropped,
    serial: incomingSerial
  };
}

export function trySampleGyro(samples, quaternion, lastSampleWallMs, solveStartMs, timerStatus) {
  if (timerStatus !== 'solving' || !Array.isArray(quaternion) || quaternion.length < 4) {
    return lastSampleWallMs;
  }
  if (samples.length >= 600) return lastSampleWallMs;
  const now = Date.now();
  if (samples.length > 0 && now - lastSampleWallMs < 100) {
    return lastSampleWallMs;
  }
  const relMs = Math.max(0, now - (solveStartMs || now));
  samples.push({
    relMs,
    q: [quaternion[0], quaternion[1], quaternion[2], quaternion[3]]
  });
  return now;
}

export function recordDetectedCfopAlgos(solveRecord) {
  const detected = solveRecord?.analysis?.detectedCases;
  if (!detected || !solveRecord?.id) return;

  const statsStore = useAlgoStatsStore.getState();
  const splits = solveRecord.splits || {};

  if (detected.ollId && splits.oll && !splits.oll.skipped && splits.oll.durationMs > 0) {
    statsStore.recordAttempt({
      id: `solve:${solveRecord.id}:oll`,
      caseId: detected.ollId,
      category: 'OLL',
      origin: 'full_solve',
      timestamp: solveRecord.timestamp,
      durationMs: splits.oll.durationMs,
      recognitionMs: splits.oll.recognitionMs || 0,
      executionMs: splits.oll.executionMs || splits.oll.durationMs,
      moves: splits.oll.moves || 0,
      tps: safeTps(splits.oll.moves || 0, splits.oll.executionMs || splits.oll.durationMs),
      solveId: solveRecord.id
    });
  }

  if (detected.pllId && splits.pll && !splits.pll.skipped && splits.pll.durationMs > 0) {
    statsStore.recordAttempt({
      id: `solve:${solveRecord.id}:pll`,
      caseId: detected.pllId,
      category: 'PLL',
      origin: 'full_solve',
      timestamp: solveRecord.timestamp,
      durationMs: splits.pll.durationMs,
      recognitionMs: splits.pll.recognitionMs || 0,
      executionMs: splits.pll.executionMs || splits.pll.durationMs,
      moves: splits.pll.moves || 0,
      tps: safeTps(splits.pll.moves || 0, splits.pll.executionMs || splits.pll.durationMs),
      solveId: solveRecord.id
    });
  }
}

export function buildSolveRecord({
  now,
  elapsedMs,
  scramble,
  moveHistory,
  phaseSplits,
  f2lBreakdown,
  crossFace,
  gyroSamples,
  gyroZeroQuaternion = null,
  droppedPackets,
  solveNumber = null
}) {
  const enrichedSplits = enrichPhaseSplits(phaseSplits, moveHistory);
  const regrips = detectRegrips(moveHistory, gyroSamples, enrichedSplits);
  const moveTimings = moveHistory.map(m => ({
    move: m.move,
    relMs: m.relMs ?? 0,
    stepTime: m.stepTime ?? 0
  }));

  let analysis = null;
  if (moveTimings.length > 0) {
    try {
      analysis = analyzeSmartCubeSolve({
        scramble: scramble || '',
        moveHistory: moveTimings,
        phaseSplits: enrichedSplits,
        crossFace: crossFace || 'auto',
        gyroSamples: Array.isArray(gyroSamples) ? gyroSamples : []
      });
    } catch {
      analysis = null;
    }
  }

  const compactGyro = compactGyroSamples(gyroSamples);

  return normalizeSolveToV3({
    id: `solve-${now}-${Math.random().toString(36).slice(2, 7)}`,
    ...(typeof solveNumber === 'number' && Number.isInteger(solveNumber) && solveNumber > 0
      ? { solveNumber }
      : {}),
    timestamp: now,
    elapsedMs,
    penalty: 'none',
    scramble: scramble || '',
    crossFace: crossFace || 'auto',
    droppedPackets: droppedPackets || 0,
    moveTimings,
    regrips,
    splits: enrichedSplits,
    f2lBreakdown: f2lBreakdown || {},
    ...(compactGyro.length >= 2 ? { gyroSamples: compactGyro } : {}),
    ...(compactGyro.length >= 2 && Array.isArray(gyroZeroQuaternion) && gyroZeroQuaternion.length >= 4
      ? { gyroZeroQuaternion: gyroZeroQuaternion.slice(0, 4).map(v => Math.round(Number(v) * 1000) / 1000) }
      : {}),
    ...(analysis ? { analysis } : {})
  });
}

export function generateRandomScramble() {
  return generateRandomStateScramble('3x3x3');
}

export function applyMoveTo3D(moveNotation) {
  if (!moveNotation) return;
  try {
    const face = moveNotation[0];
    const mapping = FIXED_SMART_CUBE_MAPPING[face];
    if (!mapping) return;

    const isPrime = moveNotation.includes("'");
    const isDouble = moveNotation.includes("2");
    const moveDirection = (isPrime ? 1 : -1) * mapping.direction;

    const cubeState = useCubeStore.getState();
    const executeTurn = () => {
      cubeState.startRotation(mapping.axis, [mapping.value], moveDirection);
    };

    executeTurn();
    if (isDouble) {
      executeTurn();
    }

    playCubeTurnSound();
  } catch (err) {
    console.warn('Error applying 3D rotation:', err);
  }
}
