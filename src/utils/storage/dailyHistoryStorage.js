// src/utils/storage/dailyHistoryStorage.js
// Stockage IndexedDB de l'historique des défis Daily indexé par date (YYYY-MM-DD).
import { get as idbGet, set as idbSet } from 'idb-keyval';
import { getDefaultIdbStore, IDB_DAILY_HISTORY_KEY } from '../smartCube/sessionStorage.js';
import { parseLocalDateKey } from '../daily/dailyDate.js';

export function isValidDailyDateKey(key) {
  return Boolean(parseLocalDateKey(key));
}

export function toFiniteNumberOrNull(val) {
  if (val === null || val === undefined || val === '') return null;
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) return null;
  return num;
}

export function normalizePenalty(rawPenalty) {
  const normalized = typeof rawPenalty === 'string' ? rawPenalty.toLowerCase() : rawPenalty;
  return normalized === '+2' || normalized === 'dnf' ? normalized : 'none';
}

function normalizeScrambleAttempt(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const timeMs = toFiniteNumberOrNull(raw.timeMs);
  if (timeMs === null) return null;
  const penalty = normalizePenalty(raw.penalty);
  const moveCount = toFiniteNumberOrNull(raw.moveCount);
  const tps = toFiniteNumberOrNull(raw.tps);
  const timestamp = toFiniteNumberOrNull(raw.timestamp);
  return {
    timeMs: Math.round(timeMs),
    penalty,
    moveCount: moveCount !== null ? Math.round(moveCount) : 0,
    tps: tps !== null ? tps : 0,
    source: raw.source === 'smart_cube' ? 'smart_cube' : 'timer',
    timestamp: timestamp !== null && timestamp > 0 ? Math.round(timestamp) : Date.now()
  };
}

export function effectiveScrambleMs(attempt) {
  if (!attempt) return Infinity;
  if (attempt.penalty === 'dnf') return Infinity;
  return attempt.penalty === '+2' ? attempt.timeMs + 2000 : attempt.timeMs;
}

function normalizeCrossRecord(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const rawBestTimeMs = toFiniteNumberOrNull(raw.bestTimeMs);
  const bestTimeMs = rawBestTimeMs !== null ? Math.round(rawBestTimeMs) : null;
  const rawBestMoveCount = toFiniteNumberOrNull(raw.bestMoveCount);
  const bestMoveCount = rawBestMoveCount !== null ? Math.round(rawBestMoveCount) : null;
  const rawOptimalMoveCount = toFiniteNumberOrNull(raw.optimalMoveCount);
  const optimalMoveCount = rawOptimalMoveCount !== null ? Math.round(rawOptimalMoveCount) : null;
  const rawAttemptsCount = toFiniteNumberOrNull(raw.attemptsCount);
  const attemptsCount = rawAttemptsCount !== null ? Math.round(rawAttemptsCount) : 0;
  const rawCompletedAt = toFiniteNumberOrNull(raw.completedAt);
  const completedAt = rawCompletedAt !== null && rawCompletedAt > 0
    ? Math.round(rawCompletedAt)
    : 0;

  if (bestTimeMs === null && bestMoveCount === null && attemptsCount === 0) return null;

  return {
    bestTimeMs,
    bestMoveCount,
    optimalMoveCount,
    attemptsCount,
    source: raw.source === 'smart_cube' ? 'smart_cube' : 'virtual',
    completedAt
  };
}

function normalizeFewestRecord(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const rawTargetMoves = toFiniteNumberOrNull(raw.targetMoves);
  const targetMoves = rawTargetMoves !== null && rawTargetMoves >= 1
    ? Math.round(rawTargetMoves)
    : 6;
  const rawBestMoveCount = toFiniteNumberOrNull(raw.bestMoveCount);
  const bestMoveCount = rawBestMoveCount !== null ? Math.round(rawBestMoveCount) : null;
  const solved = Boolean(raw.solved);
  const rawAttemptsCount = toFiniteNumberOrNull(raw.attemptsCount);
  const attemptsCount = rawAttemptsCount !== null ? Math.round(rawAttemptsCount) : 0;
  const rawCompletedAt = toFiniteNumberOrNull(raw.completedAt);
  const completedAt = rawCompletedAt !== null && rawCompletedAt > 0
    ? Math.round(rawCompletedAt)
    : 0;

  if (!solved && bestMoveCount === null && attemptsCount === 0) return null;

  return {
    targetMoves,
    bestMoveCount,
    solved,
    attemptsCount,
    completedAt
  };
}

export function normalizeDailyDayRecord(dateKey, raw) {
  if (!isValidDailyDateKey(dateKey) || !raw || typeof raw !== 'object') return null;
  const record = { date: dateKey };

  if (raw.scramble && typeof raw.scramble === 'object') {
    const firstAttempt = normalizeScrambleAttempt(raw.scramble.firstAttempt);
    const bestAttempt = normalizeScrambleAttempt(raw.scramble.bestAttempt);
    const attemptsCount = Math.max(0, Math.round(Number(raw.scramble.attemptsCount) || 0));
    if (firstAttempt || bestAttempt || attemptsCount > 0) {
      record.scramble = {
        firstAttempt,
        bestAttempt,
        attemptsCount: Math.max(attemptsCount, firstAttempt ? 1 : 0, bestAttempt ? 1 : 0)
      };
    }
  }

  const cross = normalizeCrossRecord(raw.cross);
  if (cross) record.cross = cross;

  const fewest = normalizeFewestRecord(raw.fewest);
  if (fewest) record.fewest = fewest;

  return record.scramble || record.cross || record.fewest ? record : null;
}

