// src/utils/smartCube/weaknessDrill.js
// Moteur de calcul des points faibles OLL/PLL et de sélection pondérée (répétition espacée).

import { resolveCanonicalCfopCaseId } from './cfopCaseIdentifier.js';
import { getAllQuizCases } from './quizCaseCatalog.js';

export const DEFAULT_DRILL_MIN = 5;
export const DEFAULT_DRILL_MAX = 10;
export const DEFAULT_DRILL_TARGET = 8;

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isSafeKey(key) {
  return typeof key === 'string' && key.length > 0 && !FORBIDDEN_KEYS.has(key);
}

function parseOptionalNonNegNumber(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string' && value.trim() === '') return null;
  const num = Number(value);
  return Number.isFinite(num) && num >= 0 ? num : null;
}

/**
 * Calcule les métriques de faiblesse et le score composite pour un ensemble d'essais d'un cas OLL/PLL.
 *
 * Score composite :
 *   meanSec * (1 + 0.5 * cv) + 0.65 * stdSec + 0.35 * recSec + 0.15 * execSec + 0.25 * tpsPenalty
 */
export function computeCaseWeaknessMetrics(attempts, nowMs = Date.now()) {
  if (!Array.isArray(attempts) || attempts.length === 0) return null;

  const valid = [];
  let canonicalCaseId = null;

  for (const raw of attempts) {
    if (!raw || typeof raw !== 'object') continue;
    const durationMs = Number(raw.durationMs);
    if (!Number.isFinite(durationMs) || durationMs <= 0) continue;

    if (!canonicalCaseId && typeof raw.caseId === 'string' && raw.caseId.trim()) {
      canonicalCaseId = resolveCanonicalCfopCaseId(raw.caseId);
    }

    const parsedRec = parseOptionalNonNegNumber(raw.recognitionMs);
    const recognitionMs = parsedRec !== null ? Math.min(durationMs, parsedRec) : 0;

    const parsedExec = parseOptionalNonNegNumber(raw.executionMs);
    const executionMs =
      parsedExec !== null ? parsedExec : Math.max(0, durationMs - recognitionMs);

    const moves =
      Number.isFinite(Number(raw.moves)) && Number(raw.moves) > 0 ? Number(raw.moves) : 0;

    const parsedTps = parseOptionalNonNegNumber(raw.tps);
    const tps =
      parsedTps !== null
        ? parsedTps
        : moves > 0 && (executionMs > 0 || durationMs > 0)
        ? moves / ((executionMs > 0 ? executionMs : durationMs) / 1000)
        : 0;
    const timestamp =
      Number.isFinite(Number(raw.timestamp)) && Number(raw.timestamp) > 0
        ? Number(raw.timestamp)
        : 0;

    valid.push({
      durationMs,
      recognitionMs,
      executionMs,
      tps,
      timestamp
    });
  }

  const count = valid.length;
  if (count === 0) return null;

  let sumDuration = 0;
  let sumRec = 0;
  let sumExec = 0;
  let sumTps = 0;
  let lastAttemptAt = 0;

  for (const a of valid) {
    sumDuration += a.durationMs;
    sumRec += a.recognitionMs;
    sumExec += a.executionMs;
    sumTps += a.tps;
    if (a.timestamp > lastAttemptAt) lastAttemptAt = a.timestamp;
  }

  const avgDurationMs = sumDuration / count;
  const avgRecognitionMs = sumRec / count;
  const avgExecutionMs = sumExec / count;
  const avgTps = Number((sumTps / count).toFixed(2));

  let varianceSum = 0;
  for (const a of valid) {
    const diff = a.durationMs - avgDurationMs;
    varianceSum += diff * diff;
  }
  const stdDevMs = Math.sqrt(varianceSum / count);
  const cv = avgDurationMs > 0 ? stdDevMs / avgDurationMs : 0;

  const meanSec = avgDurationMs / 1000;
  const stdSec = stdDevMs / 1000;
  const recSec = avgRecognitionMs / 1000;
  const execSec = avgExecutionMs / 1000;
  const tpsPenalty = avgTps > 0 ? 4.0 / Math.max(0.5, avgTps) : 2.0;

  const weaknessScore = Number(
    (
      meanSec * (1 + 0.5 * cv) +
      0.65 * stdSec +
      0.35 * recSec +
      0.15 * execSec +
      0.25 * tpsPenalty
    ).toFixed(4)
  );

  const safeNow = Number.isFinite(Number(nowMs)) ? Number(nowMs) : Date.now();
  const ageMs = lastAttemptAt > 0 ? Math.max(0, safeNow - lastAttemptAt) : 0;

  return {
    ...(canonicalCaseId ? { canonicalCaseId } : {}),
    count,
    avgDurationMs: Math.round(avgDurationMs),
    stdDevMs: Math.round(stdDevMs),
    cv: Number(cv.toFixed(4)),
    avgRecognitionMs: Math.round(avgRecognitionMs),
    avgExecutionMs: Math.round(avgExecutionMs),
    avgTps,
    lastAttemptAt,
    ageMs,
    weaknessScore
  };
}

