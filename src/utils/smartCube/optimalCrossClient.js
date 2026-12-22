// src/utils/smartCube/optimalCrossClient.js
// Client Web Worker singleton pour le solveur de croix optimale, avec fallback Node/tests.

import { solveOptimalCross } from './optimalCrossSolver.js';

let workerInstance = null;
let requestCounter = 0;
const pending = new Map();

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
      pending.delete(id);
      if (error) entry.reject(new Error(error));
      else entry.resolve(result);
    };
    workerInstance.onerror = (err) => {
      for (const [, entry] of pending) {
        entry.reject(new Error(err?.message || 'Optimal cross worker error'));
      }
      pending.clear();
      workerInstance = null;
    };
  }
  return workerInstance;
}

export function solveOptimalCrossInWorker(scramble, face = 'U') {
  const worker = getWorker();
  if (!worker) {
    return Promise.resolve().then(() => solveOptimalCross(scramble, face));
  }

  return new Promise((resolve, reject) => {
    const id = ++requestCounter;
    pending.set(id, { resolve, reject });
    worker.postMessage({ id, scramble, face });
  });
}
