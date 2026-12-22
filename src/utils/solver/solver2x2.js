// src/utils/solver/solver2x2.js
// Solveur 2x2 pédagogique Ortega (1ère face -> OLL -> PBL).

import { ORTEGA_DATA } from '../../data/ortegaData.js';
import {
  FACES,
  OPPOSITE_FACE,
  isNxNSolved,
  applyMovesToStickers,
  getMovePermutation,
  parseMoveList,
  simplifyMoves
} from './cubeStateNxN.js';

const FACE1_MOVES = Object.freeze([
  'U', "U'", 'U2',
  'R', "R'", 'R2',
  'F', "F'", 'F2',
  'D', "D'", 'D2',
  'L', "L'", 'L2',
  'B', "B'", 'B2'
]);

const FACE1_MOVE_GROUP = FACE1_MOVES.map((_, i) => Math.floor(i / 3));
const D_START_INDICES = Object.freeze([12, 13, 14, 15]);
const AUF_OPTIONS = Object.freeze(['', 'U', 'U2', "U'"]);
const D_AUF_OPTIONS = Object.freeze(['', 'D', 'D2', "D'"]);

const ORTEGA_OLL_CASES = (ORTEGA_DATA.find((g) => g.section === 'OLL')?.cases || []).map((c) => ({
  id: c.id,
  name: c.name,
  moves: parseMoveList(c.alg)
}));

const ORTEGA_PBL_CASES = (ORTEGA_DATA.find((g) => g.section === 'PBL')?.cases || []).flatMap((c) => {
  const base = parseMoveList(c.alg);
  const out = [{ id: c.id, name: c.name, moves: base }];
  if (c.id === 'ort_pbl_j' || c.id === 'ort_pbl_y') {
    out.push({ id: `${c.id}_x2`, name: c.name, moves: ['x2', ...base] });
  }
  return out;
});

function isFaceMonochrome(stickers, faceIdx) {
  const start = faceIdx * 4;
  const ref = stickers[start];
  return Boolean(ref) && stickers[start + 1] === ref && stickers[start + 2] === ref && stickers[start + 3] === ref;
}

function encodePos4(a, b, c, d) {
  // Trie 4 indices dans 0..23 et encode en entier compact
  let x0 = a, x1 = b, x2 = c, x3 = d, tmp;
  if (x0 > x1) { tmp = x0; x0 = x1; x1 = tmp; }
  if (x2 > x3) { tmp = x2; x2 = x3; x3 = tmp; }
  if (x0 > x2) { tmp = x0; x0 = x2; x2 = tmp; }
  if (x1 > x3) { tmp = x1; x1 = x3; x3 = tmp; }
  if (x1 > x2) { tmp = x1; x1 = x2; x2 = tmp; }
  return (((x0 << 5) | x1) << 5 | x2) << 5 | x3;
}

let cachedFace1Dist = null;
let cachedFwdPerms = null;

function getFwdPerms2x2() {
  if (cachedFwdPerms) return cachedFwdPerms;
  cachedFwdPerms = FACE1_MOVES.map((mv) => {
    const p = getMovePermutation(2, mv);
    const inv = new Int16Array(24);
    for (let dst = 0; dst < 24; dst++) inv[p[dst]] = dst;
    return inv;
  });
  return cachedFwdPerms;
}

function getFace1DistanceTable() {
  if (cachedFace1Dist) return cachedFace1Dist;
  const fwd = getFwdPerms2x2();
  const dist = new Map();
  const goalKey = encodePos4(12, 13, 14, 15);
  dist.set(goalKey, 0);

  const queue = [D_START_INDICES];
  for (let head = 0; head < queue.length; head++) {
    const pos = queue[head];
    const curKey = encodePos4(pos[0], pos[1], pos[2], pos[3]);
    const d = dist.get(curKey);
    if (d >= 6) continue;

    for (let m = 0; m < fwd.length; m++) {
      const f = fwd[m];
      const next = [f[pos[0]], f[pos[1]], f[pos[2]], f[pos[3]]];
      const nk = encodePos4(next[0], next[1], next[2], next[3]);
      if (!dist.has(nk)) {
        dist.set(nk, d + 1);
        queue.push(next);
      }
    }
  }

  cachedFace1Dist = dist;
  return dist;
}

function solveFace1OptimalForColor(stickers, color) {
  const pos = [];
  for (let i = 0; i < 24; i++) {
    if (stickers[i] === color) pos.push(i);
  }
  if (pos.length !== 4) return null;

  const dist = getFace1DistanceTable();
  const fwd = getFwdPerms2x2();
  let cur = pos;
  let curDist = dist.get(encodePos4(cur[0], cur[1], cur[2], cur[3]));
  if (curDist === undefined) return null;

  const moves = [];
  let lastGroup = -1;
  while (curDist > 0) {
    let advanced = false;
    for (let m = 0; m < fwd.length; m++) {
      if (FACE1_MOVE_GROUP[m] === lastGroup) continue;
      const f = fwd[m];
      const next = [f[cur[0]], f[cur[1]], f[cur[2]], f[cur[3]]];
      const nd = dist.get(encodePos4(next[0], next[1], next[2], next[3]));
      if (nd === curDist - 1) {
        moves.push(FACE1_MOVES[m]);
        cur = next;
        curDist = nd;
        lastGroup = FACE1_MOVE_GROUP[m];
        advanced = true;
        break;
      }
    }
    if (!advanced) break;
  }

  return moves;
}