/**
 * Classe les cas OLL/PLL par score composite de faiblesse décroissant,
 * en fusionnant les alias (ex. `oll_21` -> `foll_21`, `2oll_line` -> `foll_45`).
 */
export function rankWeakCases(
  statsByCase,
  { categoryMode = 'BOTH', originFilter = 'all', nowMs = Date.now() } = {}
) {
  if (!statsByCase || typeof statsByCase !== 'object' || Array.isArray(statsByCase)) {
    return [];
  }

  const catalog = getAllQuizCases();
  const catalogById = new Map();
  for (const item of catalog) {
    if (categoryMode === 'OLL' && item.category !== 'OLL') continue;
    if (categoryMode === 'PLL' && item.category !== 'PLL') continue;
    catalogById.set(item.id, item);
  }

  const mergedAttemptsByCanonical = new Map();
  const seenIdsByCanonical = new Map();

  for (const [rawKey, list] of Object.entries(statsByCase)) {
    if (!isSafeKey(rawKey) || !Array.isArray(list)) continue;

    for (const rawAttempt of list) {
      if (!rawAttempt || typeof rawAttempt !== 'object') continue;
      if (originFilter !== 'all' && rawAttempt.origin !== originFilter) continue;

      const candidateId =
        typeof rawAttempt.caseId === 'string' && rawAttempt.caseId.trim()
          ? rawAttempt.caseId
          : rawKey;
      const canonicalId = resolveCanonicalCfopCaseId(candidateId);
      if (!catalogById.has(canonicalId)) continue;

      const attemptId = typeof rawAttempt.id === 'string' ? rawAttempt.id.trim() : '';
      let seen = seenIdsByCanonical.get(canonicalId);
      if (!seen) {
        seen = new Set();
        seenIdsByCanonical.set(canonicalId, seen);
      }
      if (attemptId) {
        if (seen.has(attemptId)) continue;
        seen.add(attemptId);
      }

      let bucket = mergedAttemptsByCanonical.get(canonicalId);
      if (!bucket) {
        bucket = [];
        mergedAttemptsByCanonical.set(canonicalId, bucket);
      }
      bucket.push({ ...rawAttempt, caseId: canonicalId });
    }
  }

  const ranked = [];
  for (const [canonicalId, attempts] of mergedAttemptsByCanonical.entries()) {
    const metrics = computeCaseWeaknessMetrics(attempts, nowMs);
    if (!metrics || metrics.count === 0) continue;

    const catalogItem = catalogById.get(canonicalId);
    ranked.push({
      ...catalogItem,
      caseId: canonicalId,
      ...metrics
    });
  }

  ranked.sort((a, b) => {
    if (b.weaknessScore !== a.weaknessScore) {
      return b.weaknessScore - a.weaknessScore;
    }
    if (b.avgDurationMs !== a.avgDurationMs) {
      return b.avgDurationMs - a.avgDurationMs;
    }
    return a.caseId.localeCompare(b.caseId);
  });

  return ranked;
}

/**
 * Sélectionne les 5 à 10 cas les plus faibles (ou tous les cas disponibles si 1..4 existent).
 */
export function selectWeakDrillCases(
  statsByCase,
  {
    categoryMode = 'BOTH',
    minTarget = DEFAULT_DRILL_MIN,
    maxTarget = DEFAULT_DRILL_MAX,
    targetCount = DEFAULT_DRILL_TARGET,
    originFilter = 'all',
    nowMs = Date.now()
  } = {}
) {
  const ranked = rankWeakCases(statsByCase, { categoryMode, originFilter, nowMs });
  const totalRanked = ranked.length;

  if (totalRanked === 0) {
    return {
      cases: [],
      totalRanked: 0,
      hasEnoughStats: false
    };
  }

  const safeMin = Math.max(1, Math.floor(Number(minTarget) || DEFAULT_DRILL_MIN));
  const safeMax = Math.max(safeMin, Math.floor(Number(maxTarget) || DEFAULT_DRILL_MAX));
  const safeTarget = Math.min(
    safeMax,
    Math.max(safeMin, Math.floor(Number(targetCount) || DEFAULT_DRILL_TARGET))
  );

  const selected = totalRanked >= safeMin ? ranked.slice(0, safeTarget) : ranked;

  return {
    cases: selected,
    totalRanked,
    hasEnoughStats: true
  };
}

