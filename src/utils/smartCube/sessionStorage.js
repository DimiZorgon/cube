// src/utils/smartCube/sessionStorage.js
import { createStore, get as idbGet, set as idbSet } from 'idb-keyval';
import { compactGyroSamples } from './replayGyro.js';
import { getSolveMoves, getSolveMoveCount, getSolvePauses, getSolveTimestamp } from './solveMetrics.js';

export const SESSIONS_STORAGE_KEY = 'rubiks_smartcube_sessions_v1';
export const IDB_DB_NAME = 'cube_smartcube_db';
export const IDB_STORE_NAME = 'smartcube_store';
export const IDB_SOLVES_V2_KEY = 'smartcube_solves_v2';
export const IDB_SOLVES_KEY = 'smartcube_solves_v3';
export const IDB_COUNTER_KEY = 'smartcube_next_solve_number';
export const IDB_MIGRATED_KEY = 'smartcube_migrated_v1';
export const IDB_MIGRATED_V3_KEY = 'smartcube_migrated_v3';
export const IDB_ALGO_STATS_KEY = 'cfop_algo_stats_v1';
export const IDB_DAILY_HISTORY_KEY = 'daily_history_v1';
export const IDB_LEARNED_ALGOS_KEY = 'learned_algos_v1';

const MIN_REASONABLE_EPOCH = 1577836800000; // 2020-01-01
const COMPACT_KEEP_TIMINGS_COUNT = 200;

let defaultIdbStore = null;

export function getDefaultIdbStore() {
  if (typeof indexedDB === 'undefined') return null;
  if (!defaultIdbStore) {
    defaultIdbStore = createStore(IDB_DB_NAME, IDB_STORE_NAME);
  }
  return defaultIdbStore;
}

function isQuotaError(err) {
  if (!err) return false;
  return (
    err.name === 'QuotaExceededError' ||
    err.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    err.code === 22 ||
    err.code === 1014 ||
    /quota/i.test(err.message || '')
  );
}

/** Normalizes moveTimings entries (tuples, v1/v2/v3 objects, or move strings) into clean v3 `{ move, relMs, stepTime }` objects. */
export function normalizeMoveTimings(rawTimings) {
  if (!Array.isArray(rawTimings) || rawTimings.length === 0) return [];
  const out = [];
  let prevRelMs = 0;
  let firstTs = null;
  let prevRawTs = null;

  for (const item of rawTimings) {
    if (Array.isArray(item)) {
      const move = String(item[0] ?? '').trim();
      if (!move) continue;
      const step = Math.max(0, Math.round(Number(item[1]) || 0));
      const relMs = out.length === 0 ? step : prevRelMs + step;
      prevRelMs = relMs;
      out.push({ move, relMs, stepTime: step });
      continue;
    }

    if (typeof item === 'string') {
      const move = item.trim();
      if (!move) continue;
      out.push({ move, relMs: prevRelMs, stepTime: 0 });
      continue;
    }

    if (!item || typeof item !== 'object') continue;
    const move = String(item.move ?? '').trim();
    if (!move) continue;

    const rawTs = typeof item.timestamp === 'number' && Number.isFinite(item.timestamp) ? item.timestamp : null;
    if (firstTs === null && rawTs !== null) {
      firstTs = rawTs;
    }

    let stepTime = 0;
    if (typeof item.stepTime === 'number' && Number.isFinite(item.stepTime) && item.stepTime >= 0) {
      stepTime = item.stepTime;
    } else if (typeof item.relMs === 'number' && Number.isFinite(item.relMs) && item.relMs >= 0) {
      stepTime = out.length === 0 ? item.relMs : Math.max(0, item.relMs - prevRelMs);
    } else if (prevRawTs !== null && rawTs !== null) {
      stepTime = Math.max(0, rawTs - prevRawTs);
    }

    let relMs;
    if (typeof item.relMs === 'number' && Number.isFinite(item.relMs) && item.relMs >= 0) {
      relMs = item.relMs;
    } else if (typeof item.elapsedMs === 'number' && Number.isFinite(item.elapsedMs) && item.elapsedMs >= 0) {
      relMs = item.elapsedMs;
    } else if (firstTs !== null && rawTs !== null) {
      relMs = Math.max(0, rawTs - firstTs);
    } else {
      relMs = out.length === 0 ? stepTime : prevRelMs + stepTime;
    }

    const roundedRelMs = Math.max(0, Math.round(relMs));
    const roundedStepTime = Math.max(0, Math.round(stepTime));
    prevRelMs = roundedRelMs;
    if (rawTs !== null) prevRawTs = rawTs;

    out.push({ move, relMs: roundedRelMs, stepTime: roundedStepTime });
  }

  return out;
}

