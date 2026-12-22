// src/store/useDailyHistoryStore.js
// Store Zustand pour l'historique des défis Daily (YYYY-MM-DD).
import { create } from 'zustand';
import {
  loadDailyHistoryAsync,
  saveDailyHistoryAsync,
  mergeDailyHistory,
  isValidDailyDateKey,
  toFiniteNumberOrNull
} from '../utils/storage/dailyHistoryStorage.js';

function normalizePenalty(rawPenalty) {
  const normalized = typeof rawPenalty === 'string' ? rawPenalty.toLowerCase() : rawPenalty;
  return normalized === '+2' || normalized === 'dnf' ? normalized : 'none';
}

function normalizeAttemptInput(raw, overridePenalty = null, overrideTimestamp = null) {
  if (!raw || typeof raw !== 'object') return null;
  const timeMs = toFiniteNumberOrNull(raw.timeMs);
  if (timeMs === null) return null;
  const moveCount = toFiniteNumberOrNull(raw.moveCount);
  const tps = toFiniteNumberOrNull(raw.tps);
  const timestamp = toFiniteNumberOrNull(overrideTimestamp ?? raw.timestamp);
  return {
    timeMs: Math.round(timeMs),
    penalty: overridePenalty !== null ? normalizePenalty(overridePenalty) : normalizePenalty(raw.penalty),
    moveCount: moveCount !== null ? Math.round(moveCount) : 0,
    tps: tps !== null ? tps : 0,
    source: raw.source === 'smart_cube' ? 'smart_cube' : 'timer',
    timestamp: timestamp !== null && timestamp > 0 ? Math.round(timestamp) : Date.now()
  };
}

function effectiveScrambleMs(attempt) {
  if (!attempt) return Infinity;
  if (attempt.penalty === 'dnf') return Infinity;
  return attempt.penalty === '+2' ? attempt.timeMs + 2000 : attempt.timeMs;
}

function pickBetterScrambleAttempt(a, b) {
  if (!a) return b || null;
  if (!b) return a;
  const effA = effectiveScrambleMs(a);
  const effB = effectiveScrambleMs(b);
  if (effB < effA) return b;
  if (effA < effB) return a;
  return a.timestamp <= b.timestamp ? a : b;
}

function minNullable(a, b) {
  if (a === null || a === undefined) return b ?? null;
  if (b === null || b === undefined) return a;
  return Math.min(a, b);
}

function commitDayRecord(set, get, dateKey, nextDay, customStore) {
  const shouldDeferPersist = !get().isHydrated && !customStore && typeof indexedDB !== 'undefined';
  const nextHistory = {
    ...get().historyByDate,
    [dateKey]: nextDay
  };
  if (!shouldDeferPersist) {
    void saveDailyHistoryAsync(nextHistory, customStore);
  }
  set({ historyByDate: nextHistory });
  if (shouldDeferPersist) {
    void get().hydrate();
  }
  return nextHistory[dateKey] || null;
}