function solveFace1(stickers) {
  if (isFaceMonochrome(stickers, 3)) {
    return { moves: [], bottomColor: stickers[12] };
  }

  let bestMoves = null;
  let bestColor = null;
  for (const color of FACES) {
    const seq = solveFace1OptimalForColor(stickers, color);
    if (seq && (bestMoves === null || seq.length < bestMoves.length)) {
      bestMoves = seq;
      bestColor = color;
    }
  }

  if (bestMoves !== null) {
    return { moves: bestMoves, bottomColor: bestColor };
  }

  // Fallback rare si profondeur > 6 (ne devrait jamais arriver sur 2x2)
  throw new Error('Impossible de résoudre la première face 2x2.');
}

function solveOll(stickers, oppColor) {
  const isUAllOpp = (st) =>
    st[0] === oppColor && st[1] === oppColor && st[2] === oppColor && st[3] === oppColor;

  if (isUAllOpp(stickers)) {
    return { moves: [], caseName: 'Skip' };
  }

  for (const pre of AUF_OPTIONS) {
    const preMoves = pre ? [pre] : [];
    const baseState = pre ? applyMovesToStickers(stickers, 2, preMoves) : stickers;
    for (const c of ORTEGA_OLL_CASES) {
      const after = applyMovesToStickers(baseState, 2, c.moves);
      if (isUAllOpp(after)) {
        return { moves: simplifyMoves([...preMoves, ...c.moves]), caseName: c.name };
      }
    }
  }

  throw new Error('Cas OLL Ortega introuvable.');
}

function solvePbl(stickers) {
  if (isNxNSolved(stickers, 2)) {
    return { moves: [], caseName: 'Skip' };
  }

  // 1) AUF seul (U + D)
  for (const u of AUF_OPTIONS) {
    for (const d of D_AUF_OPTIONS) {
      const seq = [u, d].filter(Boolean);
      if (seq.length === 0) continue;
      if (isNxNSolved(applyMovesToStickers(stickers, 2, seq), 2)) {
        return { moves: seq, caseName: 'AUF' };
      }
    }
  }

  // 2) Pre(U,D) + PBL + Post(U,D)
  for (const preU of AUF_OPTIONS) {
    for (const preD of D_AUF_OPTIONS) {
      const preMoves = [preU, preD].filter(Boolean);
      const afterPre = preMoves.length > 0 ? applyMovesToStickers(stickers, 2, preMoves) : stickers;
      for (const c of ORTEGA_PBL_CASES) {
        const afterAlg = applyMovesToStickers(afterPre, 2, c.moves);
        if (isNxNSolved(afterAlg, 2)) {
          return { moves: simplifyMoves([...preMoves, ...c.moves]), caseName: c.name };
        }
        // Vérifier rapidement si les 2 couches latérales sont toutes résolues à un U/D près
        for (const postU of AUF_OPTIONS) {
          for (const postD of D_AUF_OPTIONS) {
            const postMoves = [postU, postD].filter(Boolean);
            if (postMoves.length === 0) continue;
            if (isNxNSolved(applyMovesToStickers(afterAlg, 2, postMoves), 2)) {
              return { moves: simplifyMoves([...preMoves, ...c.moves, ...postMoves]), caseName: c.name };
            }
          }
        }
      }
    }
  }

  throw new Error('Cas PBL Ortega introuvable.');
}

export function solve2x2Ortega(stickers24) {
  const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (isNxNSolved(stickers24, 2)) {
    return {
      stages: [{ key: 'face1', label: '1ère face', labelKey: 'solver.stage.face1', phase: 'face1', moves: [] }],
      allMoves: [],
      totalMoves: 0,
      durationMs: 0
    };
  }

  const face1 = solveFace1(stickers24);
  const afterFace1 = applyMovesToStickers(stickers24, 2, face1.moves);
  const oppColor = OPPOSITE_FACE[face1.bottomColor];

  const oll = solveOll(afterFace1, oppColor);
  const afterOll = applyMovesToStickers(afterFace1, 2, oll.moves);

  const pbl = solvePbl(afterOll);
  const afterPbl = applyMovesToStickers(afterOll, 2, pbl.moves);

  if (!isNxNSolved(afterPbl, 2)) {
    throw new Error('Échec de vérification de la solution Ortega 2x2.');
  }

  const stages = [
    { key: 'face1', label: '1ère face', labelKey: 'solver.stage.face1', phase: 'face1', moves: face1.moves },
    { key: 'oll', label: 'OLL', labelKey: 'solver.stage.oll', phase: 'oll', moves: oll.moves },
    { key: 'pbl', label: 'PBL', labelKey: 'solver.stage.pbl', phase: 'pbl', moves: pbl.moves }
  ].filter((s) => s.moves.length > 0 || s.key === 'face1');

  const allMoves = stages.flatMap((s) => s.moves);
  const durationMs = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - start);

  return {
    stages,
    allMoves,
    totalMoves: allMoves.length,
    durationMs
  };
}
