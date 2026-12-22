// src/store/useSmartCubeStore.js
import { create } from 'zustand';
import { ganBleDriver as defaultGanBleDriver, GanBleDriver } from '../utils/smartCube/ganBleDriver.js';
import {
  loadCachedMac,
  saveCachedMac,
  clearCachedMac,
  isValidMacAddress,
  formatMacAddress
} from '../utils/smartCube/macAddressUtils.js';
import { useCubeStore } from './useCubeStore.js';
import { playCubeTurnSound } from '../utils/audioSystem.js';
import { CubeStateSimulator } from '../utils/cubeMath.js';
import { safeTps } from '../utils/smartCube/wcaStats.js';
import { detectSolvePhase, detectF2LSlots, F2L_SLOT_NAMES, isCrossSolved } from '../utils/smartCube/solvePhaseDetector.js';
import { generateRandomStateScramble } from '../utils/scrambleGenerator.js';
import {
  SESSIONS_STORAGE_KEY,
  loadSmartCubeSolves,
  saveSmartCubeSolves,
  loadSmartCubeSolvesAsync,
  saveSmartCubeSolvesAsync,
  assignMissingSolveNumbers,
  mergeImportedSolves,
  normalizeSolveToV3
} from '../utils/smartCube/sessionStorage.js';
import { parseImportedSolvesInput } from '../utils/smartCube/solveExport.js';
import {
  resolveMoveTiming,
  enrichPhaseSplits,
  detectRegrips,
  PAUSE_THRESHOLD_MS,
  analyzeSolvePauses
} from '../utils/smartCube/solveMetrics.js';
import { analyzeSmartCubeSolve } from '../utils/smartCube/solveAnalysis.js';
import { useAlgoStatsStore } from './useAlgoStatsStore.js';

export const CFOP_PHASE_ORDER = Object.freeze(['cross', 'f2l', 'oll', 'pll']);
export const CFOP_PHASE_NAMES = Object.freeze({
  cross: 'Cross',
  f2l: 'F2L',
  oll: 'OLL',
  pll: 'PLL'
});

function normalizeTargetPhase(raw) {
  return raw === 'cross_u' ? 'cross_u' : 'full';
}

function isTargetPhaseComplete(simulator, targetPhase) {
  if (!simulator) return false;
  if (targetPhase === 'cross_u') {
    const facelets = simulator.getFaceletString();
    return typeof facelets === 'string' && facelets.length === 54 && facelets[4] === 'U' && isCrossSolved(facelets, 'U');
  }
  return simulator.isSolved();
}