export const useDailyHistoryStore = create((set, get) => ({
  historyByDate: {},
  isHydrated: typeof indexedDB === 'undefined',

  hydrate: async (customStore = null) => {
    const loaded = await loadDailyHistoryAsync(customStore);
    const { historyByDate } = mergeDailyHistory(loaded, get().historyByDate);
    if (Object.keys(get().historyByDate).length > 0) {
      await saveDailyHistoryAsync(historyByDate, customStore);
    }
    set({ historyByDate, isHydrated: true });
    return historyByDate;
  },

  recordDayUpdate: (dateKey, partial, customStore = null) => {
    if (!isValidDailyDateKey(dateKey) || !partial || typeof partial !== 'object') return null;
    const shouldDeferPersist = !get().isHydrated && !customStore && typeof indexedDB !== 'undefined';
    const { historyByDate } = mergeDailyHistory(get().historyByDate, {
      [dateKey]: { ...partial, date: dateKey }
    });
    if (!shouldDeferPersist) {
      void saveDailyHistoryAsync(historyByDate, customStore);
    }
    set({ historyByDate });
    if (shouldDeferPersist) {
      void get().hydrate();
    }
    return historyByDate[dateKey] || null;
  },

  recordScrambleAttempt: (dateKey, attempt, customStore = null) => {
    if (!isValidDailyDateKey(dateKey)) return null;
    const normalized = normalizeAttemptInput(attempt);
    if (!normalized) return null;

    const existingDay = get().historyByDate[dateKey] || { date: dateKey };
    const existingScramble = existingDay.scramble;

    let firstAttempt = normalized;
    if (existingScramble?.firstAttempt) {
      firstAttempt = existingScramble.firstAttempt.timestamp <= normalized.timestamp
        ? existingScramble.firstAttempt
        : normalized;
    }

    const bestAttempt = pickBetterScrambleAttempt(existingScramble?.bestAttempt || null, normalized);
    const attemptsCount = (existingScramble?.attemptsCount || 0) + 1;

    const nextDay = {
      ...existingDay,
      date: dateKey,
      scramble: {
        firstAttempt,
        bestAttempt,
        attemptsCount
      }
    };

    return commitDayRecord(set, get, dateKey, nextDay, customStore);
  },

  updateLatestScramblePenalty: (
    dateKey,
    targetTimestamp,
    nextPenalty,
    attemptSnapshot = null,
    customStore = null
  ) => {
    if (!isValidDailyDateKey(dateKey)) return null;
    const existingDay = get().historyByDate[dateKey];
    const existingScramble = existingDay?.scramble;
    if (!existingScramble) return null;

    const normalizedPenalty = normalizePenalty(nextPenalty);
    const rawTargetTs = toFiniteNumberOrNull(targetTimestamp);
    const targetTs = rawTargetTs !== null && rawTargetTs > 0 ? Math.round(rawTargetTs) : null;

    const existingFirst = existingScramble.firstAttempt || null;
    const updatedFirst = existingFirst && (targetTs === null || existingFirst.timestamp === targetTs)
      ? { ...existingFirst, penalty: normalizedPenalty }
      : existingFirst;

    const existingBest = existingScramble.bestAttempt || null;
    const bestMatchesTarget = Boolean(existingBest && (targetTs === null || existingBest.timestamp === targetTs));
    const updatedBestFromExisting = bestMatchesTarget
      ? { ...existingBest, penalty: normalizedPenalty }
      : null;

    const updatedSnapshot = attemptSnapshot
      ? normalizeAttemptInput(attemptSnapshot, normalizedPenalty, targetTs ?? attemptSnapshot.timestamp)
      : null;

    const priorUnchangedBest = existingBest && !bestMatchesTarget ? existingBest : null;

    const candidates = [
      updatedFirst,
      updatedSnapshot,
      updatedBestFromExisting,
      priorUnchangedBest
    ].filter(Boolean);

    let nextBestAttempt = null;
    for (const candidate of candidates) {
      nextBestAttempt = pickBetterScrambleAttempt(nextBestAttempt, candidate);
    }

    const nextDay = {
      ...existingDay,
      date: dateKey,
      scramble: {
        firstAttempt: updatedFirst,
        bestAttempt: nextBestAttempt,
        attemptsCount: existingScramble.attemptsCount
      }
    };

    return commitDayRecord(set, get, dateKey, nextDay, customStore);
  },

  recordCrossAttempt: (dateKey, payload, customStore = null) => {
    if (!isValidDailyDateKey(dateKey) || !payload || typeof payload !== 'object') return null;

    const rawTimeMs = toFiniteNumberOrNull(payload.timeMs);
    const rawMoveCount = toFiniteNumberOrNull(payload.moveCount);
    const rawOptimalMoveCount = toFiniteNumberOrNull(payload.optimalMoveCount);
    if (rawTimeMs === null && rawMoveCount === null) return null;

    const nextTimeMs = rawTimeMs !== null ? Math.round(rawTimeMs) : null;
    const nextMoveCount = rawMoveCount !== null ? Math.round(rawMoveCount) : null;
    const nextOptimalMoveCount = rawOptimalMoveCount !== null ? Math.round(rawOptimalMoveCount) : null;
    const nextSource = payload.source === 'smart_cube' ? 'smart_cube' : 'virtual';
    const rawCompletedAt = toFiniteNumberOrNull(payload.completedAt);
    const nextCompletedAt = rawCompletedAt !== null && rawCompletedAt > 0
      ? Math.round(rawCompletedAt)
      : Date.now();

    const existingDay = get().historyByDate[dateKey] || { date: dateKey };
    const existing = existingDay.cross;

    const bestMoveCount = minNullable(existing?.bestMoveCount ?? null, nextMoveCount);
    const bestTimeMs = minNullable(existing?.bestTimeMs ?? null, nextTimeMs);
    const optimalMoveCount = minNullable(existing?.optimalMoveCount ?? null, nextOptimalMoveCount);
    const source = !existing || existing.bestMoveCount === null || (
      nextMoveCount !== null && nextMoveCount < existing.bestMoveCount
    )
      ? nextSource
      : existing.source;

    const nextDay = {
      ...existingDay,
      date: dateKey,
      cross: {
        bestTimeMs,
        bestMoveCount,
        optimalMoveCount,
        attemptsCount: (existing?.attemptsCount || 0) + 1,
        source,
        completedAt: Math.max(existing?.completedAt || 0, nextCompletedAt)
      }
    };

    return commitDayRecord(set, get, dateKey, nextDay, customStore);
  },

  recordFewestAttempt: (dateKey, payload, customStore = null) => {
    if (!isValidDailyDateKey(dateKey) || !payload || typeof payload !== 'object') return null;

    const rawTarget = toFiniteNumberOrNull(payload.targetMoves);
    const rawMoveCount = toFiniteNumberOrNull(payload.moveCount);
    const nextSolved = Boolean(payload.solved);
    if (!nextSolved && rawMoveCount === null) return null;

    const existingDay = get().historyByDate[dateKey] || { date: dateKey };
    const existing = existingDay.fewest;

    const nextTargetMoves = rawTarget !== null && rawTarget >= 1
      ? Math.round(rawTarget)
      : (existing?.targetMoves ?? 6);
    const nextMoveCount = rawMoveCount !== null ? Math.round(rawMoveCount) : null;
    const rawCompletedAt = toFiniteNumberOrNull(payload.completedAt);
    const nextCompletedAt = rawCompletedAt !== null && rawCompletedAt > 0
      ? Math.round(rawCompletedAt)
      : Date.now();

    const nextDay = {
      ...existingDay,
      date: dateKey,
      fewest: {
        targetMoves: existing ? Math.min(existing.targetMoves, nextTargetMoves) : nextTargetMoves,
        bestMoveCount: minNullable(existing?.bestMoveCount ?? null, nextMoveCount),
        solved: Boolean(existing?.solved || nextSolved),
        attemptsCount: (existing?.attemptsCount || 0) + 1,
        completedAt: Math.max(existing?.completedAt || 0, nextCompletedAt)
      }
    };

    return commitDayRecord(set, get, dateKey, nextDay, customStore);
  },

  mergeImported: async (incomingHistory, customStore = null) => {
    const { historyByDate, mergedDates } = mergeDailyHistory(get().historyByDate, incomingHistory);
    await saveDailyHistoryAsync(historyByDate, customStore);
    set({ historyByDate, isHydrated: true });
    return mergedDates;
  }
}));

if (typeof indexedDB !== 'undefined') {
  void useDailyHistoryStore.getState().hydrate();
}