/** Cleans CFOP splits into canonical v3 format (without f2lBreakdown, breakdown, moveCount, tps, executionTps, phase, name). */
export function cleanSplitsToV3(rawSplits) {
  const out = {};
  if (!rawSplits || typeof rawSplits !== 'object') return out;

  for (const phase of ['cross', 'f2l', 'oll', 'pll']) {
    const entry = rawSplits[phase];
    if (!entry || typeof entry !== 'object') continue;
    const durationMs = Math.max(0, Number(entry.durationMs) || 0);
    const splitMs = Math.max(0, Number(entry.splitMs) || 0);
    const moves = Math.max(0, Number(entry.moves ?? entry.moveCount) || 0);
    const skipped = Boolean(entry.skipped);
    const startMoveIndex = typeof entry.startMoveIndex === 'number' && Number.isInteger(entry.startMoveIndex)
      ? entry.startMoveIndex
      : null;
    const endMoveIndex = typeof entry.endMoveIndex === 'number' && Number.isInteger(entry.endMoveIndex)
      ? entry.endMoveIndex
      : null;
    const recognitionMs = Math.max(0, Number(entry.recognitionMs) || 0);
    const executionMs = typeof entry.executionMs === 'number' && Number.isFinite(entry.executionMs)
      ? Math.max(0, entry.executionMs)
      : Math.max(0, durationMs - recognitionMs);

    out[phase] = {
      durationMs,
      splitMs,
      moves,
      skipped,
      startMoveIndex,
      endMoveIndex,
      recognitionMs,
      executionMs
    };
  }

  return out;
}

/** Cleans F2L pair breakdown into canonical v3 format. */
export function cleanF2lBreakdownToV3(rawBreakdown, rawSplits = null) {
  const source = (rawBreakdown && typeof rawBreakdown === 'object' && Object.keys(rawBreakdown).length > 0)
    ? rawBreakdown
    : (rawSplits?.f2lBreakdown && typeof rawSplits.f2lBreakdown === 'object' && Object.keys(rawSplits.f2lBreakdown).length > 0)
    ? rawSplits.f2lBreakdown
    : (rawSplits?.f2l?.breakdown && typeof rawSplits.f2l.breakdown === 'object')
    ? rawSplits.f2l.breakdown
    : null;

  const out = {};
  if (!source) return out;

  for (const key of ['f1', 'f2', 'f3', 'f4']) {
    const pair = source[key];
    if (!pair || typeof pair !== 'object' || !pair.slot) continue;
    const durationMs = Math.max(0, Number(pair.durationMs) || 0);
    const splitMs = Math.max(0, Number(pair.splitMs) || 0);
    const moves = Math.max(0, Number(pair.moves ?? pair.moveCount) || 0);
    const startMoveIndex = typeof pair.startMoveIndex === 'number' && Number.isInteger(pair.startMoveIndex)
      ? pair.startMoveIndex
      : null;
    const endMoveIndex = typeof pair.endMoveIndex === 'number' && Number.isInteger(pair.endMoveIndex)
      ? pair.endMoveIndex
      : null;
    const recognitionMs = Math.max(0, Number(pair.recognitionMs) || 0);
    const executionMs = typeof pair.executionMs === 'number' && Number.isFinite(pair.executionMs)
      ? Math.max(0, pair.executionMs)
      : Math.max(0, durationMs - recognitionMs);

    out[key] = {
      slot: String(pair.slot),
      durationMs,
      splitMs,
      moves,
      startMoveIndex,
      endMoveIndex,
      recognitionMs,
      executionMs
    };
  }

  return out;
}

