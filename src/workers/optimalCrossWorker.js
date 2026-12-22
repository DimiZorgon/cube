// src/workers/optimalCrossWorker.js
// Web Worker dédié au calcul exact de la croix optimale Color-Neutral (6 faces) et X-Cross bornée.

import {
  solveOptimalCross,
  VALID_CROSS_FACES
} from '../utils/smartCube/optimalCrossSolver.js';

const MAX_SCRAMBLE_LENGTH = 512;

self.onmessage = (event) => {
  const { id, scramble, face = 'U', mode = 'cross', maxDepth } = event.data || {};
  try {
    if (typeof scramble !== 'string' || scramble.length > MAX_SCRAMBLE_LENGTH) {
      throw new Error('Mélange invalide ou trop long.');
    }
    const safeFace = face === 'all' || VALID_CROSS_FACES.includes(face) ? face : 'U';
    const safeMode = mode === 'xcross' ? 'xcross' : 'cross';
    const options = { mode: safeMode };
    if (Number.isInteger(maxDepth) && maxDepth >= 0) {
      options.maxDepth = maxDepth;
    }
    const result = solveOptimalCross(scramble, safeFace, options);
    self.postMessage({ id, result });
  } catch (err) {
    self.postMessage({ id, error: err?.message || 'Erreur lors du calcul de la croix optimale.' });
  }
};