/**
 * Sélectionne le prochain cas avec pondération par faiblesse et répétition espacée.
 * - Exclut `lastCaseId` si plus d'un cas est disponible.
 * - Applique un cooldown (`0.25`) si vu il y a <= 2 tours, sinon un boost d'ancienneté.
 * - Applique une décroissance de maîtrise (`0.65^streak`) ou un boost (`1.35`) si plus lent que la moyenne.
 */
export function pickNextWeightedDrillCase(
  weakCases,
  drillState = {},
  lastCaseId = null,
  rng = Math.random
) {
  if (!Array.isArray(weakCases) || weakCases.length === 0) return null;

  const filtered =
    weakCases.length > 1 && lastCaseId
      ? weakCases.filter(c => (c.id || c.caseId) !== lastCaseId)
      : weakCases;
  const pool = filtered.length > 0 ? filtered : weakCases;
  if (pool.length === 1) return pool[0];

  const turnCount = Number.isFinite(Number(drillState?.turnCount))
    ? Math.max(0, Number(drillState.turnCount))
    : 0;
  const stateMap =
    drillState && typeof drillState.cases === 'object' && drillState.cases !== null
      ? drillState.cases
      : drillState && typeof drillState === 'object'
      ? drillState
      : {};

  const weights = pool.map(item => {
    const id = item.id || item.caseId;
    const entry = (id && stateMap[id]) || {};
    const baseWeight = Math.max(0.1, Number(item.weaknessScore) || 1);

    const lastTurn = Number.isFinite(Number(entry.lastSeenTurn))
      ? Number(entry.lastSeenTurn)
      : null;
    const turnsSince = lastTurn === null ? 10 : Math.max(0, turnCount - lastTurn);
    const recencyMultiplier =
      turnsSince <= 2 ? 0.25 : 1 + Math.min(1.5, turnsSince * 0.15);

    const streak = Math.max(0, Number(entry.recentFastStreak) || 0);
    const masteryMultiplier = entry.lastWasSlow ? 1.35 : Math.pow(0.65, streak);

    return Math.max(0.01, baseWeight * recencyMultiplier * masteryMultiplier);
  });

  const totalWeight = weights.reduce((acc, w) => acc + w, 0);
  const rawRand = typeof rng === 'function' ? Number(rng()) : Math.random();
  const clampedRand = Number.isFinite(rawRand)
    ? Math.min(0.999999999, Math.max(0, rawRand))
    : 0;

  let threshold = clampedRand * totalWeight;
  for (let i = 0; i < pool.length; i++) {
    threshold -= weights[i];
    if (threshold <= 0) return pool[i];
  }

  return pool[pool.length - 1];
}

/**
 * Met à jour l'état de répétition espacée après la résolution d'un cas en mode Drill.
 */
export function advanceDrillCaseState(drillState = {}, caseId, durationMs, baselineAvgMs) {
  const prevTurn = Number.isFinite(Number(drillState?.turnCount))
    ? Math.max(0, Number(drillState.turnCount))
    : 0;
  const nextTurn = prevTurn + 1;
  const prevCases =
    drillState && typeof drillState.cases === 'object' && drillState.cases !== null
      ? drillState.cases
      : {};

  if (!caseId) {
    return { turnCount: nextTurn, cases: prevCases };
  }

  const prevEntry = prevCases[caseId] || {};
  const baseline = Number(baselineAvgMs) > 0 ? Number(baselineAvgMs) : Number(durationMs);
  const isFast = Number(durationMs) > 0 && Number(durationMs) <= baseline * 0.95;
  const isSlow = Number(durationMs) > baseline * 1.05;

  const nextStreak = isFast
    ? (Number(prevEntry.recentFastStreak) || 0) + 1
    : 0;

  return {
    turnCount: nextTurn,
    cases: {
      ...prevCases,
      [caseId]: {
        lastSeenTurn: nextTurn,
        recentFastStreak: nextStreak,
        lastWasSlow: isSlow
      }
    }
  };
}
