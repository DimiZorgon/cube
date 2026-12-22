// src/utils/daily/dailyStreak.js
// Règles de complétion Daily (>= 1 des 3 défis) et calcul des streaks calendaires.

import { formatLocalDateKey, parseLocalDateKey, shiftDateKey, diffDateKeys } from './dailyDate.js';

export function isDailyModeCompleted(dayRecord, mode) {
  if (!dayRecord || typeof dayRecord !== 'object') return false;

  if (mode === 'scramble') {
    const scramble = dayRecord.scramble;
    if (!scramble || !(scramble.attemptsCount > 0)) return false;
    return [scramble.firstAttempt, scramble.bestAttempt].some(
      (attempt) => Boolean(attempt && attempt.penalty !== 'dnf')
    );
  }

  if (mode === 'cross') {
    const cross = dayRecord.cross;
    return Boolean(
      cross &&
      cross.bestMoveCount !== null &&
      cross.bestMoveCount !== undefined &&
      cross.bestTimeMs !== null &&
      cross.bestTimeMs !== undefined
    );
  }

  if (mode === 'fewest') {
    return Boolean(dayRecord.fewest?.solved);
  }

  return false;
}

export function isDailyDayCompleted(dayRecord) {
  return (
    isDailyModeCompleted(dayRecord, 'scramble') ||
    isDailyModeCompleted(dayRecord, 'cross') ||
    isDailyModeCompleted(dayRecord, 'fewest')
  );
}

export function computeDailyStreakStats(historyByDate, referenceDateKey = formatLocalDateKey()) {
  const completedDates = [];
  if (historyByDate && typeof historyByDate === 'object') {
    for (const [dateKey, dayRecord] of Object.entries(historyByDate)) {
      if (!parseLocalDateKey(dateKey)) continue;
      if (isDailyDayCompleted(dayRecord)) {
        completedDates.push(dateKey);
      }
    }
  }

  completedDates.sort();
  const completedDateSet = new Set(completedDates);

  let bestStreak = 0;
  let running = 0;
  for (let i = 0; i < completedDates.length; i += 1) {
    if (i === 0 || diffDateKeys(completedDates[i], completedDates[i - 1]) !== 1) {
      running = 1;
    } else {
      running += 1;
    }
    if (running > bestStreak) {
      bestStreak = running;
    }
  }

  let currentStreak = 0;
  if (parseLocalDateKey(referenceDateKey)) {
    let cursor = null;
    if (completedDateSet.has(referenceDateKey)) {
      cursor = referenceDateKey;
    } else {
      const yesterdayKey = shiftDateKey(referenceDateKey, -1);
      if (completedDateSet.has(yesterdayKey)) {
        cursor = yesterdayKey;
      }
    }

    while (cursor && completedDateSet.has(cursor)) {
      currentStreak += 1;
      cursor = shiftDateKey(cursor, -1);
    }
  }

  return {
    completedDates,
    completedDateSet,
    currentStreak,
    bestStreak,
    totalCompletedDays: completedDates.length
  };
}
