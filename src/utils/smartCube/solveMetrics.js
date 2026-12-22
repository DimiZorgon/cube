// src/utils/smartCube/solveMetrics.js
import { safeTps } from './wcaStats.js';

const FACE_AXIS = Object.freeze({
  U: 'y',
  D: 'y',
  R: 'x',
  L: 'x',
  F: 'z',
  B: 'z'
});

const REGRIP_FACES = new Set(['F', 'B', 'D', 'L']);

export const PAUSE_THRESHOLD_MS = 450;

const pausesCache = new WeakMap();
const movesStrCache = new WeakMap();

const CFOP_PHASE_ORDER = Object.freeze(['cross', 'f2l', 'oll', 'pll']);

const PHASE_LABELS = Object.freeze({
  cross: 'Cross',
  f2l: 'F2L',
  oll: 'OLL',
  pll: 'PLL'
});

const PHASE_SHORT_LABELS = Object.freeze({
  cross: 'C',
  f2l: 'F',
  oll: 'O',
  pll: 'P'
});

export function getSolveElapsedMs(solve) {
  if (typeof solve === 'number' && Number.isFinite(solve)) {
    return Math.max(0, solve);
  }
  return Math.max(0, Number(solve?.elapsedMs ?? solve?.timeMs) || 0);
}

export function getSolveTimestamp(solve) {
  return Number(solve?.timestamp ?? solve?.date) || 0;
}

export function isSolveDnf(solve) {
  return solve === 'DNF' || solve?.penalty === 'dnf' || Boolean(solve?.isDnf);
}

export function getSolvePenalty(solve) {
  if (isSolveDnf(solve)) return 'dnf';
  if (solve?.penalty === '+2') return '+2';
  return 'none';
}

export function getSolveMovesArray(solve) {
  if (!solve || typeof solve !== 'object') return [];
  if (Array.isArray(solve.moveTimings) && solve.moveTimings.length > 0) {
    const out = [];
    for (const item of solve.moveTimings) {
      let mv = '';
      if (Array.isArray(item)) {
        mv = String(item[0] ?? '').trim();
      } else if (typeof item === 'string') {
        mv = item.trim();
      } else if (item && typeof item === 'object') {
        mv = String(item.move ?? '').trim();
      }
      if (mv) out.push(mv);
    }
    return out;
  }
  if (typeof solve.moves === 'string' && solve.moves.trim()) {
    return solve.moves.trim().split(/\s+/).filter(Boolean);
  }
  if (Array.isArray(solve.moves)) {
    return solve.moves
      .map(m => (typeof m === 'string' ? m.trim() : String(m?.move ?? '').trim()))
      .filter(Boolean);
  }
  return [];
}

export function getSolveMoves(solve) {
  if (!solve || typeof solve !== 'object') return '';
  if (movesStrCache.has(solve)) {
    return movesStrCache.get(solve);
  }
  const str = getSolveMovesArray(solve).join(' ');
  movesStrCache.set(solve, str);
  return str;
}

export function getSolveMoveCount(solve) {
  if (!solve || typeof solve !== 'object') return 0;
  if (Array.isArray(solve.moveTimings) && solve.moveTimings.length > 0) {
    return solve.moveTimings.length;
  }
  if (typeof solve.moveCount === 'number' && Number.isFinite(solve.moveCount) && solve.moveCount >= 0) {
    return solve.moveCount;
  }
  return getSolveMovesArray(solve).length;
}

export function getSolveTps(solve) {
  if (!solve || typeof solve !== 'object') return 0;
  if (typeof solve.tps === 'number' && Number.isFinite(solve.tps)) {
    return solve.tps;
  }
  return safeTps(getSolveMoveCount(solve), getSolveElapsedMs(solve));
}

export function getPhaseMoves(split) {
  return Math.max(0, Number(split?.moves ?? split?.moveCount) || 0);
}

export function getPhaseTps(split) {
  if (!split || typeof split !== 'object') return 0;
  if (typeof split.tps === 'number' && Number.isFinite(split.tps)) {
    return split.tps;
  }
  return safeTps(getPhaseMoves(split), Math.max(0, Number(split.durationMs) || 0));
}

