// src/utils/solver/nxnReductionHelpers.js
// Helpers partagés de conjugaison, réduction de centres par commutateurs purs
// et appariement d'arêtes par échange pur de 2 ailes pour 4x4 et 5x5.

import {
  FACES,
  FACE_TO_INDEX,
  OPPOSITE_FACE,
  stickerIndex,
  applyMovesToStickers,
  parseMoveList,
  simplifyMoves
} from './cubeStateNxN.js';

// Conjugaison exacte d'un mouvement par une rotation de repère.
const ROT_STEP = Object.freeze({
  x: { U: 'B', B: 'D', D: 'F', F: 'U', R: 'R', L: 'L' },
  y: { F: 'L', L: 'B', B: 'R', R: 'F', U: 'U', D: 'D' },
  z: { U: 'R', R: 'D', D: 'L', L: 'U', F: 'F', B: 'B' }
});

function buildRotMap(rotSeq) {
  // ret[virtualFace] = physicalFace
  let map = { U: 'U', D: 'D', R: 'R', L: 'L', F: 'F', B: 'B' };
  for (const rot of rotSeq) {
    const axis = rot[0];
    const mod = rot.slice(1);
    const turns = mod === '2' ? 2 : mod === "'" ? 3 : 1;
    const step = ROT_STEP[axis];
    if (!step) continue;
    for (let t = 0; t < turns; t++) {
      const next = {};
      for (const f of FACES) next[step[f]] = map[f];
      map = next;
    }
  }
  return map;
}

const ALL_24_ROT_SEQS = (() => {
  const seen = new Set();
  const list = [];
  const xs = ['', 'x', 'x2', "x'"];
  const ys = ['', 'y', 'y2', "y'"];
  const zs = ['', 'z', 'z2', "z'"];
  for (const rx of xs) {
    for (const ry of ys) {
      for (const rz of zs) {
        const seq = [rx, ry, rz].filter(Boolean);
        const m = buildRotMap(seq);
        const key = FACES.map((f) => m[f]).join('');
        if (!seen.has(key)) {
          seen.add(key);
          list.push({ seq, map: m });
        }
      }
    }
  }
  return list;
})();