function resolveValidTimestamp(solve) {
  let ts = Number(solve?.timestamp) || Number(solve?.date) || 0;
  if (ts < MIN_REASONABLE_EPOCH) {
    const match = typeof solve?.id === 'string' && solve.id.match(/^solve-(\d+)/);
    const idTs = match ? Number(match[1]) : 0;
    ts = idTs >= MIN_REASONABLE_EPOCH ? idTs : Date.now();
  }
  return ts;
}

/** Normalizes timestamps on a single solve entry without duplicating `date`. */
export function sanitizeSolveEntry(solve) {
  if (!solve || typeof solve !== 'object') return solve;
  const rawTs = Number(solve.timestamp) || Number(solve.date) || 0;
  const ts = resolveValidTimestamp(solve);
  if (solve.timestamp !== ts || 'date' in solve || rawTs < MIN_REASONABLE_EPOCH) {
    const { date: _droppedDate, ...rest } = solve;
    return { ...rest, timestamp: ts };
  }
  return solve;
}

const VALID_OPTIMAL_CROSS_FACES = new Set(['U', 'D', 'F', 'B', 'R', 'L']);

function normalizeOptimalCrossMoves(rawMoves) {
  if (Array.isArray(rawMoves)) {
    return rawMoves.map(m => String(m).trim()).filter(Boolean);
  }
  if (typeof rawMoves === 'string') {
    return rawMoves.trim().split(/\s+/).filter(Boolean);
  }
  return [];
}

/** Normalizes optional Phase 2 solve analysis metadata. Returns null when empty/absent. */
export function normalizeSolveAnalysis(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const out = {};

  if (raw.inefficiencies && typeof raw.inefficiencies === 'object') {
    const src = raw.inefficiencies;
    const redundantMoves = Array.isArray(src.redundantMoves)
      ? src.redundantMoves
          .filter(item => item && typeof item === 'object' && Number.isInteger(item.index) && Array.isArray(item.moves))
          .map(item => ({
            index: item.index,
            moves: item.moves.map(m => String(m).trim()).filter(Boolean),
            type: item.type === 'cancel' ? 'cancel' : 'redundant'
          }))
      : [];
    const cancelledCount = Math.max(0, Math.round(Number(src.cancelledCount) || 0));
    const redundantCount = Math.max(0, Math.round(Number(src.redundantCount) || 0));
    out.inefficiencies = { redundantMoves, cancelledCount, redundantCount };
  }

  if (raw.rotations && typeof raw.rotations === 'object') {
    const src = raw.rotations;
    const items = Array.isArray(src.items)
      ? src.items
          .filter(item => item && typeof item === 'object' && ['x', 'y', 'z'].includes(item.axis))
          .map(item => ({
            atMs: Math.max(0, Math.round(Number(item.atMs) || 0)),
            axis: item.axis,
            angleDeg: Math.round(Number(item.angleDeg) || 0),
            phase: typeof item.phase === 'string' && item.phase.trim() ? item.phase.trim() : 'f2l',
            source: item.source === 'gyro' ? 'gyro' : 'heuristic'
          }))
      : [];
    out.rotations = {
      count: Math.max(0, Math.round(Number(src.count ?? items.length) || 0)),
      f2lCount: Math.max(0, Math.round(Number(src.f2lCount) || 0)),
      items
    };
  }

  if (raw.optimalCross && typeof raw.optimalCross === 'object') {
    const src = raw.optimalCross;
    const moves = normalizeOptimalCrossMoves(src.moves);
    const mode = src.mode === 'xcross' ? 'xcross' : (src.mode === 'cross' ? 'cross' : undefined);
    const found = typeof src.found === 'boolean' ? src.found : undefined;
    const face = VALID_OPTIMAL_CROSS_FACES.has(src.face)
      ? src.face
      : (mode === 'xcross' && found === false && src.face === null ? null : 'U');
    const moveCount = src.moveCount === null && mode === 'xcross' && found === false
      ? null
      : Math.max(0, Math.round(Number(src.moveCount ?? moves.length) || 0));

    const optimalCross = {
      moves,
      moveCount,
      face
    };

    if (mode !== undefined) optimalCross.mode = mode;
    if (found !== undefined) optimalCross.found = found;
    if ('slot' in src) {
      optimalCross.slot = typeof src.slot === 'string' && src.slot.trim() ? src.slot.trim() : null;
    }
    if (typeof src.maxDepth === 'number' && Number.isFinite(src.maxDepth) && src.maxDepth >= 0) {
      optimalCross.maxDepth = Math.round(src.maxDepth);
    }
    if (src.byFace && typeof src.byFace === 'object' && !Array.isArray(src.byFace)) {
      const byFace = {};
      for (const [fKey, fVal] of Object.entries(src.byFace)) {
        if (!VALID_OPTIMAL_CROSS_FACES.has(fKey) || !fVal || typeof fVal !== 'object') continue;
        const fMoves = normalizeOptimalCrossMoves(fVal.moves);
        const fEntry = {
          face: fKey,
          moves: fMoves,
          moveCount: fVal.moveCount === null && fVal.found === false
            ? null
            : Math.max(0, Math.round(Number(fVal.moveCount ?? fMoves.length) || 0))
        };
        if (typeof fVal.found === 'boolean') fEntry.found = fVal.found;
        if ('slot' in fVal) {
          fEntry.slot = typeof fVal.slot === 'string' && fVal.slot.trim() ? fVal.slot.trim() : null;
        }
        byFace[fKey] = fEntry;
      }
      if (Object.keys(byFace).length > 0) optimalCross.byFace = byFace;
    }
    if (src.bySlot && typeof src.bySlot === 'object' && !Array.isArray(src.bySlot)) {
      const bySlot = {};
      for (const [sKey, sVal] of Object.entries(src.bySlot)) {
        const cleanSlot = String(sKey).trim();
        if (!cleanSlot || !sVal || typeof sVal !== 'object') continue;
        const sMoves = normalizeOptimalCrossMoves(sVal.moves);
        const sEntry = {
          slot: typeof sVal.slot === 'string' && sVal.slot.trim() ? sVal.slot.trim() : cleanSlot,
          moves: sMoves,
          moveCount: sVal.moveCount === null && sVal.found === false
            ? null
            : Math.max(0, Math.round(Number(sVal.moveCount ?? sMoves.length) || 0))
        };
        if (typeof sVal.found === 'boolean') sEntry.found = sVal.found;
        bySlot[cleanSlot] = sEntry;
      }
      if (Object.keys(bySlot).length > 0) optimalCross.bySlot = bySlot;
    }

    out.optimalCross = optimalCross;
  }

  if (raw.detectedCases && typeof raw.detectedCases === 'object') {
    const src = raw.detectedCases;
    const ollId = typeof src.ollId === 'string' && src.ollId.trim() ? src.ollId.trim() : null;
    const pllId = typeof src.pllId === 'string' && src.pllId.trim() ? src.pllId.trim() : null;
    if (ollId !== null || pllId !== null) {
      out.detectedCases = { ollId, pllId };
    }
  }

  return Object.keys(out).length > 0 ? out : null;
}

