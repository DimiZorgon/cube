// src/utils/smartCube/solveAnalysis.js
// Moteur d'analyse post-solve Smart-Cube (inefficacités, rotations x/y/z, lookahead).

import { detectSolveCases } from './cfopCaseIdentifier.js';

const SMART_DOUBLE_MERGE_MS = 350;
const ROTATION_ANGLE_THRESHOLD_DEG = 65;
const ROTATION_COOLDOWN_MS = 350;
const HEURISTIC_ROTATION_GAP_MS = 300;

const FACE_PLANE = Object.freeze({
  U: 'UD',
  D: 'UD',
  R: 'RL',
  L: 'RL',
  F: 'FB',
  B: 'FB'
});

function parseMoveEntry(entry, index, prevRelMs) {
  let move = '';
  let stepTime = 0;
  let relMs = prevRelMs;
  let hasTiming = false;

  if (typeof entry === 'string') {
    move = entry.trim();
  } else if (Array.isArray(entry)) {
    move = String(entry[0] ?? '').trim();
    hasTiming = entry.length > 1 && Number.isFinite(Number(entry[1]));
    stepTime = Math.max(0, Number(entry[1]) || 0);
    relMs = index === 0 ? stepTime : prevRelMs + stepTime;
  } else if (entry && typeof entry === 'object') {
    move = String(entry.move ?? '').trim();
    hasTiming = (typeof entry.stepTime === 'number' && Number.isFinite(entry.stepTime))
      || (typeof entry.relMs === 'number' && Number.isFinite(entry.relMs));
    stepTime = Math.max(0, Number(entry.stepTime) || 0);
    relMs = typeof entry.relMs === 'number' && Number.isFinite(entry.relMs)
      ? Math.max(0, entry.relMs)
      : (index === 0 ? stepTime : prevRelMs + stepTime);
  }

  return { move, stepTime, relMs, index, hasTiming };
}

