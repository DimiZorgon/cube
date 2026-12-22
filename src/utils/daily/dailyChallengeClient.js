// src/utils/daily/dailyChallengeClient.js
// Client Web Worker singleton avec cache par dateKey et fallback direct Node/tests.

import {
  generateDailyChallenges,
  generateDailyScramble,
  generateDailyCross,
  generateDailyFewest
} from './dailyGenerator.js';

let workerInstance = null;
let requestCounter = 0;
const pending = new Map();
const allCache = new Map();
const modeCache = new Map();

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
      for (const [, entry] of pending) {
        entry.reject(new Error(err?.message || 'Daily challenge worker error'));
      }
      pending.clear();
      workerInstance = null;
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

  allCache.set(dateKey, promise);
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

  modeCache.set(cacheKey, promise);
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
