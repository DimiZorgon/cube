// src/utils/solver/solverClient.js
// Orchestrateur client pour tous les solveurs multi-tailles (2x2 à 5x5) en Web Workers.
//   - 2x2 / 3x3 "short" : cubing/search (possède déjà son propre WASM Web Worker)
//   - 2x2 / 3x3 "pedagogical" : cubeSolverWorker.js
//   - 4x4 / 5x5 "short" : cubeSolverWorker.js (réduction) + cubing/search (Kociemba 3x3)
//   - 4x4 / 5x5 "pedagogical" : cubeSolverWorker.js (réduction + CFOP)

import { validateCubeStickers } from './cubeValidator.js';
import { applyMovesToStickers, isNxNSolved } from './cubeStateNxN.js';
import { solve2x2Short, solve3x3Short } from './cubingBridge.js';

let workerInstance = null;
let nextRequestId = 1;
const pending = new Map();
const pendingExternalCancels = new Set();

const WORKER_TIMEOUT_MS = 25000;

function resetAndTerminateWorker(reason = null) {
  if (workerInstance) {
    try {
      workerInstance.terminate();
    } catch {
      // Ignore termination errors
    }
    workerInstance = null;
  }
  if (pending.size > 0) {
    const err = reason || new Error('Solver request cancelled.');
    for (const [, entry] of pending.entries()) {
      clearTimeout(entry.timer);
      entry.reject(err);
    }
    pending.clear();
  }
}

export function cancelPendingSolverRequests() {
  const err = new Error('Solver request cancelled.');
  err.cancelled = true;
  if (pendingExternalCancels.size > 0) {
    for (const cancelFn of pendingExternalCancels) {
      cancelFn(err);
    }
    pendingExternalCancels.clear();
  }
  // Ne pas détruire le worker s'il est inactif afin de préserver les caches chauds (BFS, OLL/PLL)
  if (pending.size === 0) return;
  resetAndTerminateWorker(err);
}

function runWithTimeoutAndCancel(promiseFactory, timeoutMs = WORKER_TIMEOUT_MS) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const cancel = (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      pendingExternalCancels.delete(cancel);
      reject(err);
    };
    const timer = setTimeout(() => {
      cancel(new Error('Délai dépassé lors du calcul de la solution.'));
    }, timeoutMs);
    pendingExternalCancels.add(cancel);

    Promise.resolve()
      .then(promiseFactory)
      .then((res) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        pendingExternalCancels.delete(cancel);
        resolve(res);
      })
      .catch((err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        pendingExternalCancels.delete(cancel);
        reject(err);
      });
  });
}

function getSolverWorker() {
  if (typeof Worker === 'undefined') return null;
  if (workerInstance) return workerInstance;

  try {
    workerInstance = new Worker(
      new URL('../../workers/cubeSolverWorker.js', import.meta.url),
      { type: 'module' }
    );
    workerInstance.addEventListener('message', (event) => {
      const data = event?.data || {};
      const entry = pending.get(data.id);
      if (!entry) return;
      clearTimeout(entry.timer);
      pending.delete(data.id);
      entry.resolve(data);
    });
    workerInstance.addEventListener('error', (err) => {
      resetAndTerminateWorker(new Error(err?.message || 'Erreur Web Worker solveur.'));
    });
    workerInstance.addEventListener('messageerror', () => {
      resetAndTerminateWorker(new Error('Erreur de désérialisation Web Worker solveur.'));
    });
  } catch {
    workerInstance = null;
  }

  return workerInstance;
}

async function callWorker(size, mode, stickers) {
  const worker = getSolverWorker();
  if (!worker) {
    // Fallback Node / Vitest sans Worker : import dynamique pour ne pas alourdir le bundle UI principal.
    const { runWorkerSolverTask } = await import('../../workers/cubeSolverWorker.js');
    return runWorkerSolverTask({ size, mode, stickers });
  }

  return new Promise((resolve, reject) => {
    const id = nextRequestId++;
    const timer = setTimeout(() => {
      pending.delete(id);
      resetAndTerminateWorker(new Error('Délai dépassé lors du calcul de la solution.'));
      reject(new Error('Délai dépassé lors du calcul de la solution.'));
    }, WORKER_TIMEOUT_MS);

    pending.set(id, { resolve, reject, timer });
    worker.postMessage({ id, size, mode, stickers });
  });
}

export async function solveCubeAsync({ size, mode = 'short', stickers }) {
  const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const validation = validateCubeStickers(size, stickers);
  if (!validation.valid) {
    const err = new Error('État du cube invalide.');
    err.validationErrors = validation.errors;
    throw err;
  }

  let stages = [];
  let allMoves = [];

  if (size === 2 && mode === 'short') {
    const res = await runWithTimeoutAndCancel(() => solve2x2Short(stickers));
    stages = res.stages;
    allMoves = res.allMoves;
  } else if (size === 3 && mode === 'short') {
    const res = await runWithTimeoutAndCancel(() => solve3x3Short(stickers));
    stages = res.stages;
    allMoves = res.allMoves;
  } else if ((size === 4 || size === 5) && mode === 'short') {
    const red = await callWorker(size, 'short', stickers);
    if (!red?.ok) {
      const err = new Error(red?.error || 'Erreur de réduction.');
      err.validationErrors = red?.validationErrors;
      throw err;
    }

    let kocRes = { stages: [], allMoves: [] };
    if (red.reduced3x3Facelets) {
      kocRes = await runWithTimeoutAndCancel(() => solve3x3Short(red.reduced3x3Facelets));
    }

    stages = [
      ...(red.stages || []),
      ...(kocRes.stages || []).filter((s) => s.moves && s.moves.length > 0)
    ];
    allMoves = stages.flatMap((s) => s.moves);
  } else {
    const res = await callWorker(size, mode, stickers);
    if (!res?.ok) {
      const err = new Error(res?.error || 'Erreur de résolution.');
      err.validationErrors = res?.validationErrors;
      throw err;
    }
    stages = res.stages || [];
    allMoves = res.allMoves || stages.flatMap((s) => s.moves);
  }

  // Vérification finale systématique sur simulateur NxN
  const checkState = applyMovesToStickers(stickers, size, allMoves);
  if (!isNxNSolved(checkState, size)) {
    throw new Error('La solution calculée ne résout pas complètement le cube.');
  }

  const durationMs = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - start);
  return {
    size,
    mode,
    stages,
    allMoves,
    totalMoves: allMoves.length,
    durationMs
  };
}
