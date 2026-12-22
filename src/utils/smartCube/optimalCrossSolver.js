// src/utils/smartCube/optimalCrossSolver.js
// Solveur exact BFS de croix optimale Color-Neutral (6 faces U/D/F/B/R/L, <= 8 coups HTM)
// et solveur X-Cross borné (<= 9 HTM, 4 slots F2L sur la face choisie ou en Color-Neutral).

import { CubeStateSimulator, SOLVED_FACELETS } from '../cubeMath.js';
import { VALID_CROSS_FACES } from './solvePhaseDetector.js';

export { VALID_CROSS_FACES };
export const X_CROSS_MAX_DEPTH = 9;
export const CN_TIEBREAK_ORDER = Object.freeze(['U', 'D', 'F', 'R', 'B', 'L']);

const XCROSS_TIME_BUDGET_MS = 9500;
const NODE_TIME_CHECK_MASK = 4095;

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

// Les 8 coins en ordre droitier (s0 = facette U/D, puis sens horaire vu de l'extérieur)
const ALL_CORNERS = Object.freeze([
  [8, 20, 9],   // 0: UFR (U, F, R)
  [6, 38, 18],  // 1: UFL (U, L, F)
  [2, 11, 45],  // 2: UBR (U, R, B)
  [0, 47, 36],  // 3: UBL (U, B, L)
  [29, 15, 26], // 4: DFR (D, R, F)
  [27, 24, 44], // 5: DFL (D, F, L)
  [35, 51, 17], // 6: DBR (D, B, R)
  [33, 42, 53]  // 7: DBL (D, L, B)
]);

const U_SLOTS = Object.freeze([
  { name: 'FR', cornerIdx: 0, edgeIdx: 9 },
  { name: 'FL', cornerIdx: 1, edgeIdx: 8 },
  { name: 'BR', cornerIdx: 2, edgeIdx: 10 },
  { name: 'BL', cornerIdx: 3, edgeIdx: 11 }
]);

const MOVES = Object.freeze([
  'U', "U'", 'U2',
  'D', "D'", 'D2',
  'R', "R'", 'R2',
  'L', "L'", 'L2',
  'F', "F'", 'F2',
  'B', "B'", 'B2'
]);

const MOVE_FACE = MOVES.map((m) => m[0]);
const MOVE_MOD = MOVES.map((m) => m.slice(1));
const MOVE_FACE_GROUP = MOVES.map((_, i) => Math.floor(i / 3));

const CANONICAL_CENTER_POSES = Object.freeze([
  { face: 'U', idx: 4 },
  { face: 'R', idx: 13 },
  { face: 'F', idx: 22 },
  { face: 'D', idx: 31 },
  { face: 'L', idx: 40 },
  { face: 'B', idx: 49 }
]);

const U_CROSS_SIDE_COLORS = Object.freeze(['F', 'R', 'B', 'L']);
const U_CROSS_SOLVED_EDGES = Object.freeze([0, 1, 2, 3]);

// Rotation SO(3) amenant la face cible en position U
const ROT_TO_U = Object.freeze({
  U: [],
  D: ['z2'],
  F: ['x'],
  B: ["x'"],
  R: ["z'"],
  L: ['z']
});

// Réorientation des mouvements du repère U-tourné vers le repère d'origine
const REORIENT_FACE_FROM_U = Object.freeze({
  U: { U: 'U', R: 'R', F: 'F', D: 'D', L: 'L', B: 'B' },
  D: { U: 'D', R: 'L', F: 'F', D: 'U', L: 'R', B: 'B' },
  F: { U: 'F', R: 'R', F: 'D', D: 'B', L: 'L', B: 'U' },
  B: { U: 'B', R: 'R', F: 'U', D: 'F', L: 'L', B: 'D' },
  R: { U: 'R', R: 'D', F: 'F', D: 'L', L: 'U', B: 'B' },
  L: { U: 'L', R: 'U', F: 'F', D: 'R', L: 'D', B: 'B' }
});

const FACE_ORDER_RANK = Object.freeze({ U: 0, D: 1, F: 2, B: 3, R: 4, L: 5 });