export function getPhaseExecutionTps(split) {
  if (!split || typeof split !== 'object') return 0;
  if (typeof split.executionTps === 'number' && Number.isFinite(split.executionTps)) {
    return split.executionTps;
  }
  if (split.skipped) return 0;
  const durationMs = Math.max(0, Number(split.durationMs) || 0);
  const recognitionMs = Math.max(0, Number(split.recognitionMs) || 0);
  const executionMs = typeof split.executionMs === 'number' && Number.isFinite(split.executionMs)
    ? Math.max(0, split.executionMs)
    : Math.max(0, durationMs - recognitionMs);
  return safeTps(getPhaseMoves(split), executionMs);
}

export function analyzeSolvePauses(moveHistory = [], phaseSplits = {}, thresholdMs = PAUSE_THRESHOLD_MS) {
  if (!Array.isArray(moveHistory) || moveHistory.length <= 1) {
    return { count: 0, totalPauseMs: 0, maxPauseMs: 0, items: [] };
  }

  const firstEntry = moveHistory[0];
  const firstIsObj = firstEntry && typeof firstEntry === 'object' && !Array.isArray(firstEntry);
  const startTs = firstIsObj && typeof firstEntry.timestamp === 'number' && Number.isFinite(firstEntry.timestamp)
    ? firstEntry.timestamp
    : null;

  let runningRelMs = 0;
  if (Array.isArray(firstEntry)) {
    runningRelMs = Math.max(0, Number(firstEntry[1]) || 0);
  } else if (firstIsObj) {
    if (typeof firstEntry.relMs === 'number' && Number.isFinite(firstEntry.relMs)) {
      runningRelMs = Math.max(0, firstEntry.relMs);
    } else if (typeof firstEntry.stepTime === 'number' && Number.isFinite(firstEntry.stepTime)) {
      runningRelMs = Math.max(0, firstEntry.stepTime);
    }
  }

  const items = [];
  let totalPauseMs = 0;
  let maxPauseMs = 0;

  for (let i = 1; i < moveHistory.length; i++) {
    const entry = moveHistory[i];
    let move = '';
    let stepTime = 0;
    let relMs;

    if (Array.isArray(entry)) {
      move = String(entry[0] ?? '').trim();
      stepTime = Math.max(0, Number(entry[1]) || 0);
      relMs = runningRelMs + stepTime;
    } else if (entry && typeof entry === 'object') {
      move = String(entry.move ?? '').trim();
      stepTime = Math.max(0, Number(entry.stepTime) || 0);
      if (typeof entry.relMs === 'number' && Number.isFinite(entry.relMs)) {
        relMs = Math.max(0, entry.relMs);
      } else if (startTs !== null && typeof entry.timestamp === 'number' && Number.isFinite(entry.timestamp)) {
        relMs = Math.max(0, entry.timestamp - startTs);
      } else {
        relMs = runningRelMs + stepTime;
      }
    } else {
      relMs = runningRelMs;
    }

    runningRelMs = relMs;

    if (stepTime >= thresholdMs) {
      const phase = getPhaseAtElapsed(relMs, phaseSplits);
      totalPauseMs += stepTime;
      if (stepTime > maxPauseMs) maxPauseMs = stepTime;
      items.push({
        moveIndex: i + 1,
        move,
        durationMs: stepTime,
        atMs: relMs,
        phase
      });
    }
  }

  return {
    count: items.length,
    totalPauseMs,
    maxPauseMs,
    items
  };
}

export function getSolvePauses(solve, fallbackMoveHistory = null) {
  if (solve?.pauses && typeof solve.pauses === 'object' && Array.isArray(solve.pauses.items)) {
    return solve.pauses;
  }
  const hasTimings = Array.isArray(solve?.moveTimings) && solve.moveTimings.length > 0;
  if (solve && typeof solve === 'object' && !fallbackMoveHistory && pausesCache.has(solve)) {
    return pausesCache.get(solve);
  }
  const sourceTimings = hasTimings ? solve.moveTimings : (Array.isArray(fallbackMoveHistory) ? fallbackMoveHistory : []);
  const result = analyzeSolvePauses(sourceTimings, solve?.splits || {});
  if (solve && typeof solve === 'object' && hasTimings) {
    pausesCache.set(solve, result);
  }
  return result;
}

export function computeSolveFluency(solve, pausesOverride = null) {
  if (typeof solve?.fluency === 'number' && Number.isFinite(solve.fluency)) {
    return solve.fluency;
  }
  const totalMs = getSolveElapsedMs(solve);
  if (totalMs <= 0) return 100;
  const pauses = pausesOverride || getSolvePauses(solve);
  const pauseMs = Number(pauses?.totalPauseMs) || 0;
  const pauseCount = Number(pauses?.count) || 0;
  return Math.max(15, Math.min(100, Math.round(100 - (pauseMs / totalMs) * 70 - pauseCount * 2)));
}

