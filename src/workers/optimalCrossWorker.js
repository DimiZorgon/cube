// src/workers/optimalCrossWorker.js
// Web Worker dédié au calcul exact de la croix blanche optimale (non bloquant pour l'UI).

import { solveOptimalCross } from '../utils/smartCube/optimalCrossSolver.js';

self.onmessage = (event) => {
  const { id, scramble, face = 'U' } = event.data || {};
  try {
    const result = solveOptimalCross(scramble, face);
    self.postMessage({ id, result });
  } catch (err) {
    self.postMessage({ id, error: err?.message || 'Erreur lors du calcul de la croix optimale.' });
  }
};