function canonicalSlotLabel(faceA, faceB) {
  return FACE_ORDER_RANK[faceA] <= FACE_ORDER_RANK[faceB]
    ? `${faceA}${faceB}`
    : `${faceB}${faceA}`;
}

const REORIENT_SLOT_FROM_U = Object.freeze(
  Object.fromEntries(
    VALID_CROSS_FACES.map((face) => {
      const faceMap = REORIENT_FACE_FROM_U[face];
      const slotMap = {};
      for (const slot of U_SLOTS) {
        slotMap[slot.name] = canonicalSlotLabel(faceMap[slot.name[0]], faceMap[slot.name[1]]);
      }
      return [face, Object.freeze(slotMap)];
    })
  )
);

const STATE_SPACE = 24 * 24 * 24 * 24; // 331 776
const SLOT_SPACE = 24 * 24; // 576

let cachedEdgeTrans = null;
let cachedCornerTrans = null;
let cachedUDistTable = null;
let cachedSlotDistTables = null;

function buildEdgeTransitionTable() {
  if (cachedEdgeTrans) return cachedEdgeTrans;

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

function buildCornerTransitionTable() {
  if (cachedCornerTrans) return cachedCornerTrans;

  const trans = Array.from({ length: MOVES.length }, () => new Uint8Array(24));

  for (let mIdx = 0; mIdx < MOVES.length; mIdx++) {
    const move = MOVES[mIdx];
    for (let c = 0; c < 8; c++) {
      for (let ori = 0; ori < 3; ori++) {
        const arr = new Array(54).fill('X');
        const [s0, s1, s2] = ALL_CORNERS[c];
        if (ori === 0) {
          arr[s0] = 'A';
          arr[s1] = 'B';
          arr[s2] = 'C';
        } else if (ori === 1) {
          arr[s0] = 'C';
          arr[s1] = 'A';
          arr[s2] = 'B';
        } else {
          arr[s0] = 'B';
          arr[s1] = 'C';
          arr[s2] = 'A';
        }

        const sim = new CubeStateSimulator(arr.join(''));
        sim.applyMove(move);
        const after = sim.getFaceletString();

        for (let nc = 0; nc < 8; nc++) {
          const [n0, n1, n2] = ALL_CORNERS[nc];
          const a = after[n0];
          const b = after[n1];
          const d = after[n2];
          if (a === 'A' && b === 'B' && d === 'C') {
            trans[mIdx][c * 3 + ori] = nc * 3;
            break;
          }
          if (a === 'C' && b === 'A' && d === 'B') {
            trans[mIdx][c * 3 + ori] = nc * 3 + 1;
            break;
          }
          if (a === 'B' && b === 'C' && d === 'A') {
            trans[mIdx][c * 3 + ori] = nc * 3 + 2;
            break;
          }
        }
      }
    }
  }

  cachedCornerTrans = trans;
  return trans;
}

function encode4(e0, e1, e2, e3) {
  return ((e0 * 24 + e1) * 24 + e2) * 24 + e3;
}

function getUCrossDistanceTable() {
  if (cachedUDistTable) return cachedUDistTable;

  const trans = buildEdgeTransitionTable();
  const dist = new Uint8Array(STATE_SPACE);
  dist.fill(255);

  const [s0, s1, s2, s3] = U_CROSS_SOLVED_EDGES;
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

  cachedUDistTable = dist;
  return dist;
}

function getSlotDistanceTables() {
  if (cachedSlotDistTables) return cachedSlotDistTables;

  const edgeTrans = buildEdgeTransitionTable();
  const cornerTrans = buildCornerTransitionTable();

  cachedSlotDistTables = U_SLOTS.map(({ cornerIdx, edgeIdx }) => {
    const dist = new Uint8Array(SLOT_SPACE);
    dist.fill(255);
    const start = (cornerIdx * 3) * 24 + (edgeIdx * 2);
    dist[start] = 0;

    const queue = new Int16Array(SLOT_SPACE);
    let head = 0;
    let tail = 0;
    queue[tail++] = start;

    while (head < tail) {
      const idx = queue[head++];
      const nextDist = dist[idx] + 1;
      const e = idx % 24;
      const c = (idx - e) / 24;

      for (let m = 0; m < MOVES.length; m++) {
        const nc = cornerTrans[m][c];
        const ne = edgeTrans[m][e];
        const nextIdx = nc * 24 + ne;
        if (dist[nextIdx] === 255) {
          dist[nextIdx] = nextDist;
          queue[tail++] = nextIdx;
        }
      }
    }

    return dist;
  });

  return cachedSlotDistTables;
}

function resolveInputFacelets(scrambleOrFacelets) {
  const input = typeof scrambleOrFacelets === 'string' ? scrambleOrFacelets.trim() : '';
  if (input.length === 54 && /^[URFDLB]{54}$/.test(input)) {
    return input;
  }
  const sim = new CubeStateSimulator(SOLVED_FACELETS);
  if (input) sim.applyMoves(input);
  return sim.getFaceletString();
}

function rotateAndCanonicalizeToU(facelets, targetFace) {
  const sim = new CubeStateSimulator(facelets);
  const rotMoves = ROT_TO_U[targetFace];
  if (rotMoves.length > 0) {
    sim.applyMoves(rotMoves);
  }
  const rotFacelets = sim.getFaceletString();

  const charToCanonical = Object.create(null);
  for (const { face, idx } of CANONICAL_CENTER_POSES) {
    charToCanonical[rotFacelets[idx]] = face;
  }

  let canonical = '';
  for (let i = 0; i < 54; i++) {
    const mapped = charToCanonical[rotFacelets[i]];
    if (!mapped) {
      throw new Error(`État du cube invalide pour la face ${targetFace}.`);
    }
    canonical += mapped;
  }
  return canonical;
}

function readUCrossEdges(canonFacelets) {
  const edgeStates = [];
  for (const sideColor of U_CROSS_SIDE_COLORS) {
    let found = -1;
    for (let s = 0; s < 12; s++) {
      const [a, b] = ALL_EDGES[s];
      const ca = canonFacelets[a];
      const cb = canonFacelets[b];
      if (ca === 'U' && cb === sideColor) {
        found = s * 2;
        break;
      }
      if (ca === sideColor && cb === 'U') {
        found = s * 2 + 1;
        break;
      }
    }
    if (found === -1) {
      throw new Error(`Impossible de localiser l'arête de croix (U-${sideColor}).`);
    }
    edgeStates.push(found);
  }
  return edgeStates;
}

function readUSlotPieces(canonFacelets, slot) {
  // Canonical colors expected at slot corner positions in solved state
  const [c0, c1, c2] = ALL_CORNERS[slot.cornerIdx].map((idx) => SOLVED_FACELETS[idx]);

  let cornerState = -1;
  for (let c = 0; c < 8; c++) {
    const [s0, s1, s2] = ALL_CORNERS[c];
    const f0 = canonFacelets[s0];
    const f1 = canonFacelets[s1];
    const f2 = canonFacelets[s2];
    if (f0 === c0 && f1 === c1 && f2 === c2) {
      cornerState = c * 3;
      break;
    }
    if (f0 === c2 && f1 === c0 && f2 === c1) {
      cornerState = c * 3 + 1;
      break;
    }
    if (f0 === c1 && f1 === c2 && f2 === c0) {
      cornerState = c * 3 + 2;
      break;
    }
  }
  if (cornerState === -1) {
    throw new Error(`Impossible de localiser le coin F2L (${slot.name}).`);
  }

  const [es0, es1] = ALL_EDGES[slot.edgeIdx];
  const eColor0 = SOLVED_FACELETS[es0];
  const eColor1 = SOLVED_FACELETS[es1];

  let edgeState = -1;
  for (let s = 0; s < 12; s++) {
    const [a, b] = ALL_EDGES[s];
    const ca = canonFacelets[a];
    const cb = canonFacelets[b];
    if (ca === eColor0 && cb === eColor1) {
      edgeState = s * 2;
      break;
    }
    if (ca === eColor1 && cb === eColor0) {
      edgeState = s * 2 + 1;
      break;
    }
  }
  if (edgeState === -1) {
    throw new Error(`Impossible de localiser l'arête F2L (${slot.name}).`);
  }

  return { cornerState, edgeState };
}

function reorientMovesFromU(uMoves, targetFace) {
  if (targetFace === 'U') return uMoves;
  const faceMap = REORIENT_FACE_FROM_U[targetFace];
  return uMoves.map((m) => `${faceMap[m[0]]}${m.slice(1)}`);
}

function solveUCrossFromCanonical(canonFacelets) {
  const dist = getUCrossDistanceTable();
  const trans = buildEdgeTransitionTable();
  let [e0, e1, e2, e3] = readUCrossEdges(canonFacelets);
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

  return solution;
}

function solveUXCrossSlot(canonFacelets, slotIdx, maxDepth, deadlineMs) {
  const slot = U_SLOTS[slotIdx];
  const crossDist = getUCrossDistanceTable();
  const slotDist = getSlotDistanceTables()[slotIdx];
  const edgeTrans = buildEdgeTransitionTable();
  const cornerTrans = buildCornerTransitionTable();

  const [e0, e1, e2, e3] = readUCrossEdges(canonFacelets);
  const { cornerState, edgeState } = readUSlotPieces(canonFacelets, slot);

  const goalC = slot.cornerIdx * 3;
  const goalE = slot.edgeIdx * 2;

  const h0 = Math.max(
    crossDist[encode4(e0, e1, e2, e3)],
    slotDist[cornerState * 24 + edgeState]
  );

  if (h0 > maxDepth) {
    return { found: false, moves: [], timedOut: false };
  }
  if (h0 === 0 && e0 === 0 && e1 === 2 && e2 === 4 && e3 === 6 && cornerState === goalC && edgeState === goalE) {
    return { found: true, moves: [], timedOut: false };
  }

  const path = new Int8Array(maxDepth + 1);
  let nodeCounter = 0;
  let timedOut = false;

  function dfs(ce0, ce1, ce2, ce3, cc, ce, g, limit, lastGroup) {
    if ((++nodeCounter & NODE_TIME_CHECK_MASK) === 0 && Date.now() >= deadlineMs) {
      timedOut = true;
      return false;
    }

    const h = Math.max(
      crossDist[encode4(ce0, ce1, ce2, ce3)],
      slotDist[cc * 24 + ce]
    );
    if (g + h > limit) return false;
    if (h === 0) return true;

    for (let m = 0; m < MOVES.length; m++) {
      const fg = MOVE_FACE_GROUP[m];
      if (fg === lastGroup) continue;
      if ((fg ^ 1) === lastGroup && fg < lastGroup) continue;

      const eRow = edgeTrans[m];
      const ne0 = eRow[ce0];
      const ne1 = eRow[ce1];
      const ne2 = eRow[ce2];
      const ne3 = eRow[ce3];
      const nc = cornerTrans[m][cc];
      const ne = eRow[ce];

      path[g] = m;
      if (dfs(ne0, ne1, ne2, ne3, nc, ne, g + 1, limit, fg)) {
        return true;
      }
      if (timedOut) return false;
    }
    return false;
  }

  for (let limit = h0; limit <= maxDepth; limit++) {
    if (Date.now() >= deadlineMs) {
      timedOut = true;
      break;
    }
    if (dfs(e0, e1, e2, e3, cornerState, edgeState, 0, limit, -1)) {
      const moves = [];
      for (let i = 0; i < limit; i++) {
        const mIdx = path[i];
        moves.push(`${MOVE_FACE[mIdx]}${MOVE_MOD[mIdx]}`);
      }
      return { found: true, moves, timedOut: false };
    }
    if (timedOut) break;
  }

  return { found: false, moves: [], timedOut };
}

function solveCrossForSingleFace(facelets, targetFace) {
  const canon = rotateAndCanonicalizeToU(facelets, targetFace);
  const uMoves = solveUCrossFromCanonical(canon);
  const moves = reorientMovesFromU(uMoves, targetFace);
  return {
    moves,
    moveCount: moves.length,
    face: targetFace
  };
}

function solveXCrossForSingleFace(facelets, targetFace, maxDepth, deadlineMs) {
  const canon = rotateAndCanonicalizeToU(facelets, targetFace);
  const bySlot = {};
  let best = null;
  let searchLimit = maxDepth;

  for (let slotIdx = 0; slotIdx < U_SLOTS.length; slotIdx++) {
    const rotSlotName = U_SLOTS[slotIdx].name;
    const physicalSlot = REORIENT_SLOT_FROM_U[targetFace][rotSlotName];

    if (Date.now() >= deadlineMs) {
      bySlot[physicalSlot] = {
        slot: physicalSlot,
        found: false,
        moves: [],
        moveCount: null
      };
      continue;
    }

    const res = solveUXCrossSlot(canon, slotIdx, searchLimit, deadlineMs);
    if (res.found) {
      const moves = reorientMovesFromU(res.moves, targetFace);
      const entry = {
        slot: physicalSlot,
        found: true,
        moves,
        moveCount: moves.length
      };
      bySlot[physicalSlot] = entry;
      if (!best || entry.moveCount < best.moveCount) {
        best = entry;
        searchLimit = Math.min(searchLimit, entry.moveCount - 1);
      }
    } else {
      bySlot[physicalSlot] = {
        slot: physicalSlot,
        found: false,
        moves: [],
        moveCount: null
      };
    }
  }

  return {
    mode: 'xcross',
    found: Boolean(best),
    face: targetFace,
    slot: best ? best.slot : null,
    moves: best ? best.moves : [],
    moveCount: best ? best.moveCount : null,
    maxDepth,
    bySlot
  };
}

/**
 * Résout exactement la croix optimale (face unique parmi U/D/F/B/R/L ou 'all' Color-Neutral)
 * ou la X-Cross bornée (options.mode === 'xcross', <= 9 HTM).
 */
export function solveOptimalCross(scrambleOrFacelets, face = 'U', options = {}) {
  const mode = options?.mode === 'xcross' ? 'xcross' : 'cross';
  const maxDepth = Number.isInteger(options?.maxDepth) && options.maxDepth >= 0
    ? Math.min(X_CROSS_MAX_DEPTH, options.maxDepth)
    : X_CROSS_MAX_DEPTH;
  const timeBudgetMs = Number.isFinite(options?.timeBudgetMs) && options.timeBudgetMs > 0
    ? options.timeBudgetMs
    : XCROSS_TIME_BUDGET_MS;

  const facelets = resolveInputFacelets(scrambleOrFacelets);

  if (face === 'all') {
    if (mode === 'cross') {
      const byFace = {};
      let best = null;
      for (const candidateFace of CN_TIEBREAK_ORDER) {
        const res = solveCrossForSingleFace(facelets, candidateFace);
        byFace[candidateFace] = res;
        if (!best || res.moveCount < best.moveCount) {
          best = res;
        }
      }
      return {
        face: best.face,
        moves: best.moves,
        moveCount: best.moveCount,
        byFace
      };
    }

    const deadlineMs = Date.now() + timeBudgetMs;
    const byFace = {};
    let best = null;
    let searchLimit = maxDepth;

    for (const candidateFace of CN_TIEBREAK_ORDER) {
      if (searchLimit < 0 || Date.now() >= deadlineMs) {
        byFace[candidateFace] = {
          face: candidateFace,
          found: false,
          slot: null,
          moves: [],
          moveCount: null
        };
        continue;
      }

      const res = solveXCrossForSingleFace(facelets, candidateFace, searchLimit, deadlineMs);
      byFace[candidateFace] = {
        face: candidateFace,
        found: res.found,
        slot: res.slot,
        moves: res.moves,
        moveCount: res.moveCount
      };
      if (res.found && (!best || res.moveCount < best.moveCount)) {
        best = res;
        searchLimit = Math.min(searchLimit, res.moveCount - 1);
      }
    }

    return {
      mode: 'xcross',
      found: Boolean(best),
      face: best ? best.face : null,
      slot: best ? best.slot : null,
      moves: best ? best.moves : [],
      moveCount: best ? best.moveCount : null,
      maxDepth,
      byFace
    };
  }

  const targetFace = VALID_CROSS_FACES.includes(face) ? face : 'U';
  if (mode === 'xcross') {
    const deadlineMs = Date.now() + timeBudgetMs;
    return solveXCrossForSingleFace(facelets, targetFace, maxDepth, deadlineMs);
  }

  return solveCrossForSingleFace(facelets, targetFace);
}
