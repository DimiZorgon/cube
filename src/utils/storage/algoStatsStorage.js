// src/utils/storage/algoStatsStorage.js
// Stockage IndexedDB des performances par algorithme 3x3 CFOP (OLL / PLL).
import { get as idbGet, set as idbSet } from 'idb-keyval';
import { getDefaultIdbStore, IDB_ALGO_STATS_KEY } from '../smartCube/sessionStorage.js';
import { safeTps } from '../smartCube/wcaStats.js';

export const VALID_ORIGINS = Object.freeze(['full_solve', 'quiz']);
const VALID_CATEGORIES = new Set(['OLL', 'PLL']);
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isSafeKey(key) {
  return typeof key === 'string' && key.length > 0 && !FORBIDDEN_KEYS.has(key);
}

export function normalizeAlgoAttempt(raw) {
  if (!raw || typeof raw !== 'object') return null;

  const caseId = typeof raw.caseId === 'string' ? raw.caseId.trim() : '';
  if (!caseId) return null;

  const origin = raw.origin;
  if (!VALID_ORIGINS.includes(origin)) return null;

  const durationMs = Number(raw.durationMs);
  if (!Number.isFinite(durationMs) || durationMs <= 0) return null;

  const rawCategory = typeof raw.category === 'string' ? raw.category.trim().toUpperCase() : '';
  const category = VALID_CATEGORIES.has(rawCategory)
    ? rawCategory
    : caseId.toLowerCase().startsWith('pll')
    ? 'PLL'
    : 'OLL';

  const timestamp = Number.isFinite(Number(raw.timestamp)) && Number(raw.timestamp) > 0
    ? Math.round(Number(raw.timestamp))
    : Date.now();
  const roundedDuration = Math.round(durationMs);
  const recognitionMs = Math.max(0, Math.min(roundedDuration, Math.round(Number(raw.recognitionMs) || 0)));
  const executionMs = Number.isFinite(Number(raw.executionMs)) && Number(raw.executionMs) >= 0
    ? Math.round(Number(raw.executionMs))
    : Math.max(0, roundedDuration - recognitionMs);
  const moves = Math.max(0, Math.round(Number(raw.moves) || 0));
  const tps = Number.isFinite(Number(raw.tps)) && Number(raw.tps) >= 0
    ? Number(raw.tps)
    : safeTps(moves, executionMs > 0 ? executionMs : roundedDuration);
  const id = typeof raw.id === 'string' && raw.id.trim()
    ? raw.id.trim()
    : `alg_${caseId}_${origin}_${timestamp}_${Math.random().toString(36).slice(2, 7)}`;
  const solveId = typeof raw.solveId === 'string' && raw.solveId.trim() ? raw.solveId.trim() : null;

  return {
    id,
    caseId,
    category,
    origin,
    timestamp,
    durationMs: roundedDuration,
    recognitionMs,
    executionMs,
    moves,
    tps,
    solveId
  };
}

export function normalizeAlgoStatsMap(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;

  for (const [key, list] of Object.entries(raw)) {
    if (!isSafeKey(key) || !Array.isArray(list)) continue;
    const seen = new Set();
    const cleaned = [];
    for (const item of list) {
      const normalized = normalizeAlgoAttempt({
        ...item,
        caseId: item?.caseId || key
      });
      if (!normalized || seen.has(normalized.id)) continue;
      seen.add(normalized.id);
      cleaned.push(normalized);
    }
    if (cleaned.length > 0) {
      cleaned.sort((a, b) => a.timestamp - b.timestamp);
      out[key] = cleaned;
    }
  }

  return out;
}

/**
 * Fusion non destructive des stats d'algorithmes CFOP :
 * déduplique par `id` (les essais existants sont conservés) et trie chronologiquement.
 */
export function mergeAlgoStats(existingMap, incomingMap) {
  const existing = normalizeAlgoStatsMap(existingMap);
  const incoming = normalizeAlgoStatsMap(incomingMap);
  const merged = {};
  let addedCount = 0;

  const allKeys = new Set([...Object.keys(existing), ...Object.keys(incoming)]);
  for (const caseId of allKeys) {
    if (!isSafeKey(caseId)) continue;
    const baseList = existing[caseId] || [];
    const seen = new Set(baseList.map(a => a.id));
    const combined = [...baseList];

    for (const attempt of incoming[caseId] || []) {
      if (seen.has(attempt.id)) continue;
      seen.add(attempt.id);
      combined.push(attempt);
      addedCount += 1;
    }

    if (combined.length > 0) {
      combined.sort((a, b) => a.timestamp - b.timestamp);
      merged[caseId] = combined;
    }
  }

  return { statsByCase: merged, addedCount };
}

function summarizeAttempts(attempts) {
  if (!attempts || attempts.length === 0) {
    return {
      count: 0,
      avgMs: null,
      bestMs: null,
      avgTps: null,
      avgRecognitionMs: null,
      avgExecutionMs: null
    };
  }

  let sumMs = 0;
  let bestMs = Infinity;
  let sumTps = 0;
  let sumRec = 0;
  let sumExec = 0;

  for (const a of attempts) {
    sumMs += a.durationMs;
    if (a.durationMs < bestMs) bestMs = a.durationMs;
    sumTps += a.tps;
    sumRec += a.recognitionMs;
    sumExec += a.executionMs;
  }

  const count = attempts.length;
  return {
    count,
    avgMs: Math.round(sumMs / count),
    bestMs: isFinite(bestMs) ? bestMs : null,
    avgTps: Number((sumTps / count).toFixed(2)),
    avgRecognitionMs: Math.round(sumRec / count),
    avgExecutionMs: Math.round(sumExec / count)
  };
}

export function computeCaseOriginStats(attempts = []) {
  const safe = Array.isArray(attempts) ? attempts : [];
  const fullSolve = [];
  const quiz = [];

  for (const attempt of safe) {
    if (attempt?.origin === 'full_solve') fullSolve.push(attempt);
    else if (attempt?.origin === 'quiz') quiz.push(attempt);
  }

  return {
    full_solve: summarizeAttempts(fullSolve),
    quiz: summarizeAttempts(quiz)
  };
}

export async function loadAlgoStatsAsync(customStore = null) {
  const store = customStore || getDefaultIdbStore();
  if (!store) return {};
  try {
    const raw = await idbGet(IDB_ALGO_STATS_KEY, store);
    return normalizeAlgoStatsMap(raw);
  } catch {
    return {};
  }
}

export async function saveAlgoStatsAsync(statsMap, customStore = null) {
  const normalized = normalizeAlgoStatsMap(statsMap);
  const store = customStore || getDefaultIdbStore();
  if (!store) return { ok: false };
  try {
    await idbSet(IDB_ALGO_STATS_KEY, normalized, store);
    return { ok: true };
  } catch (error) {
    return { ok: false, error };
  }
}