function getPhaseAtElapsed(relMs, phaseSplits = {}) {
  const crossEnd = phaseSplits?.cross?.splitMs ?? Infinity;
  const f2lEnd = phaseSplits?.f2l?.splitMs ?? Infinity;
  const ollEnd = phaseSplits?.oll?.splitMs ?? Infinity;
  if (relMs <= crossEnd) return 'cross';
  if (relMs <= f2lEnd) return 'f2l';
  if (relMs <= ollEnd) return 'oll';
  return 'pll';
}

function getMoveRelMs(entry, fallbackStartTs) {
  if (typeof entry?.relMs === 'number' && Number.isFinite(entry.relMs)) {
    return Math.max(0, entry.relMs);
  }
  return Math.max(0, (entry?.timestamp ?? fallbackStartTs) - fallbackStartTs);
}

function normalizeQuat(q) {
  if (!Array.isArray(q) || q.length < 4) return null;
  const len = Math.hypot(q[0], q[1], q[2], q[3]);
  if (!Number.isFinite(len) || len < 1e-6) return null;
  return [q[0] / len, q[1] / len, q[2] / len, q[3] / len];
}

function quatAngleDeg(q1, q2) {
  const a = normalizeQuat(q1);
  const b = normalizeQuat(q2);
  if (!a || !b) return 0;
  const dot = Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]));
  return 2 * Math.acos(dot) * (180 / Math.PI);
}

export function resolveMoveTiming({
  moveData,
  explicitTimestamp = null,
  prevMoveEntry = null,
  solveStartWallMs = 0
} = {}) {
  const cubeTs =
    moveData && typeof moveData === 'object' && typeof moveData.timestamp === 'number' && Number.isFinite(moveData.timestamp)
      ? moveData.timestamp
      : null;

  if (cubeTs !== null && prevMoveEntry && typeof prevMoveEntry.cubeTimestamp === 'number') {
    const delta = (cubeTs - prevMoveEntry.cubeTimestamp) >>> 0;
    if (delta <= 60000) {
      const stepTime = delta;
      const relMs = (prevMoveEntry.relMs ?? 0) + delta;
      const baseWall = solveStartWallMs || prevMoveEntry.timestamp || Date.now();
      const timestamp = baseWall + relMs;
      return { timestamp, relMs, stepTime, cubeTimestamp: cubeTs };
    }
  }

  const now = explicitTimestamp ?? (!prevMoveEntry && solveStartWallMs ? solveStartWallMs : Date.now());
  const prevTs = prevMoveEntry ? prevMoveEntry.timestamp : now;
  const stepTime = Math.max(0, now - prevTs);
  const relMs = solveStartWallMs
    ? Math.max(0, now - solveStartWallMs)
    : (prevMoveEntry ? (prevMoveEntry.relMs ?? 0) + stepTime : 0);

  return {
    timestamp: now,
    relMs,
    stepTime,
    cubeTimestamp: cubeTs
  };
}

export function enrichPhaseSplits(phaseSplits = {}, moveHistory = []) {
  const splits = {};
  const history = Array.isArray(moveHistory) ? moveHistory : [];
  let cursor = 0;

  for (const phase of ['cross', 'f2l', 'oll', 'pll']) {
    const entry = phaseSplits?.[phase];
    if (!entry || typeof entry !== 'object') continue;

    const durationMs = Math.max(0, Number(entry.durationMs) || 0);
    const splitMs = Math.max(0, Number(entry.splitMs) || 0);
    const moves = Math.max(0, Number(entry.moves ?? entry.moveCount) || 0);
    const skipped = Boolean(entry.skipped);

    if (skipped || moves === 0) {
      splits[phase] = {
        durationMs,
        splitMs,
        moves,
        skipped,
        startMoveIndex: null,
        endMoveIndex: null,
        recognitionMs: 0,
        executionMs: durationMs
      };
      continue;
    }

    const startMoveIndex = cursor;
    const endMoveIndex = cursor + moves - 1;
    cursor += moves;

    const rawFirst = history[startMoveIndex];
    const firstStep = Array.isArray(rawFirst)
      ? (Number(rawFirst[1]) || 0)
      : (Number(rawFirst?.stepTime) || 0);
    const recognitionMs = phase === 'cross'
      ? 0
      : Math.min(durationMs, Math.max(0, firstStep));
    const executionMs = Math.max(0, durationMs - recognitionMs);

    splits[phase] = {
      durationMs,
      splitMs,
      moves,
      skipped: false,
      startMoveIndex,
      endMoveIndex,
      recognitionMs,
      executionMs
    };
  }

  return splits;
}

