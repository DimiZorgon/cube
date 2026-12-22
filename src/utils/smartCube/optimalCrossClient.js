// src/utils/smartCube/optimalCrossClient.js
// Client Web Worker singleton pour le solveur de croix optimale (CN 6 faces & X-Cross), avec fallback Node/tests.

import { solveOptimalCross, VALID_CROSS_FACES } from './optimalCrossSolver.js';

const MAX_SCRAMBLE_LENGTH = 512;
const WORKER_TIMEOUT_MS = 15000;

let workerInstance = null;
let requestCounter = 0;
const pending = new Map();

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
    const err = reason || new Error('Optimal cross worker error');
    for (const [, entry] of pending) {
      clearTimeout(entry.timer);
      entry.reject(err);
    }
    pending.clear();
  }
}

function getWorker() {
  if (typeof Worker === 'undefined') return null;
  if (!workerInstance) {
    workerInstance = new Worker(
      new URL('../../workers/optimalCrossWorker.js', import.meta.url),
      { type: 'module' }
    );
    workerInstance.onmessage = (event) => {
      const { id, result, error } = event.data || {};
      const entry = pending.get(id);
      if (!entry) return;
      clearTimeout(entry.timer);
      pending.delete(id);
      if (error) entry.reject(new Error(error));
      else entry.resolve(result);
    };
    workerInstance.onerror = (err) => {
      resetWorker(new Error(err?.message || 'Optimal cross worker error'));
    };
    workerInstance.onmessageerror = () => {
      resetWorker(new Error('Optimal cross worker message deserialization error'));
    };
  }
  return workerInstance;
}

export function solveOptimalCrossInWorker(scramble, face = 'U', options = {}) {
  if (typeof scramble !== 'string' || scramble.length > MAX_SCRAMBLE_LENGTH) {
    return Promise.reject(new Error('Mélange invalide ou trop long pour la croix optimale.'));
  }
  const safeFace = face === 'all' || VALID_CROSS_FACES.includes(face) ? face : 'U';
  const safeMode = options?.mode === 'xcross' ? 'xcross' : 'cross';
  const safeOptions = { mode: safeMode };
  if (Number.isInteger(options?.maxDepth) && options.maxDepth >= 0) {
    safeOptions.maxDepth = options.maxDepth;
  }

  const worker = getWorker();
  if (!worker) {
    return Promise.resolve().then(() => solveOptimalCross(scramble, safeFace, safeOptions));
  }

  return new Promise((resolve, reject) => {
    const id = ++requestCounter;
    const timer = setTimeout(() => {
      pending.delete(id);
      resetWorker(new Error('Délai dépassé lors du calcul de la croix optimale.'));
      reject(new Error('Délai dépassé lors du calcul de la croix optimale.'));
    }, WORKER_TIMEOUT_MS);

    pending.set(id, { resolve, reject, timer });
    worker.postMessage({ id, scramble, face: safeFace, ...safeOptions });
  });
}