/** Normalizes any v1/v2/v3 solve (including tuple moveTimings) into the canonical v3 internal schema. */
export function normalizeSolveToV3(raw) {
  if (!raw || typeof raw !== 'object') return raw;
  const timestamp = resolveValidTimestamp(raw);
  const id = typeof raw.id === 'string' && raw.id.trim()
    ? raw.id.trim()
    : `solve-${timestamp}-${Math.random().toString(36).slice(2, 7)}`;
  const elapsedMs = Math.max(0, Number(raw.elapsedMs ?? raw.timeMs) || 0);
  const penalty = raw.penalty === 'dnf' || raw.isDnf
    ? 'dnf'
    : (raw.penalty === '+2' ? '+2' : 'none');
  const scramble = typeof raw.scramble === 'string' ? raw.scramble.trim() : '';
  const crossFace = typeof raw.crossFace === 'string' && raw.crossFace.trim() ? raw.crossFace.trim() : 'auto';
  const droppedPackets = Math.max(0, Number(raw.droppedPackets) || 0);

  const regrips = raw.regrips && typeof raw.regrips === 'object' && Array.isArray(raw.regrips.items)
    ? {
        count: typeof raw.regrips.count === 'number' && Number.isFinite(raw.regrips.count)
          ? raw.regrips.count
          : raw.regrips.items.length,
        items: raw.regrips.items.map(item => ({ ...item }))
      }
    : { count: 0, items: [] };

  const splits = cleanSplitsToV3(raw.splits);
  const f2lBreakdown = cleanF2lBreakdownToV3(raw.f2lBreakdown, raw.splits);
  const moveTimings = normalizeMoveTimings(raw.moveTimings);

  const record = {
    id,
    ...(typeof raw.solveNumber === 'number' && Number.isInteger(raw.solveNumber) && raw.solveNumber > 0
      ? { solveNumber: raw.solveNumber }
      : {}),
    timestamp,
    elapsedMs,
    penalty,
    scramble,
    crossFace,
    droppedPackets
  };

  if (moveTimings.length > 0) {
    record.moveTimings = moveTimings;
  } else {
    const movesStr = Array.isArray(raw.moves)
      ? raw.moves.map(m => (typeof m === 'string' ? m.trim() : String(m?.move ?? '').trim())).filter(Boolean).join(' ')
      : (typeof raw.moves === 'string' ? raw.moves.trim() : '');
    if (movesStr) {
      record.moves = movesStr;
    } else if (typeof raw.moveCount === 'number' && Number.isFinite(raw.moveCount) && raw.moveCount > 0) {
      record.moveCount = raw.moveCount;
    }
    if (raw.pauses && typeof raw.pauses === 'object' && Array.isArray(raw.pauses.items)) {
      record.pauses = raw.pauses;
    }
  }

  record.regrips = regrips;
  record.splits = splits;
  record.f2lBreakdown = f2lBreakdown;

  const analysis = normalizeSolveAnalysis(raw.analysis);
  if (analysis) {
    record.analysis = analysis;
  }

  if (Array.isArray(raw.gyroSamples) && raw.gyroSamples.length >= 2) {
    const compactGyro = compactGyroSamples(raw.gyroSamples);
    if (compactGyro.length >= 2) {
      record.gyroSamples = compactGyro;
    }
  }

  if (
    Array.isArray(raw.gyroZeroQuaternion) &&
    raw.gyroZeroQuaternion.length >= 4 &&
    raw.gyroZeroQuaternion.slice(0, 4).every(v => typeof v === 'number' && Number.isFinite(v))
  ) {
    record.gyroZeroQuaternion = raw.gyroZeroQuaternion.slice(0, 4);
  }

  if (raw.isShared === true) {
    record.isShared = true;
  }

  return record;
}