export function normalizeDailyHistory(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;

  for (const [dateKey, entry] of Object.entries(raw)) {
    const normalized = normalizeDailyDayRecord(dateKey, entry);
    if (normalized) {
      out[dateKey] = normalized;
    }
  }

  return out;
}

export function minNullable(a, b) {
  if (a === null || a === undefined) return b ?? null;
  if (b === null || b === undefined) return a;
  return Math.min(a, b);
}

function mergeScrambleSection(a, b) {
  if (!a) return b || undefined;
  if (!b) return a;

  let firstAttempt = a.firstAttempt || b.firstAttempt || null;
  if (a.firstAttempt && b.firstAttempt) {
    firstAttempt = a.firstAttempt.timestamp <= b.firstAttempt.timestamp ? a.firstAttempt : b.firstAttempt;
  }

  let bestAttempt = a.bestAttempt || b.bestAttempt || null;
  if (a.bestAttempt && b.bestAttempt) {
    const effA = effectiveScrambleMs(a.bestAttempt);
    const effB = effectiveScrambleMs(b.bestAttempt);
    if (effB < effA) {
      bestAttempt = b.bestAttempt;
    } else if (effA === effB) {
      bestAttempt = a.bestAttempt.timestamp <= b.bestAttempt.timestamp ? a.bestAttempt : b.bestAttempt;
    } else {
      bestAttempt = a.bestAttempt;
    }
  }

  return {
    firstAttempt,
    bestAttempt,
    attemptsCount: Math.max(a.attemptsCount || 0, b.attemptsCount || 0)
  };
}

function mergeCrossSection(a, b) {
  if (!a) return b || undefined;
  if (!b) return a;

  const bestMoveCount = minNullable(a.bestMoveCount, b.bestMoveCount);
  const bestTimeMs = minNullable(a.bestTimeMs, b.bestTimeMs);
  const optimalMoveCount = minNullable(a.optimalMoveCount, b.optimalMoveCount);
  const preferred = (b.bestMoveCount !== null && (a.bestMoveCount === null || b.bestMoveCount < a.bestMoveCount))
    ? b
    : a;

  return {
    bestTimeMs,
    bestMoveCount,
    optimalMoveCount,
    attemptsCount: Math.max(a.attemptsCount || 0, b.attemptsCount || 0),
    source: preferred.source,
    completedAt: Math.max(a.completedAt || 0, b.completedAt || 0)
  };
}

function mergeFewestSection(a, b) {
  if (!a) return b || undefined;
  if (!b) return a;

  return {
    targetMoves: Math.min(a.targetMoves, b.targetMoves),
    bestMoveCount: minNullable(a.bestMoveCount, b.bestMoveCount),
    solved: Boolean(a.solved || b.solved),
    attemptsCount: Math.max(a.attemptsCount || 0, b.attemptsCount || 0),
    completedAt: Math.max(a.completedAt || 0, b.completedAt || 0)
  };
}

/**
 * Fusion non destructive par date de l'historique Daily.
 */
export function mergeDailyHistory(existing, incoming) {
  const base = normalizeDailyHistory(existing);
  const inc = normalizeDailyHistory(incoming);
  const merged = { ...base };
  let mergedDates = 0;

  for (const [dateKey, incDay] of Object.entries(inc)) {
    const baseDay = base[dateKey];
    if (!baseDay) {
      merged[dateKey] = incDay;
      mergedDates += 1;
      continue;
    }

    const next = { date: dateKey };
    const scramble = mergeScrambleSection(baseDay.scramble, incDay.scramble);
    const cross = mergeCrossSection(baseDay.cross, incDay.cross);
    const fewest = mergeFewestSection(baseDay.fewest, incDay.fewest);
    if (scramble) next.scramble = scramble;
    if (cross) next.cross = cross;
    if (fewest) next.fewest = fewest;
    merged[dateKey] = next;
    mergedDates += 1;
  }

  return { historyByDate: merged, mergedDates };
}

export async function loadDailyHistoryAsync(customStore = null) {
  const store = customStore || getDefaultIdbStore();
  if (!store) return {};
  try {
    const raw = await idbGet(IDB_DAILY_HISTORY_KEY, store);
    return normalizeDailyHistory(raw);
  } catch {
    return {};
  }
}

export async function saveDailyHistoryAsync(history, customStore = null) {
  const normalized = normalizeDailyHistory(history);
  const store = customStore || getDefaultIdbStore();
  if (!store) return { ok: false };
  try {
    await idbSet(IDB_DAILY_HISTORY_KEY, normalized, store);
    return { ok: true };
  } catch (error) {
    return { ok: false, error };
  }
}
