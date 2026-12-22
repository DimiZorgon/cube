// src/utils/smartCube/optimalCrossSolver.js
// Solveur exact BFS de croix blanche optimale (<= 8 coups HTM).
// Par défaut face = 'U' (Blanc en haut, convention CubeStateSimulator). Supporte aussi face = 'D'.

import { CubeStateSimulator, SOLVED_FACELETS } from '../cubeMath.js';

const ALL_EDGES = Object.freeze([
  [7, 19],  // 0: UF
  [5, 10],  // 1: UR
  [1, 46],  // 2: UB
  [3, 37],  // 3: UL
  [28, 25], // 4: DF
  [32, 16], // 5: DR
  [34, 52], // 6: DB
  [30, 43], // 7: DL
  [21, 41], // 8: FL
  [23, 12], // 9: FR
  [48, 14], // 10: BR
  [50, 39]  // 11: BL
]);

const MOVES = Object.freeze([
  'U', "U'", 'U2',
  'D', "D'", 'D2',
  'R', "R'", 'R2',
  'L', "L'", 'L2',
  'F', "F'", 'F2',
  'B', "B'", 'B2'
]);

const MOVE_FACE_GROUP = MOVES.map((_, i) => Math.floor(i / 3));

const TARGET_SPECS = Object.freeze({
  U: {
    targetColor: 'U',
    sideColors: ['F', 'R', 'B', 'L'],
    solvedSlots: [0, 1, 2, 3]
  },
  D: {
    targetColor: 'D',
    sideColors: ['F', 'R', 'B', 'L'],
    solvedSlots: [4, 5, 6, 7]
  }
});

const STATE_SPACE = 24 * 24 * 24 * 24; // 331 776

let cachedEdgeTrans = null;
const cachedDistTables = new Map();

function buildEdgeTransitionTable() {
  if (cachedEdgeTrans) return cachedEdgeTrans;

  // Pré-calcule comment chaque mouvement HTM déplace chacun des 24 états (slot * 2 + ori)
  const trans = Array.from({ length: MOVES.length }, () => new Uint8Array(24));

  for (let mIdx = 0; mIdx < MOVES.length; mIdx++) {
    const move = MOVES[mIdx];
    for (let s = 0; s < 12; s++) {
      for (let ori = 0; ori < 2; ori++) {
        const arr = new Array(54).fill('X');
        const [a, b] = ALL_EDGES[s];
        arr[a] = ori === 0 ? 'A' : 'B';
        arr[b] = ori === 0 ? 'B' : 'A';

        const sim = new CubeStateSimulator(arr.join(''));
        sim.applyMove(move);
        const after = sim.getFaceletString();

        for (let ns = 0; ns < 12; ns++) {
          const [na, nb] = ALL_EDGES[ns];
          if (after[na] === 'A' && after[nb] === 'B') {
            trans[mIdx][s * 2 + ori] = ns * 2;
            break;
          }
          if (after[na] === 'B' && after[nb] === 'A') {
            trans[mIdx][s * 2 + ori] = ns * 2 + 1;
            break;
          }
        }
      }
    }
  }

  cachedEdgeTrans = trans;
  return trans;
}

function encode4(e0, e1, e2, e3) {
  return ((e0 * 24 + e1) * 24 + e2) * 24 + e3;
}

function getDistanceTable(face = 'U') {
  const key = face === 'D' ? 'D' : 'U';
  if (cachedDistTables.has(key)) return cachedDistTables.get(key);

  const spec = TARGET_SPECS[key];
  const trans = buildEdgeTransitionTable();
  const dist = new Uint8Array(STATE_SPACE);
  dist.fill(255);

  const [s0, s1, s2, s3] = spec.solvedSlots;
  const start = encode4(s0 * 2, s1 * 2, s2 * 2, s3 * 2);
  dist[start] = 0;

  const queue = new Int32Array(STATE_SPACE);
  let head = 0;
  let tail = 0;
  queue[tail++] = start;

  while (head < tail) {
    const idx = queue[head++];
    const nextDist = dist[idx] + 1;

    const e3 = idx % 24;
    let rem = (idx - e3) / 24;
    const e2 = rem % 24;
    rem = (rem - e2) / 24;
    const e1 = rem % 24;
    const e0 = (rem - e1) / 24;

    for (let m = 0; m < MOVES.length; m++) {
      const row = trans[m];
      const nextIdx = encode4(row[e0], row[e1], row[e2], row[e3]);
      if (dist[nextIdx] === 255) {
        dist[nextIdx] = nextDist;
        queue[tail++] = nextIdx;
      }
    }
  }

  cachedDistTables.set(key, dist);
  return dist;
}

function readCrossEdges(facelets, face = 'U') {
  const spec = TARGET_SPECS[face === 'D' ? 'D' : 'U'];
  const edgeStates = [];

  for (const sideColor of spec.sideColors) {
    let found = -1;
    for (let s = 0; s < 12; s++) {
      const [a, b] = ALL_EDGES[s];
      const ca = facelets[a];
      const cb = facelets[b];
      if (ca === spec.targetColor && cb === sideColor) {
        found = s * 2;
        break;
      }
      if (ca === sideColor && cb === spec.targetColor) {
        found = s * 2 + 1;
        break;
      }
    }
    if (found === -1) {
      throw new Error(`Impossible de localiser l'arête de croix (${spec.targetColor}-${sideColor}).`);
    }
    edgeStates.push(found);
  }

  return edgeStates;
}

/**
 * Résout exactement la croix (blanche sur `face = 'U'` par défaut, ou `'D'`)
 * à partir d'un scramble ou d'une chaîne 54 facettes.
 */
export function solveOptimalCross(scrambleOrFacelets, face = 'U') {
  const targetFace = face === 'D' ? 'D' : 'U';
  const input = typeof scrambleOrFacelets === 'string' ? scrambleOrFacelets.trim() : '';

  let facelets;
  if (input.length === 54 && /^[URFDLB]{54}$/.test(input)) {
    facelets = input;
  } else {
    const sim = new CubeStateSimulator(SOLVED_FACELETS);
    if (input) sim.applyMoves(input);
    facelets = sim.getFaceletString();
  }

  const dist = getDistanceTable(targetFace);
  const trans = buildEdgeTransitionTable();
  let [e0, e1, e2, e3] = readCrossEdges(facelets, targetFace);
  let curDist = dist[encode4(e0, e1, e2, e3)];

  if (curDist === 255) {
    throw new Error('État de croix invalide ou non résoluble.');
  }

  const solution = [];
  let lastFaceGroup = -1;

  while (curDist > 0) {
    let advanced = false;
    for (let m = 0; m < MOVES.length; m++) {
      if (MOVE_FACE_GROUP[m] === lastFaceGroup) continue;
      const row = trans[m];
      const n0 = row[e0];
      const n1 = row[e1];
      const n2 = row[e2];
      const n3 = row[e3];
      const nd = dist[encode4(n0, n1, n2, n3)];
      if (nd === curDist - 1) {
        solution.push(MOVES[m]);
        e0 = n0;
        e1 = n1;
        e2 = n2;
        e3 = n3;
        curDist = nd;
        lastFaceGroup = MOVE_FACE_GROUP[m];
        advanced = true;
        break;
      }
    }
    if (!advanced) break;
  }

  return {
    moves: solution,
    moveCount: solution.length,
    face: targetFace
  };
}
