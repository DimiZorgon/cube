// src/utils/daily/dailyChallengeClient.js
// Client Web Worker singleton avec cache borné par dateKey et fallback direct Node/tests.

import {
  generateDailyChallenges,
  generateDailyScramble,
  generateDailyCross,
  generateDailyFewest
} from './dailyGenerator.js';

const MAX_CACHE_ENTRIES = 31;

let workerInstance = null;
let requestCounter = 0;
const pending = new Map();
const allCache = new Map();
const modeCache = new Map();

function setBoundedCache(map, key, value) {
  if (map.has(key)) {
    map.delete(key);
  } else if (map.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = map.keys().next().value;
    if (oldestKey !== undefined) map.delete(oldestKey);
  }
  map.set(key, value);
}

function resetWorker(reason) {
  if (workerInstance) {
    try {
      workerInstance.terminate();
    } catch {
      // Ignore termination errors
    }
    workerInstance = null;
  }
  if (pending.size > 0) {
    const err = reason || new Error('Daily challenge worker error');
    for (const [, entry] of pending) {
      entry.reject(err);
    }
    pending.clear();
  }
}

function getWorker() {
  if (typeof Worker === 'undefined') return null;
  if (!workerInstance) {
    workerInstance = new Worker(
      new URL('../../workers/dailyChallengeWorker.js', import.meta.url),
      { type: 'module' }
    );
    workerInstance.onmessage = (event) => {
      const { id, result, error } = event.data || {};
      const entry = pending.get(id);
      if (!entry) return;
      pending.delete(id);
      if (error) entry.reject(new Error(error));
      else entry.resolve(result);
    };
    workerInstance.onerror = (err) => {
      resetWorker(new Error(err?.message || 'Daily challenge worker error'));
    };
    workerInstance.onmessageerror = () => {
      resetWorker(new Error('Daily challenge worker message deserialization error'));
    };
  }
  return workerInstance;
}

function runDirectMode(dateKey, mode) {
  if (mode === 'scramble') return generateDailyScramble(dateKey);
  if (mode === 'cross') return generateDailyCross(dateKey);
  if (mode === 'fewest') return generateDailyFewest(dateKey);
  throw new Error(`Mode Daily inconnu : ${String(mode)}`);
}

function postWorkerRequest(payload, fallbackFn) {
  const worker = getWorker();
  if (!worker) {
    return Promise.resolve().then(fallbackFn);
  }

  return new Promise((resolve, reject) => {
    const id = ++requestCounter;
    pending.set(id, { resolve, reject });
    worker.postMessage({ id, ...payload });
  });
}

export function generateDailyChallengesInWorker(dateKey) {
  if (allCache.has(dateKey)) {
    return allCache.get(dateKey);
  }

  const promise = postWorkerRequest(
    { type: 'generateAll', dateKey },
    () => generateDailyChallenges(dateKey)
  ).catch((err) => {
    allCache.delete(dateKey);
    throw err;
  });

  setBoundedCache(allCache, dateKey, promise);
  return promise;
}

export function generateDailyModeInWorker(dateKey, mode) {
  if (mode !== 'scramble' && mode !== 'cross' && mode !== 'fewest') {
    return Promise.reject(new Error(`Mode Daily inconnu : ${String(mode)}`));
  }

  if (allCache.has(dateKey)) {
    return allCache.get(dateKey).then((all) => all[mode]);
  }

  const cacheKey = `${dateKey}:${mode}`;
  if (modeCache.has(cacheKey)) {
    return modeCache.get(cacheKey);
  }

  const promise = postWorkerRequest(
    { type: 'generateMode', dateKey, mode },
    () => runDirectMode(dateKey, mode)
  ).catch((err) => {
    modeCache.delete(cacheKey);
    throw err;
  });

  setBoundedCache(modeCache, cacheKey, promise);
  return promise;
}

export function generateDailyScrambleInWorker(dateKey) {
  return generateDailyModeInWorker(dateKey, 'scramble');
}

export function generateDailyCrossInWorker(dateKey) {
  return generateDailyModeInWorker(dateKey, 'cross');
}

export function generateDailyFewestInWorker(dateKey) {
  return generateDailyModeInWorker(dateKey, 'fewest');
}

export function clearDailyChallengeCache() {
  allCache.clear();
  modeCache.clear();
}