/**
 * Ensures every solve has a positive integer solveNumber and computes the next
 * monotonic counter value without altering already-assigned solveNumbers.
 */
export function assignMissingSolveNumbers(solves, startCounter = 1) {
  const list = Array.isArray(solves) ? solves : [];
  let maxAssigned = 0;
  for (const s of list) {
    if (typeof s?.solveNumber === 'number' && Number.isInteger(s.solveNumber) && s.solveNumber > 0) {
      if (s.solveNumber > maxAssigned) maxAssigned = s.solveNumber;
    }
  }

  let cursor = Math.max(1, Number.isInteger(startCounter) ? startCounter : 1);
  let modified = false;

  const updated = list.map((s) => {
    if (!s || typeof s !== 'object') return s;
    if (typeof s.solveNumber === 'number' && Number.isInteger(s.solveNumber) && s.solveNumber > 0) {
      return s;
    }
    while (cursor <= maxAssigned) {
      cursor++;
    }
    const assigned = cursor;
    cursor++;
    if (assigned > maxAssigned) maxAssigned = assigned;
    modified = true;
    return { ...s, solveNumber: assigned };
  });

  const nextSolveNumber = Math.max(
    Number.isInteger(startCounter) && startCounter > 0 ? startCounter : 1,
    maxAssigned + 1,
    cursor
  );

  return { solves: updated, nextSolveNumber, modified };
}

/**
 * Smart deduplicating merge for JSON import:
 * - Deduplicates strictly by `id` (existing solves win).
 * - Sorts all merged solves chronologically by `timestamp`/`date` ascending
 *   and renumbers `solveNumber` from 1..N so each solve number matches its date/time order.
 */