function parseOuterTurn(token) {
  if (!token) return null;
  const match = token.match(/^([URFDLB])(['2]?)$/);
  if (!match) return null;
  const face = match[1];
  const mod = match[2];
  const turns = mod === '2' ? 2 : mod === "'" ? 3 : 1;
  return { face, turns, token };
}

/**
 * Détecte les mouvements qui s'annulent (ex. `U U'`, `R R2 R`) ou sont redondants (ex. `R R2`).
 * Fusionne d'abord les doubles tours GAN (`R` + `R` avec `stepTime < 350ms`) afin d'éviter les faux positifs.
 */
export function detectMoveInefficiencies(moveTimings = []) {
  if (!Array.isArray(moveTimings) || moveTimings.length === 0) {
    return { redundantMoves: [], cancelledCount: 0, redundantCount: 0 };
  }

  // 1. Parse + fusion des demi-tours rapides émis en deux quarts de tour par le Smart-Cube
  const parsed = [];
  let prevRel = 0;
  for (let i = 0; i < moveTimings.length; i++) {
    const item = parseMoveEntry(moveTimings[i], i, prevRel);
    prevRel = item.relMs;
    if (item.move) parsed.push(item);
  }

  const logical = [];
  for (let i = 0; i < parsed.length; i++) {
    const curr = parseOuterTurn(parsed[i].move);
    if (!curr) {
      logical.push({ nonOuter: true, raw: parsed[i].move, index: parsed[i].index });
      continue;
    }

    const nextEntry = parsed[i + 1];
    const next = nextEntry ? parseOuterTurn(nextEntry.move) : null;

    if (
      next &&
      curr.face === next.face &&
      (curr.turns === 1 || curr.turns === 3) &&
      next.turns === curr.turns &&
      nextEntry.hasTiming &&
      nextEntry.stepTime >= 0 &&
      nextEntry.stepTime < SMART_DOUBLE_MERGE_MS
    ) {
      logical.push({
        face: curr.face,
        turns: 2,
        tokens: [`${curr.face}2`],
        startIndex: parsed[i].index,
        mergedDouble: true
      });
      i += 1;
      continue;
    }

    logical.push({
      face: curr.face,
      turns: curr.turns,
      tokens: [curr.token],
      startIndex: parsed[i].index,
      mergedDouble: false
    });
  }

  // 2. Regroupement des séquences consécutives sur la même face
  const redundantMoves = [];
  let cancelledCount = 0;
  let redundantCount = 0;

  let i = 0;
  while (i < logical.length) {
    const item = logical[i];
    if (item.nonOuter) {
      i += 1;
      continue;
    }

    let j = i + 1;
    let totalTurns = item.turns;
    const moves = [...item.tokens];

    while (j < logical.length && !logical[j].nonOuter && logical[j].face === item.face) {
      totalTurns = (totalTurns + logical[j].turns) % 4;
      moves.push(...logical[j].tokens);
      j += 1;
    }

    const runLen = j - i;
    if (runLen >= 2) {
      if (totalTurns === 0) {
        redundantMoves.push({ index: item.startIndex, moves, type: 'cancel' });
        cancelledCount += moves.length;
      } else {
        redundantMoves.push({ index: item.startIndex, moves, type: 'redundant' });
        redundantCount += moves.length - 1;
      }
    }

    i = j;
  }

  return { redundantMoves, cancelledCount, redundantCount };
}

function getPhaseAtMs(relMs, phaseSplits = {}) {
  const crossEnd = phaseSplits?.cross?.splitMs ?? Infinity;
  const f2lEnd = phaseSplits?.f2l?.splitMs ?? Infinity;
  const ollEnd = phaseSplits?.oll?.splitMs ?? Infinity;
  if (relMs <= crossEnd) return 'cross';
  if (relMs <= f2lEnd) return 'f2l';
  if (relMs <= ollEnd) return 'oll';
  return 'pll';
}

function normalizeQuat(raw) {
  if (!Array.isArray(raw) || raw.length < 4) return null;
  const [x, y, z, w] = raw;
  if (![x, y, z, w].every(v => typeof v === 'number' && Number.isFinite(v))) return null;
  const len = Math.hypot(x, y, z, w);
  if (len < 1e-6) return null;
  return [x / len, y / len, z / len, w / len];
}

function mapGanQuatToThree(raw) {
  const n = normalizeQuat(raw);
  if (!n) return null;
  return [n[0], n[2], -n[1], n[3]];
}

function quatInverse(q) {
  return [-q[0], -q[1], -q[2], q[3]];
}

function quatMultiply(a, b) {
  return [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]
  ];
}

function quatRelativeAxisAngle(qRef, qCurr) {
  const qRel = quatMultiply(quatInverse(qRef), qCurr);
  const wClamped = Math.min(1, Math.max(-1, Math.abs(qRel[3])));
  const angleDeg = 2 * Math.acos(wClamped) * (180 / Math.PI);
  const ax = Math.abs(qRel[0]);
  const ay = Math.abs(qRel[1]);
  const az = Math.abs(qRel[2]);
  let axis = 'y';
  if (ax >= ay && ax >= az) axis = 'x';
  else if (az >= ax && az >= ay) axis = 'z';
  return { axis, angleDeg };
}

/**
 * Détecte les rotations de cube (x, y, z) à partir des quaternions gyroscopiques GAN
 * avec fallback heuristique (tokens explicites ou changements de plan après pause).
 */
export function detectCubeRotations(moveHistory = [], gyroSamples = [], phaseSplits = {}) {
  const items = [];

  if (Array.isArray(gyroSamples) && gyroSamples.length >= 2) {
    let qRef = mapGanQuatToThree(gyroSamples[0]?.q);
    let lastRotMs = -Infinity;

    for (let i = 1; i < gyroSamples.length; i++) {
      const sample = gyroSamples[i];
      const qCurr = mapGanQuatToThree(sample?.q);
      if (!qCurr) continue;
      if (!qRef) {
        qRef = qCurr;
        continue;
      }

      const relMs = Math.max(0, Number(sample?.relMs) || 0);
      if (relMs - lastRotMs < ROTATION_COOLDOWN_MS) continue;

      const { axis, angleDeg } = quatRelativeAxisAngle(qRef, qCurr);
      if (angleDeg >= ROTATION_ANGLE_THRESHOLD_DEG) {
        items.push({
          atMs: Math.round(relMs),
          axis,
          angleDeg: Math.round(angleDeg),
          phase: getPhaseAtMs(relMs, phaseSplits),
          source: 'gyro'
        });
        qRef = qCurr;
        lastRotMs = relMs;
      }
    }

    const f2lCount = items.filter(r => r.phase === 'f2l').length;
    return { count: items.length, f2lCount, items };
  }

  // Fallback : tokens explicites x/y/z ou changement de plan après pause
  const moves = Array.isArray(moveHistory) ? moveHistory : [];
  let prevRel = 0;
  let prevPlane = null;

  for (let i = 0; i < moves.length; i++) {
    const entry = parseMoveEntry(moves[i], i, prevRel);
    prevRel = entry.relMs;
    if (!entry.move) continue;

    const first = entry.move[0];
    if (first === 'x' || first === 'y' || first === 'z') {
      const angleDeg = entry.move.includes('2') ? 180 : 90;
      items.push({
        atMs: Math.round(entry.relMs),
        axis: first,
        angleDeg,
        phase: getPhaseAtMs(entry.relMs, phaseSplits),
        source: 'heuristic'
      });
      continue;
    }

    const plane = FACE_PLANE[first];
    if (!plane) continue;

    if (
      prevPlane &&
      plane !== prevPlane &&
      entry.stepTime >= HEURISTIC_ROTATION_GAP_MS
    ) {
      const isYShift = (prevPlane === 'RL' && plane === 'FB') || (prevPlane === 'FB' && plane === 'RL');
      const isXShift = (prevPlane === 'UD' && plane === 'FB') || (prevPlane === 'FB' && plane === 'UD');
      if (isYShift || isXShift) {
        items.push({
          atMs: Math.round(entry.relMs),
          axis: isYShift ? 'y' : 'x',
          angleDeg: 90,
          phase: getPhaseAtMs(entry.relMs, phaseSplits),
          source: 'heuristic'
        });
      }
    }
    prevPlane = plane;
  }

  const f2lCount = items.filter(r => r.phase === 'f2l').length;
  return { count: items.length, f2lCount, items };
}

/**
 * Résume le ratio reconnaissance / exécution (lookahead) sur l'ensemble du solve.
 */
export function computeLookaheadSummary(solve) {
  const splits = solve?.splits || {};
  let totalRecognitionMs = 0;
  let totalExecutionMs = 0;

  for (const phase of ['cross', 'f2l', 'oll', 'pll']) {
    const s = splits[phase];
    if (!s || s.skipped) continue;
    const durationMs = Math.max(0, Number(s.durationMs) || 0);
    const recMs = Math.max(0, Number(s.recognitionMs) || 0);
    const execMs = typeof s.executionMs === 'number' && Number.isFinite(s.executionMs)
      ? Math.max(0, s.executionMs)
      : Math.max(0, durationMs - recMs);
    totalRecognitionMs += recMs;
    totalExecutionMs += execMs;
  }

  const total = totalRecognitionMs + totalExecutionMs;
  const recognitionRatio = total > 0 ? Number((totalRecognitionMs / total).toFixed(3)) : 0;

  return {
    totalRecognitionMs: Math.round(totalRecognitionMs),
    totalExecutionMs: Math.round(totalExecutionMs),
    recognitionRatio
  };
}

/**
 * Exécute l'analyse post-solve complète (inefficacités, rotations, cas OLL/PLL).
 */
export function analyzeSmartCubeSolve({
  scramble = '',
  moveHistory = [],
  phaseSplits = {},
  crossFace = 'auto',
  gyroSamples = []
} = {}) {
  const inefficiencies = detectMoveInefficiencies(moveHistory);
  const rotations = detectCubeRotations(moveHistory, gyroSamples, phaseSplits);
  const detectedCases = detectSolveCases(scramble, moveHistory, phaseSplits, crossFace);

  const analysis = {
    inefficiencies,
    rotations
  };
  if (detectedCases.ollId || detectedCases.pllId) {
    analysis.detectedCases = detectedCases;
  }
  return analysis;
}
