// src/utils/solver/cubingBridge.js
// Pont vers cubing/search (WASM Web Worker intégré) pour :
//   - 2x2 Optimal (<= 11 coups HTM)
//   - 3x3 Kociemba (<= 20 coups HTM)

import {
  isNxNSolved,
  applyMovesToStickers,
  parseMoveList,
  simplifyMoves
} from './cubeStateNxN.js';
import { extract2x2Data, extract3x3Data } from './cubeValidator.js';

const ROT_FACE_MAPS = Object.freeze({
  x: { U: 'B', B: 'D', D: 'F', F: 'U', R: 'R', L: 'L' },
  y: { F: 'L', L: 'B', B: 'R', R: 'F', U: 'U', D: 'D' },
  z: { U: 'R', R: 'D', D: 'L', L: 'U', F: 'F', B: 'B' }
});

function composeRotationMap(rotations) {
  // Retourne map : face dans repère tourné -> face dans repère initial.
  // Si x envoie F->U, alors un mouvement nommé 'U' après x correspond à la face initiale 'F'.
  let origOf = { U: 'U', D: 'D', R: 'R', L: 'L', F: 'F', B: 'B' };

  for (const rot of rotations) {
    const axis = rot[0];
    const mod = rot.slice(1);
    const turns = mod === '2' ? 2 : mod === "'" ? 3 : 1;
    const stepMap = ROT_FACE_MAPS[axis];
    if (!stepMap) continue;
    for (let t = 0; t < turns; t++) {
      // stepMap[oldFace] = newFace  =>  nextOrigOf[newFace] = origOf[oldFace]
      const next = {};
      for (const f of ['U', 'D', 'R', 'L', 'F', 'B']) {
        next[stepMap[f]] = origOf[f];
      }
      origOf = next;
    }
  }

  return origOf;
}

function unrotateMoves(moves, appliedRotations) {
  if (!appliedRotations || appliedRotations.length === 0) return moves;
  const origOf = composeRotationMap(appliedRotations);
  return moves.map((mv) => {
    const face = mv[0];
    const mod = mv.slice(1);
    const mapped = origOf[face] || face;
    return `${mapped}${mod}`;
  });
}

function normalizeCubingMoves(algStr) {
  return simplifyMoves(
    parseMoveList(algStr)
      .map((m) => m.replace(/2'/g, '2'))
      .filter((m) => /^[URFDLB]['2]?$/.test(m))
  );
}

export async function solve2x2Short(stickers24) {
  const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (isNxNSolved(stickers24, 2)) {
    return {
      stages: [{ key: 'optimal', label: 'Optimal', labelKey: 'solver.stage.optimal', phase: 'optimal', moves: [] }],
      allMoves: [],
      totalMoves: 0,
      durationMs: 0
    };
  }

  const data = extract2x2Data(stickers24);
  if (!data) {
    throw new Error('État 2x2 invalide : coin DBL introuvable.');
  }

  const [{ cube2x2x2 }, { experimentalSolve2x2x2 }, { KPattern }] = await Promise.all([
    import('cubing/puzzles'),
    import('cubing/search'),
    import('cubing/kpuzzle')
  ]);

  const kpuzzle = await cube2x2x2.kpuzzle();
  const pattern = new KPattern(kpuzzle, {
    CORNERS: {
      pieces: data.cornersPerm,
      orientation: data.cornersOri
    }
  });

  const solution = await experimentalSolve2x2x2(pattern);
  const orientedMoves = normalizeCubingMoves(solution.toString());
  const moves = simplifyMoves(unrotateMoves(orientedMoves, data.appliedRotations));

  const check = applyMovesToStickers(stickers24, 2, moves);
  if (!isNxNSolved(check, 2)) {
    throw new Error('Échec de vérification de la solution 2x2 optimale.');
  }

  const durationMs = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - start);
  return {
    stages: [{
      key: 'optimal',
      label: 'Optimal',
      labelKey: 'solver.stage.optimal',
      phase: 'optimal',
      moves
    }],
    allMoves: moves,
    totalMoves: moves.length,
    durationMs
  };
}

export async function solve3x3Short(facelets54) {
  const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const arr = Array.isArray(facelets54) ? facelets54 : String(facelets54).split('');

  if (isNxNSolved(arr, 3)) {
    return {
      stages: [{ key: 'kociemba', label: 'Kociemba', labelKey: 'solver.stage.kociemba', phase: 'kociemba', moves: [] }],
      allMoves: [],
      totalMoves: 0,
      durationMs: 0
    };
  }

  const data = extract3x3Data(arr);
  if (data.error) {
    throw new Error(`État 3x3 invalide (${data.error}).`);
  }

  const [{ cube3x3x3 }, { experimentalSolve3x3x3IgnoringCenters }, { KPattern }] = await Promise.all([
    import('cubing/puzzles'),
    import('cubing/search'),
    import('cubing/kpuzzle')
  ]);

  const kpuzzle = await cube3x3x3.kpuzzle();
  const pattern = new KPattern(kpuzzle, {
    EDGES: {
      pieces: data.edgesPerm,
      orientation: data.edgesOri
    },
    CORNERS: {
      pieces: data.cornersPerm,
      orientation: data.cornersOri
    },
    CENTERS: {
      pieces: [0, 1, 2, 3, 4, 5],
      orientation: [0, 0, 0, 0, 0, 0],
      orientationMod: [1, 1, 1, 1, 1, 1]
    }
  });

  const solution = await experimentalSolve3x3x3IgnoringCenters(pattern);
  const moves = normalizeCubingMoves(solution.toString());

  const check = applyMovesToStickers(arr, 3, moves);
  if (!isNxNSolved(check, 3)) {
    throw new Error('Échec de vérification de la solution 3x3 Kociemba.');
  }

  const durationMs = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - start);
  return {
    stages: [{
      key: 'kociemba',
      label: 'Kociemba',
      labelKey: 'solver.stage.kociemba',
      phase: 'kociemba',
      moves
    }],
    allMoves: moves,
    totalMoves: moves.length,
    durationMs
  };
}