export function mapMovesByRotMap(moves, rotMap) {
  return moves.map((mv) => {
    const m = mv.match(/^(2|3)?([URFDLB])(w)?(['2]?)$/);
    if (!m) return mv;
    const [, prefix = '', face, wide = '', mod = ''] = m;
    const mappedFace = rotMap[face] || face;
    return `${prefix}${mappedFace}${wide}${mod}`;
  });
}

function findRotMapSending(virtTarget, physTarget, virtSource, physSource) {
  for (const entry of ALL_24_ROT_SEQS) {
    if (entry.map[virtTarget] === physTarget && entry.map[virtSource] === physSource) {
      return entry.map;
    }
  }
  return null;
}

function isFaceOrbitSolved(stickers, size, faceChar, coords, targetColor) {
  const fi = FACE_TO_INDEX[faceChar];
  return coords.every(([r, c]) => stickers[stickerIndex(size, fi, r, c)] === targetColor);
}

/**
 * Résout une orbite de centres (4x4 tous centres, 5x5 X-centres ou 5x5 T-centres)
 * à l'aide des commutateurs purs à 3-cycle vérifiés :
 *   - Adjacent (F <- U): target = F (1 slot), source = U (2 slots)
 *   - Opposé (U <- D): target = U (1 slot), source = D (2 slots)
 * Ordre : D -> U -> F -> R -> B (L automatiquement résolu).
 */
const CENTER_COMM_CACHE = new Map();

function getCenterCommMap(size, coords, adjAlg, oppAlg) {
  const cacheKey = `${size}:${adjAlg}:${oppAlg}`;
  const cached = CENTER_COMM_CACHE.get(cacheKey);
  if (cached) return cached;

  const adjMovesBase = parseMoveList(adjAlg);
  const oppMovesBase = parseMoveList(oppAlg);
  const commByPair = new Map();

  for (const targetFace of FACES) {
    for (const sourceFace of FACES) {
      if (targetFace === sourceFace) continue;
      const isOpp = OPPOSITE_FACE[targetFace] === sourceFace;
      const map = isOpp
        ? findRotMapSending('U', targetFace, 'D', sourceFace)
        : findRotMapSending('F', targetFace, 'U', sourceFace);
      if (!map) continue;
      const moves = mapMovesByRotMap(isOpp ? oppMovesBase : adjMovesBase, map);

      const probe = Array.from({ length: 6 * size * size }, (_, i) => i);
      const after = applyMovesToStickers(probe, size, moves);
      const tFi = FACE_TO_INDEX[targetFace];
      const sFi = FACE_TO_INDEX[sourceFace];

      let physTargetIdx = -1;
      let physSourceIdx = -1;
      for (const [r, c] of coords) {
        const ti = stickerIndex(size, tFi, r, c);
        if (after[ti] !== ti) {
          physTargetIdx = ti;
          break;
        }
      }
      if (physTargetIdx !== -1) {
        physSourceIdx = after[physTargetIdx];
      }
      const sStart = sFi * size * size;
      const sEnd = sStart + size * size;
      if (physTargetIdx !== -1 && (physSourceIdx < sStart || physSourceIdx >= sEnd)) {
        physSourceIdx = -1;
      }

      if (physTargetIdx !== -1 && physSourceIdx !== -1) {
        commByPair.set(`${targetFace}:${sourceFace}`, { moves, physTargetIdx, physSourceIdx });
      }
    }
  }

  CENTER_COMM_CACHE.set(cacheKey, commByPair);
  return commByPair;
}

export function solveCenterOrbit({
  stickers,
  size,
  targetColors,
  coords,
  adjAlg,
  oppAlg
}) {
  const commByPair = getCenterCommMap(size, coords, adjAlg, oppAlg);

  let cur = stickers.slice();
  const outMoves = [];
  const solveOrder = ['D', 'U', 'F', 'R', 'B'];
  const solvedFaces = new Set();

  const rotateFaceToMatch = (faceChar, slotIdx, predicate) => {
    const fi = FACE_TO_INDEX[faceChar];
    for (const turn of ['', faceChar, `${faceChar}'`, `${faceChar}2`]) {
      const test = turn ? applyMovesToStickers(cur, size, [turn]) : cur;
      if (predicate(test[slotIdx], fi)) {
        return { turn: turn ? [turn] : [], state: test };
      }
    }
    return null;
  };

  for (const targetFace of solveOrder) {
    const wantedColor = targetColors[targetFace];
    const tFi = FACE_TO_INDEX[targetFace];
    let guard = 0;

    while (!isFaceOrbitSolved(cur, size, targetFace, coords, wantedColor)) {
      guard += 1;
      if (guard > 40) {
        throw new Error(`Blocage lors de la réduction du centre ${targetFace} (${size}x${size}).`);
      }

      let didStep = false;
      for (const sourceFace of FACES) {
        if (sourceFace === targetFace || solvedFaces.has(sourceFace)) continue;
        const spec = commByPair.get(`${targetFace}:${sourceFace}`);
        if (!spec) continue;

        const sFi = FACE_TO_INDEX[sourceFace];
        const hasWantedOnSource = coords.some(([r, c]) => cur[stickerIndex(size, sFi, r, c)] === wantedColor);
        if (!hasWantedOnSource) continue;

        // Trouver une rotation de targetFace mettant une mauvaise pièce en physTargetIdx
        const tRot = rotateFaceToMatch(targetFace, spec.physTargetIdx, (col) => col !== wantedColor);
        if (!tRot) continue;

        // Trouver une rotation de sourceFace mettant wantedColor en physSourceIdx
        let sRot = null;
        for (const turn of ['', sourceFace, `${sourceFace}'`, `${sourceFace}2`]) {
          const test = turn ? applyMovesToStickers(tRot.state, size, [turn]) : tRot.state;
          if (test[spec.physSourceIdx] === wantedColor) {
            sRot = { turn: turn ? [turn] : [], state: test };
            break;
          }
        }
        if (!sRot) continue;

        const nextState = applyMovesToStickers(sRot.state, size, spec.moves);
        // Vérifier que les faces déjà résolues sont intactes
        let broke = false;
        for (const sf of solvedFaces) {
          if (!isFaceOrbitSolved(nextState, size, sf, coords, targetColors[sf])) {
            broke = true;
            break;
          }
        }
        if (broke) continue;

        const beforeCount = coords.filter(([r, c]) => cur[stickerIndex(size, tFi, r, c)] === wantedColor).length;
        const afterCount = coords.filter(([r, c]) => nextState[stickerIndex(size, tFi, r, c)] === wantedColor).length;
        if (afterCount > beforeCount) {
          const seq = [...tRot.turn, ...sRot.turn, ...spec.moves];
          cur = nextState;
          outMoves.push(...seq);
          didStep = true;
          break;
        }
      }

      if (!didStep) {
        throw new Error(`Impossible de progresser sur le centre ${targetFace} (${size}x${size}).`);
      }
    }

    solvedFaces.add(targetFace);
  }

  return { state: cur, moves: simplifyMoves(outMoves) };
}

// =========================================================================
// Appariement d'arêtes par échange pur de 2 ailes (4x4 & 5x5)
// Algorithme de base : 2R U2 2R U2 F2 2R F2 2L' U2 2L U2 2R2
// Effet exact : échange les 2 ailes UF_left <-> UB_right (col 1 de UF <-> col m-1 de UB)
// et préserve toutes les couleurs de centres (si centres déjà résolus), coins, midges et 10 autres arêtes !
// =========================================================================
export const PURE_TWO_WING_SWAP_ALG = "2R U2 2R U2 F2 2R F2 2L' U2 2L U2 2R2";
export const PURE_TWO_WING_FLIP_ALG = "2R2 B2 U2 2L U2 2R' U2 2R U2 F2 2R F2 2L' B2 2R2";

const OUTER_6_MOVES = Object.freeze([
  'U', "U'", 'U2',
  'D', "D'", 'D2',
  'R', "R'", 'R2',
  'L', "L'", 'L2',
  'F', "F'", 'F2',
  'B', "B'", 'B2'
]);

const BASE_WING_SWAP_MOVES = parseMoveList(PURE_TWO_WING_SWAP_ALG);
const BASE_WING_FLIP_MOVES = parseMoveList(PURE_TWO_WING_FLIP_ALG);

/**
 * Définit les 24 emplacements d'ailes (2 par arête) avec leurs indices [primary, secondary]
 * et les 12 arêtes physiques (slotId 0..11, chacune avec wing0 et wing1).
 */
export function getEdgeWingSlots(size) {
  const m = size - 1;
  const edges = [
    { name: 'UF', mid: [[0, m, 2], [2, 0, 2]], w0: [[0, m, 1], [2, 0, 1]], w1: [[0, m, m - 1], [2, 0, m - 1]] },
    { name: 'UR', mid: [[0, 2, m], [1, 0, 2]], w0: [[0, m - 1, m], [1, 0, 1]], w1: [[0, 1, m], [1, 0, m - 1]] },
    { name: 'UB', mid: [[0, 0, 2], [5, 0, 2]], w0: [[0, 0, m - 1], [5, 0, 1]], w1: [[0, 0, 1], [5, 0, m - 1]] },
    { name: 'UL', mid: [[0, 2, 0], [4, 0, 2]], w0: [[0, 1, 0], [4, 0, 1]], w1: [[0, m - 1, 0], [4, 0, m - 1]] },
    { name: 'DF', mid: [[3, 0, 2], [2, m, 2]], w0: [[3, 0, 1], [2, m, 1]], w1: [[3, 0, m - 1], [2, m, m - 1]] },
    { name: 'DR', mid: [[3, 2, m], [1, m, 2]], w0: [[3, 1, m], [1, m, 1]], w1: [[3, m - 1, m], [1, m, m - 1]] },
    { name: 'DB', mid: [[3, m, 2], [5, m, 2]], w0: [[3, m, m - 1], [5, m, 1]], w1: [[3, m, 1], [5, m, m - 1]] },
    { name: 'DL', mid: [[3, 2, 0], [4, m, 2]], w0: [[3, m - 1, 0], [4, m, 1]], w1: [[3, 1, 0], [4, m, m - 1]] },
    { name: 'FR', mid: [[2, 2, m], [1, 2, 0]], w0: [[2, 1, m], [1, 1, 0]], w1: [[2, m - 1, m], [1, m - 1, 0]] },
    { name: 'FL', mid: [[2, 2, 0], [4, 2, m]], w0: [[2, 1, 0], [4, 1, m]], w1: [[2, m - 1, 0], [4, m - 1, m]] },
    { name: 'BR', mid: [[5, 2, 0], [1, 2, m]], w0: [[5, 1, 0], [1, 1, m]], w1: [[5, m - 1, 0], [1, m - 1, m]] },
    { name: 'BL', mid: [[5, 2, m], [4, 2, 0]], w0: [[5, 1, m], [4, 1, 0]], w1: [[5, m - 1, m], [4, m - 1, 0]] }
  ];

  const toIdx = ([[fa, ra, ca], [fb, rb, cb]]) => [
    stickerIndex(size, fa, ra, ca),
    stickerIndex(size, fb, rb, cb)
  ];

  return edges.map((e, id) => ({
    id,
    name: e.name,
    mid: size === 5 ? toIdx(e.mid) : null,
    w0: toIdx(e.w0),
    w1: toIdx(e.w1)
  }));
}

export function isEdgePairedClean(stickers, edgeDef, size) {
  const [a0, b0] = edgeDef.w0;
  const [a1, b1] = edgeDef.w1;
  if (size === 4) {
    return stickers[a0] === stickers[a1] && stickers[b0] === stickers[b1];
  }
  const [am, bm] = edgeDef.mid;
  return (
    stickers[a0] === stickers[am] &&
    stickers[b0] === stickers[bm] &&
    stickers[a1] === stickers[am] &&
    stickers[b1] === stickers[bm]
  );
}

function invertMoves(moves) {
  const out = [];
  for (let i = moves.length - 1; i >= 0; i--) {
    const mv = moves[i];
    if (mv.endsWith('2')) out.push(mv);
    else if (mv.endsWith("'")) out.push(mv.slice(0, -1));
    else out.push(`${mv}'`);
  }
  return out;
}

function findOuterSetupForWing(size, srcPair, matchSlotSet) {
  const posKey = (pair) => `${pair[0]}:${pair[1]}`;
  const isGoal = (pair) => matchSlotSet.has(posKey(pair));
  if (isGoal(srcPair)) return [];

  const fwd = getOuterFwdPerms(size);

  const visited = new Set([posKey(srcPair)]);
  const queue = [{ pair: srcPair, moves: [] }];

  for (let head = 0; head < queue.length; head++) {
    const node = queue[head];
    if (node.moves.length >= 4) continue;
    const lastFace = node.moves.length > 0 ? node.moves[node.moves.length - 1][0] : '';
    for (let m = 0; m < OUTER_6_MOVES.length; m++) {
      const mv = OUTER_6_MOVES[m];
      if (mv[0] === lastFace) continue;
      const f = fwd[m];
      const next = [f[node.pair[0]], f[node.pair[1]]];
      const k = posKey(next);
      if (isGoal(next)) return [...node.moves, mv];
      if (!visited.has(k)) {
        visited.add(k);
        queue.push({ pair: next, moves: [...node.moves, mv] });
      }
    }
  }
  return null;
}

const FWD_CACHE = new Map();
function getOuterFwdPerms(size) {
  if (FWD_CACHE.has(size)) return FWD_CACHE.get(size);
  const total = 6 * size * size;
  const identity = Array.from({ length: total }, (_, i) => i);
  const fwd = OUTER_6_MOVES.map((mv) => {
    const p = applyMovesToStickers(identity, size, [mv]);
    const inv = new Int16Array(total);
    for (let dst = 0; dst < total; dst++) inv[p[dst]] = dst;
    return inv;
  });
  FWD_CACHE.set(size, fwd);
  return fwd;
}

const WING_GRAPH_CACHE = new Map();

function getWingTransitionGraph(size) {
  const cached = WING_GRAPH_CACHE.get(size);
  if (cached) return cached;

  const edges = getEdgeWingSlots(size);
  const pairToId = new Map();
  const idToPair = [];
  for (const e of edges) {
    for (const [a, b] of [e.w0, e.w1, [e.w0[1], e.w0[0]], [e.w1[1], e.w1[0]]]) {
      const k = `${a}:${b}`;
      if (!pairToId.has(k)) {
        pairToId.set(k, idToPair.length);
        idToPair.push([a, b]);
      }
    }
  }

  const fwd = getOuterFwdPerms(size);
  const n = idToPair.length; // 48 états dirigés
  const moveTrans = OUTER_6_MOVES.map((_, m) => {
    const f = fwd[m];
    const row = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const [a, b] = idToPair[i];
      row[i] = pairToId.get(`${f[a]}:${f[b]}`);
    }
    return row;
  });

  const graph = { pairToId, n, moveTrans };
  WING_GRAPH_CACHE.set(size, graph);
  return graph;
}

// Trouve une séquence de coups externes qui amène `pA -> goalA` et `pB -> goalB` (paire ordonnée).
function findDualOuterSetup(size, pA, pB, goalSet) {
  const { pairToId, n, moveTrans } = getWingTransitionGraph(size);

  const startA = pairToId.get(`${pA[0]}:${pA[1]}`);
  const startB = pairToId.get(`${pB[0]}:${pB[1]}`);
  const goalPairs = new Set();
  for (const [ga, gb] of goalSet) {
    const ia = pairToId.get(`${ga[0]}:${ga[1]}`);
    const ib = pairToId.get(`${gb[0]}:${gb[1]}`);
    if (ia !== undefined && ib !== undefined) goalPairs.add(ia * n + ib);
  }

  if (goalPairs.has(startA * n + startB)) return [];

  const visited = new Uint8Array(n * n);
  visited[startA * n + startB] = 1;
  const qA = [startA];
  const qB = [startB];
  const qParent = [-1];
  const qMove = [-1];

  for (let head = 0; head < qA.length; head++) {
    const a = qA[head];
    const b = qB[head];
    const lastG = qMove[head] >= 0 ? Math.floor(qMove[head] / 3) : -1;

    for (let m = 0; m < OUTER_6_MOVES.length; m++) {
      if (Math.floor(m / 3) === lastG) continue;
      const na = moveTrans[m][a];
      const nb = moveTrans[m][b];
      const code = na * n + nb;
      if (visited[code]) continue;
      visited[code] = 1;
      qA.push(na);
      qB.push(nb);
      qParent.push(head);
      qMove.push(m);
      if (goalPairs.has(code)) {
        const seq = [];
        let curIdx = qA.length - 1;
        while (qParent[curIdx] !== -1) {
          seq.push(OUTER_6_MOVES[qMove[curIdx]]);
          curIdx = qParent[curIdx];
        }
        seq.reverse();
        return seq;
      }
    }
  }
  return null;
}

function findParentEdge(size, wing) {
  const edges = getEdgeWingSlots(size);
  return edges.find((e) =>
    (e.w0[0] === wing[0] && e.w0[1] === wing[1]) ||
    (e.w1[0] === wing[0] && e.w1[1] === wing[1]) ||
    (e.w0[0] === wing[1] && e.w0[1] === wing[0]) ||
    (e.w1[0] === wing[1] && e.w1[1] === wing[0])
  );
}

/**
 * Échange exactement 2 positions d'ailes arbitraires (a=[a0,a1], b=[b0,b1]) sur 4x4 ou 5x5
 * en préservant toutes les couleurs de centres, tous les coins, tous les midges et les 22 autres ailes !
 */
export function swapTwoWingsClean(stickers, size, wingA, wingB, allowFlipFallback = true) {
  if (!Array.isArray(wingA) || !Array.isArray(wingB) || wingA.length < 2 || wingB.length < 2) {
    throw new Error(`Ailes invalides (${size}x${size}).`);
  }
  const edgeA = findParentEdge(size, wingA);
  const edgeB = findParentEdge(size, wingB);
  if (!edgeA || !edgeB || edgeA.id === edgeB.id) {
    throw new Error(`Impossible d'échanger deux ailes sur la même arête (${size}x${size}).`);
  }

  const m = size - 1;
  // UF w0 = [U(m,1), F(0,1)], UB w1 = [U(0,1), B(0,m-1)]
  const ufL = [stickerIndex(size, 0, m, 1), stickerIndex(size, 2, 0, 1)];
  const ubL = [stickerIndex(size, 0, 0, 1), stickerIndex(size, 5, 0, m - 1)];

  // Goal: wingA goes to ufL (or reversed) and wingB goes to ubL (or reversed), OR swapped!
  const goals = [
    [ufL, ubL],
    [ubL, ufL],
    [[ufL[1], ufL[0]], [ubL[1], ubL[0]]],
    [[ubL[1], ubL[0]], [ufL[1], ufL[0]]]
  ];

  // Essayer d'abord le setup direct via 18 mouvements externes (< 4ms, BFS complet sur 48*48=2304 états!)
  const setup = findDualOuterSetup(size, wingA, wingB, goals);
  if (setup !== null) {
    const seq = [...setup, ...BASE_WING_SWAP_MOVES, ...invertMoves(setup)];
    return {
      state: applyMovesToStickers(stickers, size, seq),
      moves: seq
    };
  }

  // Fallback si orientation inverse impaire : appliquer d'abord un flip pur sur une seule des 2 ailes (UF)
  if (allowFlipFallback) {
    const flipSetup = findOuterSetupForWing(size, wingA, new Set([`${ufL[0]}:${ufL[1]}`, `${ufL[1]}:${ufL[0]}`]));
    if (flipSetup !== null) {
      const flipSeq = [...flipSetup, ...BASE_WING_FLIP_MOVES, ...invertMoves(flipSetup)];
      const flipped = applyMovesToStickers(stickers, size, flipSeq);
      // Après le flip, wingA est maintenant sur l'autre emplacement de la même arête
      const newWingA = (edgeA.w0[0] === wingA[0] || edgeA.w0[1] === wingA[0])
        ? edgeA.w1
        : edgeA.w0;
      const sub = swapTwoWingsClean(flipped, size, newWingA, wingB, false);
      return {
        state: sub.state,
        moves: [...flipSeq, ...sub.moves]
      };
    }
  }

  throw new Error(`Impossible d'échanger les deux ailes (${size}x${size}).`);
}

export function flipSingleEdgeWingsClean(stickers, size, edgeDef) {
  const m = size - 1;
  const ufL = [stickerIndex(size, 0, m, 1), stickerIndex(size, 2, 0, 1)];
  const setup = findOuterSetupForWing(size, edgeDef.w0, new Set([`${ufL[0]}:${ufL[1]}`, `${ufL[1]}:${ufL[0]}`]));
  if (setup === null) {
    throw new Error(`Impossible de retourner l'arête ${edgeDef.name} (${size}x${size}).`);
  }
  const seq = [...setup, ...BASE_WING_FLIP_MOVES, ...invertMoves(setup)];
  return {
    state: applyMovesToStickers(stickers, size, seq),
    moves: seq
  };
}