export function detectRegrips(moveHistory = [], gyroSamples = [], phaseSplits = {}) {
  const moves = Array.isArray(moveHistory) ? moveHistory : [];
  const startTs = moves[0]?.timestamp ?? 0;
  const items = [];

  if (Array.isArray(gyroSamples) && gyroSamples.length >= 2) {
    let winStart = 0;
    let lastRegripMs = -Infinity;

    for (let i = 1; i < gyroSamples.length; i++) {
      const curr = gyroSamples[i];
      if (!curr || typeof curr.relMs !== 'number' || !Array.isArray(curr.q)) continue;

      while (winStart < i && (curr.relMs - (gyroSamples[winStart]?.relMs ?? 0)) > 600) {
        winStart++;
      }

      let maxAngle = 0;
      for (let j = winStart; j < i; j++) {
        const prev = gyroSamples[j];
        if (!prev || typeof prev.relMs !== 'number' || !Array.isArray(prev.q)) continue;
        if (curr.relMs - prev.relMs < 0) continue;
        const angle = quatAngleDeg(prev.q, curr.q);
        if (angle > maxAngle) maxAngle = angle;
      }

      if (maxAngle >= 40 && (lastRegripMs === -Infinity || curr.relMs - lastRegripMs >= 350)) {
        let moveIndex = null;
        if (moves.length > 0) {
          let bestDiff = Infinity;
          for (let mIdx = 0; mIdx < moves.length; mIdx++) {
            const diff = Math.abs(getMoveRelMs(moves[mIdx], startTs) - curr.relMs);
            if (diff < bestDiff) {
              bestDiff = diff;
              moveIndex = mIdx + 1;
            }
          }
        }

        items.push({
          atMs: curr.relMs,
          moveIndex,
          phase: getPhaseAtElapsed(curr.relMs, phaseSplits),
          source: 'gyro',
          angleDeg: Math.round(maxAngle)
        });
        lastRegripMs = curr.relMs;
      }
    }

    return { count: items.length, items };
  }

  for (let i = 1; i < moves.length; i++) {
    const prevMove = moves[i - 1];
    const currMove = moves[i];
    const prevFace = prevMove?.move?.[0];
    const currFace = currMove?.move?.[0];
    const stepTime = Number(currMove?.stepTime) || 0;

    if (
      stepTime >= 260 &&
      prevFace &&
      currFace &&
      FACE_AXIS[prevFace] !== FACE_AXIS[currFace] &&
      (REGRIP_FACES.has(prevFace) || REGRIP_FACES.has(currFace))
    ) {
      const relMs = getMoveRelMs(currMove, startTs);
      items.push({
        atMs: relMs,
        moveIndex: i + 1,
        phase: getPhaseAtElapsed(relMs, phaseSplits),
        source: 'heuristic',
        angleDeg: null
      });
    }
  }

  return { count: items.length, items };
}