export function mergeImportedSolves(existingSolves, importedSolves, nextSolveNumber = 1) {
  const existing = Array.isArray(existingSolves) ? existingSolves : [];
  const incoming = Array.isArray(importedSolves) ? importedSolves : [];

  const existingIds = new Set(
    existing.map((s) => (s && typeof s.id === 'string' ? s.id : null)).filter(Boolean)
  );

  const added = [];
  let skippedCount = 0;

  for (const raw of incoming) {
    if (!raw || typeof raw !== 'object') {
      skippedCount++;
      continue;
    }
    const normalized = normalizeSolveToV3(raw);
    const id = typeof normalized.id === 'string' && normalized.id.trim()
      ? normalized.id.trim()
      : `solve-${normalized.timestamp}-${Math.random().toString(36).slice(2, 7)}`;

    if (existingIds.has(id)) {
      skippedCount++;
      continue;
    }

    existingIds.add(id);
    added.push({
      ...normalized,
      id
    });
  }

  const combined = [
    ...existing.map((s, idx) => ({ solve: normalizeSolveToV3(s), originOrder: idx })),
    ...added.map((s, idx) => ({ solve: s, originOrder: existing.length + idx }))
  ];

  combined.sort((a, b) => {
    const ta = getSolveTimestamp(a.solve);
    const tb = getSolveTimestamp(b.solve);
    if (ta !== tb) return ta - tb;
    const na = Number(a.solve?.solveNumber) || 0;
    const nb = Number(b.solve?.solveNumber) || 0;
    if (na !== nb) return na - nb;
    return a.originOrder - b.originOrder;
  });

  const renumbered = combined.map(({ solve }, idx) => ({
    ...solve,
    solveNumber: idx + 1
  }));

  const resolvedNext = Math.max(
    renumbered.length + 1,
    Number.isInteger(nextSolveNumber) && added.length === 0 ? nextSolveNumber : 1
  );

  return {
    solves: renumbered,
    addedCount: added.length,
    skippedCount,
    nextSolveNumber: resolvedNext
  };
}

/**
 * Legacy synchronous loader from localStorage.
 * Kept for backwards compatibility and Node verification tests.
 */
function readRawLocalStorageSolves() {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(SESSIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function loadSmartCubeSolves() {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(SESSIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(normalizeSolveToV3);
  } catch {
    return [];
  }
}

/**
 * Legacy synchronous saver to localStorage (with 200-solve compaction fallback).
 * Kept for backwards compatibility and Node verification tests.
 */
export function saveSmartCubeSolves(solves) {
  if (typeof localStorage === 'undefined') {
    return { ok: false, compacted: false };
  }

  const list = Array.isArray(solves) ? solves : [];
  try {
    localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(list));
    return { ok: true, compacted: false };
  } catch (err) {
    if (isQuotaError(err) && list.length > COMPACT_KEEP_TIMINGS_COUNT) {
      const cutoff = list.length - COMPACT_KEEP_TIMINGS_COUNT;
      const compacted = list.map((solve, idx) => {
        if (idx < cutoff && solve && typeof solve === 'object' && 'moveTimings' in solve) {
          const moves = getSolveMoves(solve);
          const moveCount = getSolveMoveCount(solve);
          const pauses = getSolvePauses(solve);
          const { moveTimings: _dropped, ...rest } = solve;
          const preserved = { ...rest, pauses };
          if (moves) {
            preserved.moves = moves;
          } else if (moveCount > 0) {
            preserved.moveCount = moveCount;
          }
          return preserved;
        }
        return solve;
      });
      try {
        localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(compacted));
        return { ok: true, compacted: true };
      } catch (retryErr) {
        return { ok: false, compacted: true, error: retryErr };
      }
    }
    return { ok: false, compacted: false, error: err };
  }
}

/**
 * Loads Smart Cube solves from IndexedDB with one-shot migration from legacy localStorage (v1)
 * and v2 (`smartcube_solves_v2`) into canonical v3 (`smartcube_solves_v3`).
 * Leaves `smartcube_solves_v2` untouched as a backup.
 * Accepts an optional `customStore` for unit testing.
 */
