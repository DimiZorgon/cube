// src/workers/optimalCrossWorker.js
// Web Worker dédié au calcul exact de la croix blanche optimale (non bloquant pour l'UI).

import { solveOptimalCross } from '../utils/smartCube/optimalCrossSolver.js';

const MAX_SCRAMBLE_LENGTH = 512;

self.onmessage = (event) => {
  const { id, scramble, face = 'U' } = event.data || {};
  try {
    if (typeof scramble !== 'string' || scramble.length > MAX_SCRAMBLE_LENGTH) {
      throw new Error('Mélange invalide ou trop long.');
    }
    const safeFace = face === 'D' ? 'D' : 'U';
    const result = solveOptimalCross(scramble, safeFace);
    self.postMessage({ id, result });
  } catch (err) {
    self.postMessage({ id, error: err?.message || 'Erreur lors du calcul de la croix optimale.' });
  }
};