export { PAUSE_THRESHOLD_MS, analyzeSolvePauses };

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
  _errorStack,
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
    // Mauvais mouvement effectué : on retire les mouvements déjà faits et on préfixe le reste par l'inverse de l'erreur
    const inv = inverseMove(moveNotation);
    if (subStep === 1) {
      // Était à mi-chemin d'un coup double : remplacer par l'inverse, la moitié restante et la suite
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
  moveHistory = null,
  timestamp: _timestamp = null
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

  // Track incremental F2L slot completions if we are in F2L phase or beyond cross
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

  // Ensure all 4 F2L slots are accounted for if F2L is finished or solve is complete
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

function normalizeBatteryValue(payload) {
  const raw = typeof payload === 'object' && payload !== null
    ? (payload.batteryLevel ?? payload.level ?? payload.value)
    : payload;
  if (typeof raw !== 'number' || isNaN(raw)) return null;
  return Math.max(0, Math.min(100, Math.round(raw)));
}

export const FIXED_SMART_CUBE_MAPPING = Object.freeze({
  U: { axis: 'y', value: 1, direction: -1 },
  D: { axis: 'y', value: -1, direction: 1 },
  R: { axis: 'x', value: 1, direction: -1 },
  L: { axis: 'x', value: -1, direction: 1 },
  F: { axis: 'z', value: 1, direction: -1 },
  B: { axis: 'z', value: -1, direction: 1 }
});

export { SESSIONS_STORAGE_KEY };
export const loadSessionSolves = loadSmartCubeSolves;
export function saveSessionSolves(solves) {
  const result = saveSmartCubeSolves(solves);
  if (!result.ok) console.error('Unable to persist Smart Cube solves:', result.error);
  return result;
}
export const POST_CONNECT_GAP_MS = 120;
const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

function processSerialPacket(moveData, lastSerial, droppedPackets, isSolving) {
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

function trySampleGyro(samples, quaternion, lastSampleWallMs, solveStartMs, timerStatus) {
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

function recordDetectedCfopAlgos(solveRecord) {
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

function buildSolveRecord({
  now,
  elapsedMs,
  scramble,
  moveHistory,
  phaseSplits,
  f2lBreakdown,
  crossFace,
  gyroSamples,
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

export class SmartCubeStore {
  constructor(driver = null) {
    this.driver = driver || new GanBleDriver();
    const initialMoves = [];

    this.state = {
      connectionStatus: 'disconnected',
      deviceName: null,
      macAddress: loadCachedMac(),
      batteryLevel: null,
      gyroQuaternion: null,
      isGyroActive: true,
      gyroZeroQuaternion: null,
      errorMessage: null,
      isMacModalOpen: false,
      timerStatus: 'idle',
      timerStartTime: 0,
      wallStartTime: 0,
      inspectionStartTime: 0,
      elapsedMs: 0,
      moveCount: 0,
      currentTps: 0,
      finalTps: null,
      moveHistory: [],
      sessionSolves: loadSessionSolves(),
      scramble: '',
      scrambleMoves: initialMoves,
      scrambleIndex: initialMoves.length,
      scrambleSubStep: 0,
      scrambleError: null,
      scrambleTracking: buildScrambleTracking(initialMoves, initialMoves.length, 0, null),
      scrambleGenerationStatus: 'idle',
      scrambleGenerationError: false,
      targetPhase: 'full',
      currentPhase: 'cross',
      activeCrossFace: 'auto',
      phaseSplits: {},
      phaseSteps: []
    };

    this._subStepDir = null;
    this._errorStack = [];
    this._lastPhaseSplitMs = 0;
    this._lastPhaseMoves = 0;
    this._f2lBreakdown = {};
    this._f2lCompletedSlots = [];
    this._lastF2LSplitMs = 0;
    this._lastF2LMoves = 0;
    this._lastSerial = null;
    this._droppedPackets = 0;
    this._gyroSamples = [];
    this._lastGyroSampleWallMs = 0;
    this._autoInspectOnScrambleEnd = false;
    this._scrambleRequestId = 0;

    this.cubeSimulator = new CubeStateSimulator();
    this._bindDriver();
  }

  getState() {
    return this.state;
  }

  setState(partial) {
    const next = typeof partial === 'function' ? partial(this.state) : partial;
    Object.assign(this.state, next);
  }

  _bindDriver() {
    this.driver.onStatusChange = (status, error) => {
      this.state.connectionStatus = status;
      this.state.errorMessage = error || null;
      if (status === 'disconnected' || status === 'error') {
        this.state.deviceName = null;
        this.state.batteryLevel = null;
      }
    };

    this.driver.onBattery = (level) => {
      const normalized = normalizeBatteryValue(level);
      if (normalized !== null) {
        this.state.batteryLevel = normalized;
      }
    };

    this.driver.onMove = (moveData) => {
      this.handleIncomingMove(moveData);
    };

    this.driver.onGyro = (quaternion) => {
      this.state.gyroQuaternion = quaternion;
      this._lastGyroSampleWallMs = trySampleGyro(
        this._gyroSamples,
        quaternion,
        this._lastGyroSampleWallMs,
        this.state.wallStartTime || this.state.timerStartTime,
        this.state.timerStatus
      );
    };

    this.driver.onFacelets = (facelets) => {
      if (this.cubeSimulator && this.state.timerStatus !== 'scrambling') {
        this.cubeSimulator = new CubeStateSimulator(facelets);
      }
      if (this.state.timerStatus === 'solving' && isTargetPhaseComplete(this.cubeSimulator, this.state.targetPhase)) {
        this._stopTimer();
      }
    };
  }

  async connect(deviceInstance = null, explicitMac = null, _options = {}) {
    const targetMac = explicitMac || this.state.macAddress || loadCachedMac();
    this.state.connectionStatus = 'connecting';
    this.state.errorMessage = null;

    try {
      if (targetMac) {
        this.driver.setMacAddress(targetMac);
      }
      const info = await this.driver.connect(deviceInstance);
      this.state.connectionStatus = 'connected';
      this.state.deviceName = info?.deviceName || 'GAN 16 ui';
      this.state.macAddress = targetMac || info?.macAddress || null;
      if (info?.batteryLevel !== undefined) {
        const b = normalizeBatteryValue(info.batteryLevel);
        if (b !== null) this.state.batteryLevel = b;
      }
      await this.driver.requestHardware().catch(() => {});
      await delay(POST_CONNECT_GAP_MS);
      await this.driver.requestFacelets().catch(() => {});
      await delay(POST_CONNECT_GAP_MS);
      const batt = await this.driver.requestBattery().catch(() => null);
      const normalizedBatt = normalizeBatteryValue(batt ?? this.driver.batteryLevel);
      if (normalizedBatt !== null) {
        this.state.batteryLevel = normalizedBatt;
      }
      return info;
    } catch (err) {
      this.state.connectionStatus = 'error';
      this.state.errorMessage = err.message || 'Erreur lors de la connexion Bluetooth';
      throw err;
    }
  }

  disconnect() {
    this._scrambleRequestId += 1;
    this.driver.disconnect();
    this.state.connectionStatus = 'disconnected';
    this.state.deviceName = null;
    this.state.batteryLevel = null;
    this.state.errorMessage = null;
    if (this.state.scrambleGenerationStatus === 'loading') {
      this.state.scrambleGenerationStatus = 'idle';
    }
    this._lastSerial = null;
    this._droppedPackets = 0;
    this._gyroSamples = [];
    this._lastGyroSampleWallMs = 0;
  }

  startInspection() {
    if (this.state.timerStatus === 'scrambled' || this.state.timerStatus === 'scrambling') {
      this._scrambleRequestId += 1;
      if (this.state.scrambleGenerationStatus === 'loading') {
        this.state.scrambleGenerationStatus = 'idle';
      }
      this.state.timerStatus = 'inspecting';
      this.state.inspectionStartTime = Date.now();
    }
  }

  cancelPendingScramble() {
    this._scrambleRequestId += 1;
    if (this.state.scrambleGenerationStatus === 'loading') {
      this.state.scrambleGenerationStatus = 'idle';
    }
  }

  resetTargetPhase() {
    this.state.targetPhase = 'full';
  }

  startScrambleTracking(scrambleString, options = {}) {
    if (!scrambleString) {
      const requestId = ++this._scrambleRequestId;
      this.state.scrambleGenerationStatus = 'loading';
      this.state.scrambleGenerationError = false;
      return generateRandomScramble()
        .then(scramble => {
          if (requestId !== this._scrambleRequestId) return null;
          const st = this.state.timerStatus;
          if (st === 'solving' || st === 'inspecting') {
            if (this.state.scrambleGenerationStatus === 'loading') {
              this.state.scrambleGenerationStatus = 'idle';
            }
            return null;
          }
          if (!scramble) {
            this.state.scrambleGenerationStatus = 'error';
            this.state.scrambleGenerationError = true;
            return null;
          }
          return this.startScrambleTracking(scramble, options);
        })
        .catch(error => {
          console.error('Unable to generate a Smart Cube scramble:', error);
          if (requestId === this._scrambleRequestId) {
            const st = this.state.timerStatus;
            if (st === 'solving' || st === 'inspecting') {
              this.state.scrambleGenerationStatus = 'idle';
            } else {
              this.state.scrambleGenerationStatus = 'error';
              this.state.scrambleGenerationError = true;
            }
          }
          return null;
        });
    }
    this._scrambleRequestId += 1;
    const scramble = scrambleString;
    const moves = parseScramble(scramble);
    this._autoInspectOnScrambleEnd = Boolean(options.autoInspect);
    this.state.scramble = scramble;
    this.state.scrambleGenerationStatus = 'idle';
    this.state.scrambleGenerationError = false;
    this.state.targetPhase = normalizeTargetPhase(options?.targetPhase);
    this.state.scrambleMoves = moves;
    this.state.scrambleIndex = 0;
    this.state.scrambleSubStep = 0;
    this.state.scrambleError = null;
    this.state.scrambleTracking = buildScrambleTracking(moves, 0, 0, null);
    this._subStepDir = null;
    this._errorStack = [];
    this.state.timerStatus = 'scrambling';
    this.state.timerStartTime = 0;
    this.state.wallStartTime = 0;
    this.state.inspectionStartTime = 0;
    this.state.moveCount = 0;
    this.state.elapsedMs = 0;
    this.state.currentTps = 0;
    this.state.finalTps = null;
    this.state.moveHistory = [];
    this.state.currentPhase = 'cross';
    this.state.activeCrossFace = 'auto';
    this.state.phaseSplits = {};
    this.state.phaseSteps = [];
    this._lastPhaseSplitMs = 0;
    this._lastPhaseMoves = 0;
    this._f2lBreakdown = {};
    this._f2lCompletedSlots = [];
    this._lastF2LSplitMs = 0;
    this._lastF2LMoves = 0;
    this._lastSerial = null;
    this._droppedPackets = 0;
    this._gyroSamples = [];
    this._lastGyroSampleWallMs = 0;
    if (this.cubeSimulator) {
      this.cubeSimulator = new CubeStateSimulator();
    }
    return scramble;
  }

  handleIncomingMove(moveData, explicitTimestamp = null) {
    const moveNotation = typeof moveData === 'string' ? moveData : moveData?.move;
    if (!moveNotation) return;

    const serialInfo = processSerialPacket(
      moveData,
      this._lastSerial,
      this._droppedPackets,
      this.state.timerStatus === 'solving'
    );
    if (serialInfo.duplicate) return;
    this._lastSerial = serialInfo.lastSerial;
    this._droppedPackets = serialInfo.droppedPackets;

    if (this.state.timerStatus === 'solved') {
      if (this.cubeSimulator) {
        this.cubeSimulator.applyMove(moveNotation);
      }
      applyMoveTo3D(moveNotation);
      return;
    }

    if (this.state.timerStatus === 'scrambling') {
      if (this.cubeSimulator) {
        this.cubeSimulator.applyMove(moveNotation);
      }
      applyMoveTo3D(moveNotation);

      const result = processScrambleTurn({
        scrambleMoves: this.state.scrambleMoves,
        scrambleIndex: this.state.scrambleIndex,
        scrambleSubStep: this.state.scrambleSubStep,
        subStepDir: this._subStepDir,
        errorStack: this._errorStack,
        moveNotation
      });

      const initialMoves = parseScramble(this.state.scramble);
      const nextMoves = result.isCompleted
        ? initialMoves
        : (result.scrambleMoves || this.state.scrambleMoves);
      const nextIndex = result.isCompleted
        ? initialMoves.length
        : result.scrambleIndex;

      this.state.scrambleMoves = nextMoves;
      this.state.scrambleIndex = nextIndex;
      this.state.scrambleSubStep = result.scrambleSubStep;
      this.state.scrambleError = result.scrambleError;
      this._subStepDir = result.subStepDir;
      this._errorStack = result.errorStack;
      this.state.scrambleTracking = buildScrambleTracking(
        nextMoves,
        nextIndex,
        result.scrambleSubStep,
        result.scrambleError
      );

      if (result.isCompleted) {
        if (this._autoInspectOnScrambleEnd) {
          this.state.timerStatus = 'inspecting';
          this.state.inspectionStartTime = Date.now();
        } else {
          this.state.timerStatus = 'scrambled';
        }
      }
      return;
    }

    if (this.cubeSimulator) {
      this.cubeSimulator.applyMove(moveNotation);
    }

    let currentTimerStatus = this.state.timerStatus;
    let startTime = this.state.timerStartTime;

    if (currentTimerStatus === 'scrambled' || currentTimerStatus === 'inspecting') {
      this._scrambleRequestId += 1;
      if (this.state.scrambleGenerationStatus === 'loading') {
        this.state.scrambleGenerationStatus = 'idle';
      }
      const baseNow = explicitTimestamp ?? Date.now();
      currentTimerStatus = 'solving';
      startTime = baseNow;
      this.state.wallStartTime = baseNow;
      this.state.inspectionStartTime = 0;
      this.state.currentPhase = 'cross';
      this.state.activeCrossFace = 'auto';
      this.state.phaseSplits = {};
      this.state.phaseSteps = [];
      this._lastPhaseSplitMs = 0;
      this._lastPhaseMoves = 0;
      this._f2lBreakdown = {};
      this._f2lCompletedSlots = [];
      this._lastF2LSplitMs = 0;
      this._lastF2LMoves = 0;
      this._droppedPackets = 0;
      this._gyroSamples = [];
      this._lastGyroSampleWallMs = 0;
    }

    const prevMoveEntry = this.state.moveHistory.length > 0
      ? this.state.moveHistory[this.state.moveHistory.length - 1]
      : null;
    const timing = resolveMoveTiming({
      moveData,
      explicitTimestamp,
      prevMoveEntry,
      solveStartWallMs: startTime
    });
    const now = timing.timestamp;

    const newMoveCount = this.state.moveCount + 1;
    this.state.moveHistory.push({
      move: moveNotation,
      timestamp: timing.timestamp,
      relMs: timing.relMs,
      stepTime: timing.stepTime,
      cubeTimestamp: timing.cubeTimestamp,
      serial: serialInfo.serial
    });

    let elapsed = this.state.elapsedMs;
    let tps = this.state.currentTps;

    if (currentTimerStatus === 'solving') {
      elapsed = Math.max(1, timing.relMs > 0 ? timing.relMs : (now - (startTime ?? now)));
      tps = safeTps(newMoveCount, elapsed);

      const facelets = this.cubeSimulator ? this.cubeSimulator.getFaceletString() : null;
      const isCrossU = this.state.targetPhase === 'cross_u';
      const isSolved = isTargetPhaseComplete(this.cubeSimulator, this.state.targetPhase);

      const phaseUpdate = advanceSolvePhases({
        currentPhase: this.state.currentPhase,
        facelets,
        elapsedMs: elapsed,
        currentMoveCount: newMoveCount,
        lastPhaseSplitMs: this._lastPhaseSplitMs,
        lastPhaseMoves: this._lastPhaseMoves,
        phaseSplits: this.state.phaseSplits,
        phaseSteps: this.state.phaseSteps,
        crossFace: isCrossU ? 'U' : (this.state.activeCrossFace || 'auto'),
        forceComplete: !isCrossU && isSolved,
        f2lBreakdown: this._f2lBreakdown,
        completedF2LSlots: this._f2lCompletedSlots,
        lastF2LSplitMs: this._lastF2LSplitMs,
        lastF2LMoves: this._lastF2LMoves,
        moveHistory: this.state.moveHistory,
        timestamp: now
      });

      this.state.currentPhase = phaseUpdate.currentPhase;
      this.state.activeCrossFace = phaseUpdate.crossFace;
      this.state.phaseSplits = phaseUpdate.phaseSplits;
      this.state.phaseSteps = phaseUpdate.phaseSteps;
      this._lastPhaseSplitMs = phaseUpdate.lastPhaseSplitMs;
      this._lastPhaseMoves = phaseUpdate.lastPhaseMoves;
      this._f2lBreakdown = phaseUpdate.f2lBreakdown;
      this._f2lCompletedSlots = phaseUpdate.completedF2LSlots;
      this._lastF2LSplitMs = phaseUpdate.lastF2LSplitMs;
      this._lastF2LMoves = phaseUpdate.lastF2LMoves;

      if (isSolved) {
        currentTimerStatus = 'solved';
        this.state.finalTps = tps;
        if (!isCrossU) {
          const solveRecord = buildSolveRecord({
            now,
            elapsedMs: elapsed,
            moveCount: newMoveCount,
            tps,
            scramble: this.state.scramble,
            moveHistory: this.state.moveHistory,
            phaseSplits: this.state.phaseSplits,
            phaseSteps: this.state.phaseSteps,
            f2lBreakdown: phaseUpdate.f2lBreakdown,
            crossFace: phaseUpdate.crossFace,
            gyroSamples: this._gyroSamples,
            droppedPackets: this._droppedPackets
          });
          this.state.sessionSolves.push(solveRecord);
          saveSessionSolves(this.state.sessionSolves);
        }
      }
    }

    this.state.timerStatus = currentTimerStatus;
    this.state.timerStartTime = startTime;
    this.state.moveCount = newMoveCount;
    this.state.elapsedMs = elapsed;
    this.state.currentTps = tps;

    applyMoveTo3D(moveNotation);
  }

  _stopTimer(now = Date.now()) {
    if (this.state.timerStatus !== 'solving') return;
    const isCrossU = this.state.targetPhase === 'cross_u';
    this.state.timerStatus = 'solved';
    const elapsed = Math.max(1, now - (this.state.timerStartTime ?? now));
    const finalTps = safeTps(this.state.moveCount, elapsed);
    this.state.elapsedMs = elapsed;
    this.state.finalTps = finalTps;
    this.state.currentTps = finalTps;

    const facelets = this.cubeSimulator ? this.cubeSimulator.getFaceletString() : null;
    const phaseUpdate = advanceSolvePhases({
      currentPhase: this.state.currentPhase,
      facelets,
      elapsedMs: elapsed,
      currentMoveCount: this.state.moveCount,
      lastPhaseSplitMs: this._lastPhaseSplitMs,
      lastPhaseMoves: this._lastPhaseMoves,
      phaseSplits: this.state.phaseSplits,
      phaseSteps: this.state.phaseSteps,
      crossFace: isCrossU ? 'U' : (this.state.activeCrossFace || 'auto'),
      forceComplete: !isCrossU,
      f2lBreakdown: this._f2lBreakdown,
      completedF2LSlots: this._f2lCompletedSlots,
      lastF2LSplitMs: this._lastF2LSplitMs,
      lastF2LMoves: this._lastF2LMoves,
      moveHistory: this.state.moveHistory,
      timestamp: now
    });
    this.state.currentPhase = phaseUpdate.currentPhase;
    this.state.activeCrossFace = phaseUpdate.crossFace;
    this.state.phaseSplits = phaseUpdate.phaseSplits;
    this.state.phaseSteps = phaseUpdate.phaseSteps;
    this._lastPhaseSplitMs = phaseUpdate.lastPhaseSplitMs;
    this._lastPhaseMoves = phaseUpdate.lastPhaseMoves;
    this._f2lBreakdown = phaseUpdate.f2lBreakdown;
    this._f2lCompletedSlots = phaseUpdate.completedF2LSlots;
    this._lastF2LSplitMs = phaseUpdate.lastF2LSplitMs;
    this._lastF2LMoves = phaseUpdate.lastF2LMoves;

    if (!isCrossU) {
      const solveRecord = buildSolveRecord({
        now,
        elapsedMs: elapsed,
        moveCount: this.state.moveCount,
        tps: finalTps,
        scramble: this.state.scramble,
        moveHistory: this.state.moveHistory,
        phaseSplits: this.state.phaseSplits,
        phaseSteps: this.state.phaseSteps,
        f2lBreakdown: phaseUpdate.f2lBreakdown,
        crossFace: phaseUpdate.crossFace,
        gyroSamples: this._gyroSamples,
        droppedPackets: this._droppedPackets
      });
      this.state.sessionSolves.push(solveRecord);
      saveSessionSolves(this.state.sessionSolves);
    }
  }

  newScramble(customScramble, options = {}) {
    if (!customScramble) {
      const requestId = ++this._scrambleRequestId;
      this.state.scrambleGenerationStatus = 'loading';
      this.state.scrambleGenerationError = false;
      return generateRandomScramble()
        .then(scramble => {
          if (requestId !== this._scrambleRequestId) return null;
          const st = this.state.timerStatus;
          if (st === 'solving' || st === 'inspecting') {
            if (this.state.scrambleGenerationStatus === 'loading') {
              this.state.scrambleGenerationStatus = 'idle';
            }
            return null;
          }
          if (!scramble) {
            this.state.scrambleGenerationStatus = 'error';
            this.state.scrambleGenerationError = true;
            return null;
          }
          return this.newScramble(scramble, options);
        })
        .catch(error => {
          console.error('Unable to generate a Smart Cube scramble:', error);
          if (requestId === this._scrambleRequestId) {
            const st = this.state.timerStatus;
            if (st === 'solving' || st === 'inspecting') {
              this.state.scrambleGenerationStatus = 'idle';
            } else {
              this.state.scrambleGenerationStatus = 'error';
              this.state.scrambleGenerationError = true;
            }
          }
          return null;
        });
    }
    this._scrambleRequestId += 1;
    const scramble = customScramble;
    if (options?.trackScramble) {
      return this.startScrambleTracking(scramble, options);
    }
    const moves = parseScramble(scramble);
    this.state.scramble = scramble;
    this.state.scrambleGenerationStatus = 'idle';
    this.state.scrambleGenerationError = false;
    this.state.targetPhase = normalizeTargetPhase(options?.targetPhase);
    this.state.scrambleMoves = moves;
    this.state.scrambleIndex = moves.length;
    this.state.scrambleSubStep = 0;
    this.state.scrambleError = null;
    this.state.scrambleTracking = buildScrambleTracking(moves, moves.length, 0, null);
    this._subStepDir = null;
    this._errorStack = [];
    this.state.timerStatus = options?.autoInspect ? 'inspecting' : 'scrambled';
    this.state.timerStartTime = 0;
    this.state.wallStartTime = 0;
    this.state.inspectionStartTime = options?.autoInspect ? Date.now() : 0;
    this.state.moveCount = 0;
    this.state.elapsedMs = 0;
    this.state.currentTps = 0;
    this.state.finalTps = null;
    this.state.moveHistory = [];
    this.state.currentPhase = 'cross';
    this.state.activeCrossFace = 'auto';
    this.state.phaseSplits = {};
    this.state.phaseSteps = [];
    this._lastPhaseSplitMs = 0;
    this._lastPhaseMoves = 0;
    this._f2lBreakdown = {};
    this._f2lCompletedSlots = [];
    this._lastF2LSplitMs = 0;
    this._lastF2LMoves = 0;
    this._lastSerial = null;
    this._droppedPackets = 0;
    this._gyroSamples = [];
    this._lastGyroSampleWallMs = 0;
    if (this.cubeSimulator) {
      this.cubeSimulator = new CubeStateSimulator();
      this.cubeSimulator.applyMoves(scramble);
    }
    return scramble;
  }

  recalibrateGyro() {
    const current = this.state.gyroQuaternion;
    this.state.gyroZeroQuaternion = current ? [...current] : [0, 0, 0, 1];
    this.state.gyroQuaternion = [0, 0, 0, 1];
  }

  toggleGyroActive(active) {
    this.state.isGyroActive = typeof active === 'boolean' ? active : !this.state.isGyroActive;
  }

  resetSolve() {
    this._scrambleRequestId += 1;
    const currentScramble = this.state.scramble;
    if (!currentScramble) {
      return this.startScrambleTracking(null, { autoInspect: true });
    }
    if (this.state.scrambleGenerationStatus === 'loading') {
      this.state.scrambleGenerationStatus = 'idle';
    }
    this.state.timerStatus = 'idle';
    this.state.timerStartTime = 0;
    this.state.wallStartTime = 0;
    this.state.inspectionStartTime = 0;
    this.state.elapsedMs = 0;
    this.state.moveCount = 0;
    this.state.currentTps = 0;
    this.state.finalTps = null;
    this.state.moveHistory = [];
    this.state.currentPhase = 'cross';
    this.state.activeCrossFace = 'auto';
    this.state.phaseSplits = {};
    this.state.phaseSteps = [];
    this._lastPhaseSplitMs = 0;
    this._lastPhaseMoves = 0;
    this._f2lBreakdown = {};
    this._f2lCompletedSlots = [];
    this._lastF2LSplitMs = 0;
    this._lastF2LMoves = 0;
    this._lastSerial = null;
    this._droppedPackets = 0;
    this._gyroSamples = [];
    this._lastGyroSampleWallMs = 0;
    const initialMoves = parseScramble(this.state.scramble);
    this.state.scrambleMoves = initialMoves;
    this.state.scrambleIndex = 0;
    this.state.scrambleSubStep = 0;
    this.state.scrambleError = null;
    this._subStepDir = null;
    this._errorStack = [];
    this.state.scrambleTracking = buildScrambleTracking(initialMoves, 0, 0, null);
    if (this.cubeSimulator) {
      this.cubeSimulator = new CubeStateSimulator();
    }
  }

  recordSolve(record) {
    this.state.sessionSolves.push(record);
    saveSessionSolves(this.state.sessionSolves);
  }

  deleteSolve(id) {
    this.state.sessionSolves = this.state.sessionSolves.filter(s => s.id !== id);
    saveSessionSolves(this.state.sessionSolves);
  }

  clearSessionSolves() {
    this.state.sessionSolves = [];
    saveSessionSolves([]);
  }

  clearSession() {
    this.clearSessionSolves();
  }

  updateSolvePenalty(id, penalty) {
    this.state.sessionSolves = this.state.sessionSolves.map(s => {
      if (s.id !== id) return s;
      const { isDnf: _dropped, ...rest } = s;
      return { ...rest, penalty };
    });
    saveSessionSolves(this.state.sessionSolves);
  }
}

// État interne du store singleton Zustand (utilisé par l'interface React)
let zustandCubeSimulator = new CubeStateSimulator();
let zustandSubStepDir = null;
let zustandErrorStack = [];
let zustandLastPhaseSplitMs = 0;
let zustandLastPhaseMoves = 0;
let zustandF2lBreakdown = {};
let zustandF2lCompletedSlots = [];
let zustandLastF2LSplitMs = 0;
let zustandLastF2LMoves = 0;
let zustandLastSerial = null;
let zustandDroppedPackets = 0;
let zustandGyroSamples = [];
let zustandLastGyroSampleWallMs = 0;
let zustandAutoInspect = true;
let zustandScrambleRequestId = 0;

const defaultScramble = '';
const defaultMoves = [];
const initialLocalSession = assignMissingSolveNumbers(loadSessionSolves(), 1);
let hydrationPromise = null;

const rawZustandStore = create((set, get) => {
  const persistSolveList = async (solves, nextSolveNumber) => {
    try {
      const result = await saveSmartCubeSolvesAsync(solves, nextSolveNumber);
      if (!result.ok) {
        console.error('Unable to persist Smart Cube solves:', result.error);
      }
      set({ persistenceError: !result.ok });
      return result;
    } catch (error) {
      console.error('Unable to persist Smart Cube solves:', error);
      set({ persistenceError: true });
      return { ok: false, error };
    }
  };

  defaultGanBleDriver.onStatusChange = (status, error) => {
    set({
      connectionStatus: status,
      errorMessage: error || null,
      ...(status === 'disconnected' || status === 'error'
        ? { deviceName: null, batteryLevel: null }
        : {})
    });
  };

  defaultGanBleDriver.onBattery = (level) => {
    const normalized = normalizeBatteryValue(level);
    if (normalized !== null) {
      set({ batteryLevel: normalized });
    }
  };

  defaultGanBleDriver.onMove = (moveData) => {
    get().handleIncomingMove(moveData);
  };

  defaultGanBleDriver.onGyro = (quaternion) => {
    const state = get();
    zustandLastGyroSampleWallMs = trySampleGyro(
      zustandGyroSamples,
      quaternion,
      zustandLastGyroSampleWallMs,
      state.wallStartTime || state.timerStartTime,
      state.timerStatus
    );
    set({ gyroQuaternion: quaternion });
  };

  defaultGanBleDriver.onFacelets = (facelets) => {
    // Ne pas écraser le simulateur en plein mélange guidé
    if (get().timerStatus !== 'scrambling') {
      zustandCubeSimulator = new CubeStateSimulator(facelets);
    }
    if (get().timerStatus === 'solving' && isTargetPhaseComplete(zustandCubeSimulator, get().targetPhase)) {
      get()._stopTimer();
    }
  };

  return {
    connectionStatus: 'disconnected',
    deviceName: null,
    macAddress: loadCachedMac(),
    batteryLevel: null,
    gyroQuaternion: null,
    errorMessage: null,

    isMacModalOpen: false,

    isGyroActive: true,
    gyroZeroQuaternion: null,

    // Par défaut, démarre directement en mode guide de mélange interactif
    timerStatus: 'idle',
    timerStartTime: 0,
    wallStartTime: 0,
    inspectionStartTime: 0,
    elapsedMs: 0,
    moveCount: 0,
    currentTps: 0,
    finalTps: null,
    moveHistory: [],
    sessionSolves: initialLocalSession.solves,
    nextSolveNumber: initialLocalSession.nextSolveNumber,
    isHistoryHydrated: typeof indexedDB === 'undefined',
    persistenceError: false,
    scramble: defaultScramble,
    scrambleMoves: defaultMoves,
    scrambleIndex: 0,
    scrambleSubStep: 0,
    scrambleError: null,
    scrambleTracking: buildScrambleTracking(defaultMoves, 0, 0, null),
    scrambleGenerationStatus: 'idle',
    scrambleGenerationError: false,
    targetPhase: 'full',
    currentPhase: 'cross',
    activeCrossFace: 'auto',
    phaseSplits: {},
    phaseSteps: [],

    openMacModal: () => set({ isMacModalOpen: true }),
    closeMacModal: () => set({ isMacModalOpen: false }),

    setMacAddress: (rawMac, persist = true) => {
      if (!isValidMacAddress(rawMac)) {
        throw new Error('Format d’adresse MAC invalide');
      }
      const formatted = persist ? saveCachedMac(rawMac) : formatMacAddress(rawMac);
      set({ macAddress: formatted, isMacModalOpen: false });
      return formatted;
    },

    clearMac: () => {
      clearCachedMac();
      set({ macAddress: null });
    },

    refreshBattery: async () => {
      if (get().connectionStatus !== 'connected') return null;
      try {
        const res = await defaultGanBleDriver.requestBattery();
        const normalized = normalizeBatteryValue(res ?? defaultGanBleDriver.batteryLevel);
        if (normalized !== null) {
          set({ batteryLevel: normalized });
        }
        return normalized;
      } catch {
        return null;
      }
    },

    connect: async (deviceInstance = null, explicitMac = null, options = {}) => {
      const autoStartScramble = options?.autoStartScramble !== false;
      const state = get();
      const targetMac = explicitMac || state.macAddress || loadCachedMac();

      if (!targetMac && !deviceInstance) {
        set({ isMacModalOpen: true });
        return;
      }

      set({ connectionStatus: 'connecting', errorMessage: null });

      try {
        if (targetMac) {
          defaultGanBleDriver.setMacAddress(targetMac);
        }
        const info = await defaultGanBleDriver.connect(deviceInstance);
        const initialBatt = normalizeBatteryValue(info?.batteryLevel ?? defaultGanBleDriver.batteryLevel);
        set({
          connectionStatus: 'connected',
          deviceName: info?.deviceName || 'GAN 16 ui',
          macAddress: targetMac || info?.macAddress || null,
          ...(initialBatt !== null ? { batteryLevel: initialBatt } : {})
        });

        // Lance automatiquement le guide de mélange à la connexion si inactif ou terminé
        if (
          autoStartScramble &&
          (get().timerStatus === 'idle' || get().timerStatus === 'solved') &&
          get().scrambleGenerationStatus !== 'loading'
        ) {
          get().startScrambleTracking(get().scramble, { autoInspect: true });
        }

        await defaultGanBleDriver.requestHardware().catch(() => {});
        await delay(POST_CONNECT_GAP_MS);
        await defaultGanBleDriver.requestFacelets().catch(() => {});
        await delay(POST_CONNECT_GAP_MS);
        await get().refreshBattery();

        // Relances non bloquantes si le cube GAN ignore la 1re requête batterie pendant l'init GATT
        for (const waitMs of [500, 1400, 2800]) {
          setTimeout(() => {
            if (get().connectionStatus === 'connected' && get().batteryLevel === null) {
              get().refreshBattery();
            }
          }, waitMs);
        }
      } catch (err) {
        set({
          connectionStatus: 'error',
          errorMessage: err.message || 'Erreur lors de la connexion Bluetooth'
        });
        throw err;
      }
    },

    disconnect: () => {
      zustandScrambleRequestId += 1;
      defaultGanBleDriver.disconnect();
      zustandLastSerial = null;
      zustandDroppedPackets = 0;
      zustandGyroSamples = [];
      zustandLastGyroSampleWallMs = 0;
      set(s => ({
        connectionStatus: 'disconnected',
        deviceName: null,
        batteryLevel: null,
        errorMessage: null,
        ...(s.scrambleGenerationStatus === 'loading' ? { scrambleGenerationStatus: 'idle' } : {})
      }));
    },

    cancelPendingScramble: () => {
      zustandScrambleRequestId += 1;
      if (get().scrambleGenerationStatus === 'loading') {
        set({ scrambleGenerationStatus: 'idle' });
      }
    },

    resetTargetPhase: () => set({ targetPhase: 'full' }),

    startScrambleTracking: (scrambleString, options = {}) => {
      if (!scrambleString) {
        const requestId = ++zustandScrambleRequestId;
        set({ scrambleGenerationStatus: 'loading', scrambleGenerationError: false });
        return generateRandomScramble()
          .then(scramble => {
            if (requestId !== zustandScrambleRequestId) return null;
            const st = get().timerStatus;
            if (st === 'solving' || st === 'inspecting') {
              if (get().scrambleGenerationStatus === 'loading') {
                set({ scrambleGenerationStatus: 'idle' });
              }
              return null;
            }
            if (!scramble) {
              set({ scrambleGenerationStatus: 'error', scrambleGenerationError: true });
              return null;
            }
            return get().startScrambleTracking(scramble, options);
          })
          .catch(error => {
            console.error('Unable to generate a Smart Cube scramble:', error);
            if (requestId === zustandScrambleRequestId) {
              const st = get().timerStatus;
              if (st === 'solving' || st === 'inspecting') {
                set({ scrambleGenerationStatus: 'idle' });
              } else {
                set({ scrambleGenerationStatus: 'error', scrambleGenerationError: true });
              }
            }
            return null;
          });
      }
      zustandScrambleRequestId += 1;
      const scramble = scrambleString;
      const moves = parseScramble(scramble);
      zustandCubeSimulator = new CubeStateSimulator();
      zustandSubStepDir = null;
      zustandErrorStack = [];
      zustandLastPhaseSplitMs = 0;
      zustandLastPhaseMoves = 0;
      zustandF2lBreakdown = {};
      zustandF2lCompletedSlots = [];
      zustandLastF2LSplitMs = 0;
      zustandLastF2LMoves = 0;
      zustandLastSerial = null;
      zustandDroppedPackets = 0;
      zustandGyroSamples = [];
      zustandLastGyroSampleWallMs = 0;
      zustandAutoInspect = options.autoInspect !== undefined ? Boolean(options.autoInspect) : true;
      try {
        useCubeStore.getState().initCube(3);
      } catch {
        // Ignore en environnement Node sans WebGL
      }
      set({
        scramble,
        scrambleGenerationStatus: 'idle',
        scrambleGenerationError: false,
        targetPhase: normalizeTargetPhase(options?.targetPhase),
        scrambleMoves: moves,
        scrambleIndex: 0,
        scrambleSubStep: 0,
        scrambleError: null,
        scrambleTracking: buildScrambleTracking(moves, 0, 0, null),
        timerStatus: 'scrambling',
        timerStartTime: 0,
        wallStartTime: 0,
        inspectionStartTime: 0,
        elapsedMs: 0,
        moveCount: 0,
        currentTps: 0,
        finalTps: null,
        moveHistory: [],
        currentPhase: 'cross',
        activeCrossFace: 'auto',
        phaseSplits: {},
        phaseSteps: []
      });
      return scramble;
    },

    startInspection: () => {
      const st = get().timerStatus;
      if (st === 'scrambled' || st === 'scrambling') {
        zustandScrambleRequestId += 1;
        set(s => ({
          timerStatus: 'inspecting',
          inspectionStartTime: Date.now(),
          ...(s.scrambleGenerationStatus === 'loading' ? { scrambleGenerationStatus: 'idle' } : {})
        }));
      }
    },

    handleIncomingMove: (moveData, explicitTimestamp = null) => {
      const state = get();
      const moveNotation = typeof moveData === 'string' ? moveData : moveData?.move;
      if (!moveNotation) return;

      const serialInfo = processSerialPacket(
        moveData,
        zustandLastSerial,
        zustandDroppedPackets,
        state.timerStatus === 'solving'
      );
      if (serialInfo.duplicate) return;
      zustandLastSerial = serialInfo.lastSerial;
      zustandDroppedPackets = serialInfo.droppedPackets;

      if (state.timerStatus === 'solved') {
        zustandCubeSimulator.applyMove(moveNotation);
        applyMoveTo3D(moveNotation);
        return;
      }

      if (state.timerStatus === 'scrambling') {
        zustandCubeSimulator.applyMove(moveNotation);
        applyMoveTo3D(moveNotation);

        const result = processScrambleTurn({
          scrambleMoves: state.scrambleMoves,
          scrambleIndex: state.scrambleIndex,
          scrambleSubStep: state.scrambleSubStep,
          subStepDir: zustandSubStepDir,
          errorStack: zustandErrorStack,
          moveNotation
        });

        zustandSubStepDir = result.subStepDir;
        zustandErrorStack = result.errorStack;

        const initialMoves = parseScramble(state.scramble);
        const nextMoves = result.isCompleted
          ? initialMoves
          : (result.scrambleMoves || state.scrambleMoves);
        const nextIndex = result.isCompleted
          ? initialMoves.length
          : result.scrambleIndex;
        const nextStatusPatch = result.isCompleted
          ? (zustandAutoInspect
              ? { timerStatus: 'inspecting', inspectionStartTime: Date.now() }
              : { timerStatus: 'scrambled' })
          : {};

        set({
          scrambleMoves: nextMoves,
          scrambleIndex: nextIndex,
          scrambleSubStep: result.scrambleSubStep,
          scrambleError: result.scrambleError,
          scrambleTracking: buildScrambleTracking(
            nextMoves,
            nextIndex,
            result.scrambleSubStep,
            result.scrambleError
          ),
          ...nextStatusPatch
        });
        return;
      }

      zustandCubeSimulator.applyMove(moveNotation);

      let currentTimerStatus = state.timerStatus;
      let startTime = state.timerStartTime;
      let wallStart = state.wallStartTime;
      let currentPhase = state.currentPhase;
      let activeCrossFace = state.activeCrossFace || 'auto';
      let phaseSplits = state.phaseSplits;
      let phaseSteps = state.phaseSteps;

      if (currentTimerStatus === 'scrambled' || currentTimerStatus === 'inspecting') {
        zustandScrambleRequestId += 1;
        if (state.scrambleGenerationStatus === 'loading') {
          set({ scrambleGenerationStatus: 'idle' });
        }
        const baseNow = explicitTimestamp ?? Date.now();
        currentTimerStatus = 'solving';
        startTime = baseNow;
        wallStart = baseNow;
        currentPhase = 'cross';
        activeCrossFace = 'auto';
        phaseSplits = {};
        phaseSteps = [];
        zustandLastPhaseSplitMs = 0;
        zustandLastPhaseMoves = 0;
        zustandF2lBreakdown = {};
        zustandF2lCompletedSlots = [];
        zustandLastF2LSplitMs = 0;
        zustandLastF2LMoves = 0;
        zustandDroppedPackets = 0;
        zustandGyroSamples = [];
        zustandLastGyroSampleWallMs = 0;
      }

      const prevMoveEntry = state.moveHistory.length > 0
        ? state.moveHistory[state.moveHistory.length - 1]
        : null;
      const timing = resolveMoveTiming({
        moveData,
        explicitTimestamp,
        prevMoveEntry,
        solveStartWallMs: startTime
      });
      const now = timing.timestamp;

      const newMoveCount = state.moveCount + 1;
      const newHistory = [
        ...state.moveHistory,
        {
          move: moveNotation,
          timestamp: timing.timestamp,
          relMs: timing.relMs,
          stepTime: timing.stepTime,
          cubeTimestamp: timing.cubeTimestamp,
          serial: serialInfo.serial
        }
      ];

      let elapsed = state.elapsedMs;
      let tps = state.currentTps;
      let finalTps = state.finalTps;
      let nextSessionSolves = state.sessionSolves;

      if (currentTimerStatus === 'solving') {
        elapsed = Math.max(1, timing.relMs > 0 ? timing.relMs : (now - (startTime ?? now)));
        tps = safeTps(newMoveCount, elapsed);

        const facelets = zustandCubeSimulator ? zustandCubeSimulator.getFaceletString() : null;
        const isCrossU = state.targetPhase === 'cross_u';
        const isSolved = isTargetPhaseComplete(zustandCubeSimulator, state.targetPhase);

        const phaseUpdate = advanceSolvePhases({
          currentPhase,
          facelets,
          elapsedMs: elapsed,
          currentMoveCount: newMoveCount,
          lastPhaseSplitMs: zustandLastPhaseSplitMs,
          lastPhaseMoves: zustandLastPhaseMoves,
          phaseSplits,
          phaseSteps,
          crossFace: isCrossU ? 'U' : activeCrossFace,
          forceComplete: !isCrossU && isSolved,
          f2lBreakdown: zustandF2lBreakdown,
          completedF2LSlots: zustandF2lCompletedSlots,
          lastF2LSplitMs: zustandLastF2LSplitMs,
          lastF2LMoves: zustandLastF2LMoves,
          moveHistory: newHistory,
          timestamp: now
        });

        currentPhase = phaseUpdate.currentPhase;
        activeCrossFace = phaseUpdate.crossFace;
        phaseSplits = phaseUpdate.phaseSplits;
        phaseSteps = phaseUpdate.phaseSteps;
        zustandLastPhaseSplitMs = phaseUpdate.lastPhaseSplitMs;
        zustandLastPhaseMoves = phaseUpdate.lastPhaseMoves;
        zustandF2lBreakdown = phaseUpdate.f2lBreakdown;
        zustandF2lCompletedSlots = phaseUpdate.completedF2LSlots;
        zustandLastF2LSplitMs = phaseUpdate.lastF2LSplitMs;
        zustandLastF2LMoves = phaseUpdate.lastF2LMoves;

        if (isSolved) {
          currentTimerStatus = 'solved';
          finalTps = tps;
          if (!isCrossU) {
            const assignedNumber = state.nextSolveNumber || 1;
            const nextNum = Math.max(assignedNumber + 1, state.nextSolveNumber || 1);
            const solveRecord = buildSolveRecord({
              now,
              elapsedMs: elapsed,
              moveCount: newMoveCount,
              tps,
              scramble: state.scramble,
              moveHistory: newHistory,
              phaseSplits,
              phaseSteps,
              f2lBreakdown: phaseUpdate.f2lBreakdown,
              crossFace: phaseUpdate.crossFace,
              gyroSamples: zustandGyroSamples,
              droppedPackets: zustandDroppedPackets,
              solveNumber: assignedNumber
            });
            nextSessionSolves = [...nextSessionSolves, solveRecord];
            void persistSolveList(nextSessionSolves, nextNum);
            recordDetectedCfopAlgos(solveRecord);
            set({
              timerStatus: currentTimerStatus,
              timerStartTime: startTime,
              wallStartTime: wallStart,
              moveCount: newMoveCount,
              moveHistory: newHistory,
              elapsedMs: elapsed,
              currentTps: tps,
              finalTps,
              sessionSolves: nextSessionSolves,
              nextSolveNumber: nextNum,
              currentPhase,
              activeCrossFace,
              phaseSplits,
              phaseSteps
            });
          } else {
            set({
              timerStatus: currentTimerStatus,
              timerStartTime: startTime,
              wallStartTime: wallStart,
              moveCount: newMoveCount,
              moveHistory: newHistory,
              elapsedMs: elapsed,
              currentTps: tps,
              finalTps,
              currentPhase,
              activeCrossFace,
              phaseSplits,
              phaseSteps
            });
          }
          applyMoveTo3D(moveNotation);
          return;
        }
      }

      set({
        timerStatus: currentTimerStatus,
        timerStartTime: startTime,
        wallStartTime: wallStart,
        moveCount: newMoveCount,
        moveHistory: newHistory,
        elapsedMs: elapsed,
        currentTps: tps,
        finalTps,
        sessionSolves: nextSessionSolves,
        currentPhase,
        activeCrossFace,
        phaseSplits,
        phaseSteps
      });

      applyMoveTo3D(moveNotation);
    },

    _stopTimer: (now = Date.now()) => {
      const state = get();
      if (state.timerStatus !== 'solving') return;
      const isCrossU = state.targetPhase === 'cross_u';
      const elapsed = Math.max(1, now - (state.timerStartTime ?? now));
      const finalTps = safeTps(state.moveCount, elapsed);

      const facelets = zustandCubeSimulator ? zustandCubeSimulator.getFaceletString() : null;
      const phaseUpdate = advanceSolvePhases({
        currentPhase: state.currentPhase,
        facelets,
        elapsedMs: elapsed,
        currentMoveCount: state.moveCount,
        lastPhaseSplitMs: zustandLastPhaseSplitMs,
        lastPhaseMoves: zustandLastPhaseMoves,
        phaseSplits: state.phaseSplits,
        phaseSteps: state.phaseSteps,
        crossFace: isCrossU ? 'U' : (state.activeCrossFace || 'auto'),
        forceComplete: !isCrossU,
        f2lBreakdown: zustandF2lBreakdown,
        completedF2LSlots: zustandF2lCompletedSlots,
        lastF2LSplitMs: zustandLastF2LSplitMs,
        lastF2LMoves: zustandLastF2LMoves,
        moveHistory: state.moveHistory,
        timestamp: now
      });
      zustandLastPhaseSplitMs = phaseUpdate.lastPhaseSplitMs;
      zustandLastPhaseMoves = phaseUpdate.lastPhaseMoves;
      zustandF2lBreakdown = phaseUpdate.f2lBreakdown;
      zustandF2lCompletedSlots = phaseUpdate.completedF2LSlots;
      zustandLastF2LSplitMs = phaseUpdate.lastF2LSplitMs;
      zustandLastF2LMoves = phaseUpdate.lastF2LMoves;

      if (isCrossU) {
        set({
          timerStatus: 'solved',
          elapsedMs: elapsed,
          finalTps,
          currentTps: finalTps,
          currentPhase: phaseUpdate.currentPhase,
          activeCrossFace: phaseUpdate.crossFace,
          phaseSplits: phaseUpdate.phaseSplits,
          phaseSteps: phaseUpdate.phaseSteps
        });
        return;
      }

      const assignedNumber = state.nextSolveNumber || 1;
      const nextNum = Math.max(assignedNumber + 1, state.nextSolveNumber || 1);
      const solveRecord = buildSolveRecord({
        now,
        elapsedMs: elapsed,
        moveCount: state.moveCount,
        tps: finalTps,
        scramble: state.scramble,
        moveHistory: state.moveHistory,
        phaseSplits: phaseUpdate.phaseSplits,
        phaseSteps: phaseUpdate.phaseSteps,
        f2lBreakdown: phaseUpdate.f2lBreakdown,
        crossFace: phaseUpdate.crossFace,
        gyroSamples: zustandGyroSamples,
        droppedPackets: zustandDroppedPackets,
        solveNumber: assignedNumber
      });
      const nextSessionSolves = [...state.sessionSolves, solveRecord];
      void persistSolveList(nextSessionSolves, nextNum);
      recordDetectedCfopAlgos(solveRecord);
      set({
        timerStatus: 'solved',
        elapsedMs: elapsed,
        finalTps,
        currentTps: finalTps,
        sessionSolves: nextSessionSolves,
        nextSolveNumber: nextNum,
        currentPhase: phaseUpdate.currentPhase,
        activeCrossFace: phaseUpdate.crossFace,
        phaseSplits: phaseUpdate.phaseSplits,
        phaseSteps: phaseUpdate.phaseSteps
      });
    },

    newScramble: (customScramble, options = {}) => {
      if (!customScramble) {
        const requestId = ++zustandScrambleRequestId;
        set({ scrambleGenerationStatus: 'loading', scrambleGenerationError: false });
        return generateRandomScramble()
          .then(scramble => {
            if (requestId !== zustandScrambleRequestId) return null;
            const st = get().timerStatus;
            if (st === 'solving' || st === 'inspecting') {
              if (get().scrambleGenerationStatus === 'loading') {
                set({ scrambleGenerationStatus: 'idle' });
              }
              return null;
            }
            if (!scramble) {
              set({ scrambleGenerationStatus: 'error', scrambleGenerationError: true });
              return null;
            }
            return get().newScramble(scramble, options);
          })
          .catch(error => {
            console.error('Unable to generate a Smart Cube scramble:', error);
            if (requestId === zustandScrambleRequestId) {
              const st = get().timerStatus;
              if (st === 'solving' || st === 'inspecting') {
                set({ scrambleGenerationStatus: 'idle' });
              } else {
                set({ scrambleGenerationStatus: 'error', scrambleGenerationError: true });
              }
            }
            return null;
          });
      }
      zustandScrambleRequestId += 1;
      const scramble = customScramble;
      if (options?.trackScramble) {
        return get().startScrambleTracking(scramble, options);
      }
      const moves = parseScramble(scramble);
      zustandCubeSimulator = new CubeStateSimulator();
      zustandCubeSimulator.applyMoves(scramble);
      zustandSubStepDir = null;
      zustandErrorStack = [];
      zustandLastPhaseSplitMs = 0;
      zustandLastPhaseMoves = 0;
      zustandF2lBreakdown = {};
      zustandF2lCompletedSlots = [];
      zustandLastF2LSplitMs = 0;
      zustandLastF2LMoves = 0;
      zustandLastSerial = null;
      zustandDroppedPackets = 0;
      zustandGyroSamples = [];
      zustandLastGyroSampleWallMs = 0;
      set({
        scramble,
        scrambleGenerationStatus: 'idle',
        scrambleGenerationError: false,
        targetPhase: normalizeTargetPhase(options?.targetPhase),
        scrambleMoves: moves,
        scrambleIndex: moves.length,
        scrambleSubStep: 0,
        scrambleError: null,
        scrambleTracking: buildScrambleTracking(moves, moves.length, 0, null),
        timerStatus: options?.autoInspect ? 'inspecting' : 'scrambled',
        timerStartTime: 0,
        wallStartTime: 0,
        inspectionStartTime: options?.autoInspect ? Date.now() : 0,
        elapsedMs: 0,
        moveCount: 0,
        moveHistory: [],
        currentTps: 0,
        finalTps: null,
        currentPhase: 'cross',
        activeCrossFace: 'auto',
        phaseSplits: {},
        phaseSteps: []
      });
      return scramble;
    },

    toggleGyroActive: (active) => {
      set((s) => ({ isGyroActive: typeof active === 'boolean' ? active : !s.isGyroActive }));
    },

    recalibrateGyro: () => {
      const current = get().gyroQuaternion;
      set({
        gyroZeroQuaternion: current ? [...current] : [0, 0, 0, 1],
        gyroQuaternion: [0, 0, 0, 1]
      });
    },

    resetSolve: () => {
      zustandScrambleRequestId += 1;
      const currentScramble = get().scramble;
      if (!currentScramble) {
        return get().startScrambleTracking(null, { autoInspect: true });
      }
      const moves = parseScramble(currentScramble);
      zustandCubeSimulator = new CubeStateSimulator();
      zustandSubStepDir = null;
      zustandErrorStack = [];
      zustandLastPhaseSplitMs = 0;
      zustandLastPhaseMoves = 0;
      zustandF2lBreakdown = {};
      zustandF2lCompletedSlots = [];
      zustandLastF2LSplitMs = 0;
      zustandLastF2LMoves = 0;
      zustandLastSerial = null;
      zustandDroppedPackets = 0;
      zustandGyroSamples = [];
      zustandLastGyroSampleWallMs = 0;
      try {
        useCubeStore.getState().initCube(3);
      } catch {
        // Ignore en environnement Node
      }
      set({
        timerStatus: 'scrambling',
        scrambleGenerationStatus: 'idle',
        scrambleGenerationError: false,
        timerStartTime: 0,
        wallStartTime: 0,
        inspectionStartTime: 0,
        elapsedMs: 0,
        moveCount: 0,
        currentTps: 0,
        finalTps: null,
        moveHistory: [],
        scrambleMoves: moves,
        scrambleIndex: 0,
        scrambleSubStep: 0,
        scrambleError: null,
        scrambleTracking: buildScrambleTracking(moves, 0, 0, null),
        currentPhase: 'cross',
        activeCrossFace: 'auto',
        phaseSplits: {},
        phaseSteps: []
      });
    },

    hydrateSolves: async () => {
      if (get().isHistoryHydrated) {
        return { solves: get().sessionSolves, nextSolveNumber: get().nextSolveNumber };
      }
      if (!hydrationPromise) {
        hydrationPromise = (async () => {
          const {
            solves: idbSolves,
            nextSolveNumber: idbCounter,
            storageError = false
          } = await loadSmartCubeSolvesAsync();
          const currentSolves = get().sessionSolves;
          const idbIds = new Set(idbSolves.map(s => s?.id).filter(Boolean));
          const preHydrationNew = currentSolves.filter(s => s?.id && !idbIds.has(s.id));

          let finalSolves = idbSolves;
          let finalCounter = idbCounter;
          let hadPersistenceError = storageError;
          if (preHydrationNew.length > 0 && typeof indexedDB !== 'undefined') {
            const merged = mergeImportedSolves(idbSolves, preHydrationNew, idbCounter);
            finalSolves = merged.solves;
            finalCounter = merged.nextSolveNumber;
            const saveResult = await persistSolveList(finalSolves, finalCounter);
            if (!saveResult.ok) hadPersistenceError = true;
          }

          set({
            sessionSolves: finalSolves,
            nextSolveNumber: finalCounter,
            isHistoryHydrated: true,
            persistenceError: hadPersistenceError
          });
          return { solves: finalSolves, nextSolveNumber: finalCounter };
        })().catch(() => {
          console.error('Unable to hydrate Smart Cube solve history.');
          set({ isHistoryHydrated: true, persistenceError: true });
          return { solves: get().sessionSolves, nextSolveNumber: get().nextSolveNumber };
        });
      }
      return hydrationPromise;
    },

    importSolvesJson: async (rawInput) => {
      await get().hydrateSolves();
      const imported = await parseImportedSolvesInput(rawInput);
      const merged = mergeImportedSolves(get().sessionSolves, imported, get().nextSolveNumber);
      const persistence = await persistSolveList(merged.solves, merged.nextSolveNumber);
      if (!persistence.ok) {
        throw new Error('Unable to save imported Smart Cube solves.');
      }
      set({
        sessionSolves: merged.solves,
        nextSolveNumber: merged.nextSolveNumber
      });
      return {
        addedCount: merged.addedCount,
        skippedCount: merged.skippedCount,
        total: merged.solves.length
      };
    },

    recordSolve: (record) => {
      const currentCounter = get().nextSolveNumber || 1;
      const assignedNumber = typeof record?.solveNumber === 'number' && Number.isInteger(record.solveNumber) && record.solveNumber > 0
        ? record.solveNumber
        : currentCounter;
      const nextNum = Math.max(currentCounter, assignedNumber + 1);
      const entry = normalizeSolveToV3({ ...record, solveNumber: assignedNumber });
      const next = [...get().sessionSolves, entry];
      void persistSolveList(next, nextNum);
      set({ sessionSolves: next, nextSolveNumber: nextNum });
    },

    deleteSolve: (id) => {
      const next = get().sessionSolves.filter(s => s.id !== id);
      void persistSolveList(next, get().nextSolveNumber);
      set({ sessionSolves: next });
    },

    clearSessionSolves: () => {
      void persistSolveList([], get().nextSolveNumber);
      set({ sessionSolves: [] });
    },

    clearSession: () => {
      get().clearSessionSolves();
    },

    updateSolvePenalty: (id, penalty) => {
      const next = get().sessionSolves.map(s => {
        if (s.id !== id) return s;
        const { isDnf: _dropped, ...rest } = s;
        return { ...rest, penalty };
      });
      void persistSolveList(next, get().nextSolveNumber);
      set({ sessionSolves: next });
    },

    attachOptimalCrossToSolve: (solveId, optimalCross) => {
      if (!solveId || !optimalCross || !Array.isArray(optimalCross.moves)) return;
      let changed = false;
      const next = get().sessionSolves.map(s => {
        if (s.id !== solveId) return s;
        changed = true;
        return normalizeSolveToV3({
          ...s,
          analysis: {
            ...(s.analysis || {}),
            optimalCross: {
              moves: optimalCross.moves,
              moveCount: optimalCross.moveCount ?? optimalCross.moves.length,
              face: optimalCross.face === 'D' ? 'D' : 'U'
            }
          }
        });
      });
      if (!changed) return;
      void persistSolveList(next, get().nextSolveNumber);
      set({ sessionSolves: next });
    }
  };
});

if (typeof indexedDB !== 'undefined') {
  setTimeout(() => {
    rawZustandStore.getState().hydrateSolves();
  }, 0);
}

export function useSmartCubeStore(...args) {
  if (new.target) {
    return new SmartCubeStore(...args);
  }
  return rawZustandStore(...args);
}

Object.assign(useSmartCubeStore, rawZustandStore);
useSmartCubeStore.getState = rawZustandStore.getState;
useSmartCubeStore.setState = rawZustandStore.setState;
useSmartCubeStore.subscribe = rawZustandStore.subscribe;

export default useSmartCubeStore;