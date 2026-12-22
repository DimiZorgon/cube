// src/workers/cubeSolverWorker.js
// Web Worker dédié aux solveurs non-WASM :
//   - 2x2 Pédagogique (Ortega)
//   - 3x3 Pédagogique (CFOP)
//   - 4x4 Réduction (court jusqu'au 3x3 réduit, ou pédagogique + CFOP)
//   - 5x5 Réduction (court jusqu'au 3x3 réduit, ou pédagogique + CFOP)

import { validateCubeStickers } from '../utils/solver/cubeValidator.js';
import { solve2x2Ortega } from '../utils/solver/solver2x2.js';
import { solve3x3Cfop } from '../utils/solver/solver3x3.js';
import { solve4x4Reduction } from '../utils/solver/solver4x4.js';
import { solve5x5Reduction } from '../utils/solver/solver5x5.js';

export function runWorkerSolverTask({ size, mode, stickers }) {
  const validation = validateCubeStickers(size, stickers);
  if (!validation.valid) {
    return {
      ok: false,
      error: 'État du cube invalide.',
      validationErrors: validation.errors
    };
  }

  if (size === 2 && mode === 'pedagogical') {
    const res = solve2x2Ortega(stickers);
    return { ok: true, ...res };
  }

  if (size === 3 && mode === 'pedagogical') {
    const res = solve3x3Cfop(stickers.join(''));
    return { ok: true, ...res };
  }

  if (size === 4) {
    const res = solve4x4Reduction(stickers, { mode });
    return { ok: true, ...res };
  }

  if (size === 5) {
    const res = solve5x5Reduction(stickers, { mode });
    return { ok: true, ...res };
  }

  return {
    ok: false,
    error: `Combinaison solveur non gérée dans le worker (${size}x${size}, ${mode}).`
  };
}

if (typeof self !== 'undefined' && typeof self.addEventListener === 'function' && typeof window === 'undefined') {
  self.addEventListener('message', (event) => {
    const payload = event?.data || {};
    const { id, size, mode, stickers } = payload;

    try {
      const result = runWorkerSolverTask({ size, mode, stickers });
      self.postMessage({ id, ...result });
    } catch (err) {
      self.postMessage({
        id,
        ok: false,
        error: err?.message || 'Erreur interne du solveur.'
      });
    }
  });
}