export async function loadSmartCubeSolvesAsync(customStore = null) {
  const store = customStore || getDefaultIdbStore();
  if (!store) {
    const legacy = loadSmartCubeSolves();
    const { solves, nextSolveNumber } = assignMissingSolveNumbers(legacy, 1);
    return { solves, nextSolveNumber, storageError: false };
  }

  try {
    const [migratedV1, migratedV3, existingV3Solves, existingV2Solves, storedCounter] = await Promise.all([
      idbGet(IDB_MIGRATED_KEY, store),
      idbGet(IDB_MIGRATED_V3_KEY, store),
      idbGet(IDB_SOLVES_KEY, store),
      idbGet(IDB_SOLVES_V2_KEY, store),
      idbGet(IDB_COUNTER_KEY, store)
    ]);

    if (!migratedV3) {
      let rawLegacy = [];
      let sourceList;

      if (Array.isArray(existingV3Solves) && existingV3Solves.length > 0) {
        sourceList = existingV3Solves;
      } else if (Array.isArray(existingV2Solves) && existingV2Solves.length > 0) {
        sourceList = existingV2Solves;
      } else if (!migratedV1) {
        rawLegacy = readRawLocalStorageSolves();
        sourceList = rawLegacy;
      } else {
        sourceList = [];
      }

      const normalized = sourceList.map(normalizeSolveToV3);
      const startCounter = typeof storedCounter === 'number' && storedCounter > 0 ? storedCounter : 1;
      const { solves, nextSolveNumber } = assignMissingSolveNumbers(normalized, startCounter);

      const writes = [
        idbSet(IDB_SOLVES_KEY, solves, store),
        idbSet(IDB_COUNTER_KEY, nextSolveNumber, store),
        idbSet(IDB_MIGRATED_KEY, true, store),
        idbSet(IDB_MIGRATED_V3_KEY, true, store)
      ];

      if (!migratedV1 && !Array.isArray(existingV2Solves) && rawLegacy.length > 0) {
        writes.push(idbSet(IDB_SOLVES_V2_KEY, rawLegacy, store));
      }

      await Promise.all(writes);

      if (!migratedV1 && typeof localStorage !== 'undefined') {
        try {
          localStorage.removeItem(SESSIONS_STORAGE_KEY);
        } catch {
          // ignore localStorage cleanup errors
        }
      }

      return { solves, nextSolveNumber, storageError: false };
    }

    const rawSolves = Array.isArray(existingV3Solves) ? existingV3Solves : [];
    let needsPersist = false;
    const sanitized = rawSolves.map((s) => {
      const next = sanitizeSolveEntry(s);
      if (next !== s) needsPersist = true;
      return next;
    });

    const startCounter = typeof storedCounter === 'number' && storedCounter > 0 ? storedCounter : 1;
    const { solves, nextSolveNumber, modified } = assignMissingSolveNumbers(sanitized, startCounter);

    if (needsPersist || modified || nextSolveNumber !== storedCounter) {
      await Promise.all([
        idbSet(IDB_SOLVES_KEY, solves, store),
        idbSet(IDB_COUNTER_KEY, nextSolveNumber, store)
      ]);
    }

    return { solves, nextSolveNumber, storageError: false };
  } catch {
    const legacy = loadSmartCubeSolves();
    const { solves, nextSolveNumber } = assignMissingSolveNumbers(legacy, 1);
    return { solves, nextSolveNumber, storageError: true };
  }
}

/**
 * Persists the complete solves list (preserving full moveTimings) and nextSolveNumber to IndexedDB.
 */
export async function saveSmartCubeSolvesAsync(solves, nextSolveNumber = null, customStore = null) {
  const list = Array.isArray(solves) ? solves : [];
  const store = customStore || getDefaultIdbStore();
  if (!store) {
    return saveSmartCubeSolves(list);
  }

  try {
    const ops = [idbSet(IDB_SOLVES_KEY, list, store)];
    if (typeof nextSolveNumber === 'number' && Number.isInteger(nextSolveNumber) && nextSolveNumber > 0) {
      ops.push(idbSet(IDB_COUNTER_KEY, nextSolveNumber, store));
    }
    await Promise.all(ops);
    return { ok: true, compacted: false };
  } catch (err) {
    return { ok: false, compacted: false, error: err };
  }
}

/**
 * Retrieves a single solve by its persistent `solveNumber` from IndexedDB.
 */
export async function getSmartCubeSolveByNumberAsync(solveNumber, customStore = null) {
  const target = Number(solveNumber);
  if (!Number.isInteger(target) || target <= 0) return null;
  const { solves } = await loadSmartCubeSolvesAsync(customStore);
  return solves.find((s) => Number(s?.solveNumber) === target) || null;
}