export function buildAnnotatedReconstruction(solve) {
  if (!solve || typeof solve !== 'object') {
    return { segments: [], text: '' };
  }

  const allMoves = getSolveMovesArray(solve);

  const rawSplits = solve.splits || {};
  const needsEnrich = CFOP_PHASE_ORDER.some(
    (phaseKey) => rawSplits[phaseKey] && rawSplits[phaseKey].startMoveIndex === undefined
  );
  const splits = needsEnrich
    ? enrichPhaseSplits(rawSplits, Array.isArray(solve.moveTimings) && solve.moveTimings.length > 0
      ? solve.moveTimings
      : allMoves.map(m => ({ move: m })))
    : rawSplits;

  const f2lBreakdown = solve.f2lBreakdown || splits.f2lBreakdown || rawSplits.f2lBreakdown || {};
  const pairKeys = ['f1', 'f2', 'f3', 'f4'];
  const hasF2LPairIndices = pairKeys.some((k) => {
    const p = f2lBreakdown[k];
    return p && typeof p.startMoveIndex === 'number' && typeof p.endMoveIndex === 'number' && p.endMoveIndex >= p.startMoveIndex;
  });

  const segments = [];

  const pushPhaseSegment = (phaseKey, label) => {
    const entry = splits[phaseKey];
    if (!entry || entry.skipped) return;
    if (typeof entry.startMoveIndex !== 'number' || typeof entry.endMoveIndex !== 'number') return;
    const segMoves = allMoves.slice(entry.startMoveIndex, entry.endMoveIndex + 1);
    if (segMoves.length === 0) return;
    const durationMs = Math.max(0, Number(entry.durationMs) || 0);
    segments.push({
      key: phaseKey,
      label,
      phase: phaseKey,
      moves: segMoves,
      moveCount: segMoves.length,
      durationMs,
      tps: getPhaseTps(entry)
    });
  };

  pushPhaseSegment('cross', PHASE_LABELS.cross);

  if (hasF2LPairIndices) {
    for (const k of pairKeys) {
      const pair = f2lBreakdown[k];
      if (!pair || typeof pair.startMoveIndex !== 'number' || typeof pair.endMoveIndex !== 'number') continue;
      if (pair.endMoveIndex < pair.startMoveIndex) continue;
      const segMoves = allMoves.slice(pair.startMoveIndex, pair.endMoveIndex + 1);
      if (segMoves.length === 0) continue;
      const durationMs = Math.max(0, Number(pair.durationMs) || 0);
      segments.push({
        key: k,
        label: pair.slot ? `${k.toUpperCase()} (${pair.slot})` : k.toUpperCase(),
        phase: 'f2l',
        slot: pair.slot || null,
        moves: segMoves,
        moveCount: segMoves.length,
        durationMs,
        tps: getPhaseTps(pair)
      });
    }
  } else {
    pushPhaseSegment('f2l', PHASE_LABELS.f2l);
  }

  pushPhaseSegment('oll', PHASE_LABELS.oll);
  pushPhaseSegment('pll', PHASE_LABELS.pll);

  const totalMs = getSolveElapsedMs(solve);
  const totalMoves = getSolveMoveCount(solve);
  const totalTps = getSolveTps(solve);

  const lines = [];
  if (solve.scramble) {
    lines.push(`// Scramble: ${solve.scramble}`);
  }
  lines.push(`// Time: ${(totalMs / 1000).toFixed(2)}s | ${totalMoves} moves | ${Number(totalTps || 0).toFixed(2)} TPS`);

  for (const seg of segments) {
    lines.push(`${seg.moves.join(' ')} // ${seg.label} (${(seg.durationMs / 1000).toFixed(2)}s, ${seg.moveCount}m)`);
  }

  return {
    segments,
    text: lines.join('\n')
  };
}

export function buildSolveAnalysis(solve, fallbackMoveHistory = []) {
  if (!solve) return null;
  const totalMs = Math.max(1, getSolveElapsedMs(solve) || 1);
  const splitsObj = solve.splits || {};
  const breakdown = CFOP_PHASE_ORDER.map(phase => {
    const s = splitsObj[phase] || {
      durationMs: 0,
      moves: 0,
      recognitionMs: 0,
      executionMs: 0,
      skipped: true
    };
    const durationMs = Number(s.durationMs) || 0;
    const moves = getPhaseMoves(s);
    const recognitionMs = Number(s.recognitionMs) || 0;
    const executionMs = typeof s.executionMs === 'number' ? s.executionMs : Math.max(0, durationMs - recognitionMs);
    const tps = getPhaseTps(s);
    const executionTps = getPhaseExecutionTps(s);
    const pct = Math.min(100, Math.max(0, Math.round((durationMs / totalMs) * 100)));
    return {
      phase,
      shortLabel: PHASE_SHORT_LABELS[phase],
      name: PHASE_LABELS[phase],
      durationMs,
      moves,
      tps,
      recognitionMs,
      executionMs,
      executionTps,
      skipped: Boolean(s.skipped),
      pct
    };
  });

  const pauses = getSolvePauses(solve, fallbackMoveHistory);
  const regrips = solve.regrips || { count: 0, items: [] };
  const fluency = computeSolveFluency(solve, pauses);
  const moveCount = getSolveMoveCount(solve);
  const tps = getSolveTps(solve);
  const moves = getSolveMoves(solve);

  return {
    solve,
    totalMs,
    moveCount,
    tps,
    moves,
    breakdown,
    pauses,
    regrips,
    fluency
  };
}
