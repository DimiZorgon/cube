// src/utils/solver/solver3x3.js
// Solveur 3x3 pédagogique CFOP (Croix -> F2L -> OLL -> PLL).
// Supporte des hooks optionnels de parité OLL/PLL pour le solveur 4x4 Réduction + CFOP.

import { CFOP_DATA } from '../../data/cfopData.js';
import { expandAlgoToOuterMoves } from '../cubeMath.js';
import { solveOptimalCross } from '../smartCube/optimalCrossSolver.js';
import { identifyOllCase, identifyPllCase } from '../smartCube/cfopCaseIdentifier.js';
import { isOLLSolved } from '../smartCube/solvePhaseDetector.js';
import {
  isNxNSolved,
  applyMovesToStickers,
  relabelByCurrentCenters,
  parseMoveList,
  simplifyMoves
} from './cubeStateNxN.js';

const AUF_OPTIONS = Object.freeze(['', 'U', 'U2', "U'"]);

const F2L_SLOTS = Object.freeze(['FR', 'FL', 'BR', 'BL']);

// Macros d'insertion / extraction qui préservent la croix blanche en D et les autres slots F2L.
const SLOT_MACROS = Object.freeze({
  FR: [
    "R U R'", "R U' R'", "R U2 R'",
    "F' U' F", "F' U F", "F' U2 F",
    "R' F R F'", "F R' F' R"
  ],
  FL: [
    "L' U' L", "L' U L", "L' U2 L",
    "F U F'", "F U' F'", "F U2 F'",
    "L F' L' F", "F' L F L'"
  ],
  BR: [
    "R' U' R", "R' U R", "R' U2 R",
    "B U B'", "B U' B'", "B U2 B'",
    "R B' R' B", "B' R B R'"
  ],
  BL: [
    "L U L'", "L U' L'", "L U2 L'",
    "B' U' B", "B' U B", "B' U2 B'",
    "L' B L B'", "B L' B' L"
  ]
});

// Indices dans un état 54 facettes canonique (centres: U=4, R=13, F=22, D=31, L=40, B=49)
const CROSS_CHECKS_D = Object.freeze([
  [28, 'D', 25, 'F'],
  [32, 'D', 16, 'R'],
  [34, 'D', 52, 'B'],
  [30, 'D', 43, 'L']
]);

const SLOT_CHECKS = Object.freeze({
  FR: { c: [[29, 'D'], [26, 'F'], [15, 'R']], e: [[23, 'F'], [12, 'R']] },
  FL: { c: [[27, 'D'], [24, 'F'], [44, 'L']], e: [[21, 'F'], [41, 'L']] },
  BR: { c: [[35, 'D'], [51, 'B'], [17, 'R']], e: [[48, 'B'], [14, 'R']] },
  BL: { c: [[33, 'D'], [53, 'B'], [42, 'L']], e: [[50, 'B'], [39, 'L']] }
});

// Tous les slots de coins et d'arêtes 3x3 pour encoder l'état d'une paire F2L.
const ALL_CORNER_INDICES = Object.freeze([
  [8, 9, 20], [2, 45, 11], [0, 36, 47], [6, 18, 38],
  [29, 26, 15], [27, 44, 24], [33, 53, 42], [35, 17, 51]
]);
const ALL_EDGE_INDICES = Object.freeze([
  [7, 19], [5, 10], [1, 46], [3, 37],
  [28, 25], [32, 16], [34, 52], [30, 43],
  [23, 12], [21, 41], [48, 14], [50, 39]
]);

const SLOT_TARGET_COLORS = Object.freeze({
  FR: { cSet: ['D', 'F', 'R'], eSet: ['F', 'R'] },
  FL: { cSet: ['D', 'L', 'F'], eSet: ['F', 'L'] },
  BR: { cSet: ['D', 'R', 'B'], eSet: ['B', 'R'] },
  BL: { cSet: ['D', 'B', 'L'], eSet: ['B', 'L'] }
});

const OLL_BY_ID = new Map(
  (CFOP_DATA.OLL || []).flatMap((g) => g.cases || []).map((c) => [c.id, expandAlgoToOuterMoves(c.alg, true)])
);
const PLL_BY_ID = new Map(
  (CFOP_DATA.PLL || []).flatMap((g) => g.cases || []).map((c) => [c.id, expandAlgoToOuterMoves(c.alg, true)])
);

function isCrossDSolved(canon) {
  return CROSS_CHECKS_D.every(([i1, c1, i2, c2]) => canon[i1] === c1 && canon[i2] === c2);
}

function isSlotSolved(canon, slot) {
  const def = SLOT_CHECKS[slot];
  return (
    def.c.every(([idx, col]) => canon[idx] === col) &&
    def.e.every(([idx, col]) => canon[idx] === col)
  );
}

function encodePairState(canon, slot) {
  const target = SLOT_TARGET_COLORS[slot];
  let cState = -1;
  for (let i = 0; i < 8; i++) {
    const [a, b, c] = ALL_CORNER_INDICES[i];
    const ca = canon[a], cb = canon[b], cc = canon[c];
    for (let ori = 0; ori < 3; ori++) {
      const cols = [ca, cb, cc];
      if (cols[ori] === target.cSet[0] && cols[(ori + 1) % 3] === target.cSet[1] && cols[(ori + 2) % 3] === target.cSet[2]) {
        cState = i * 3 + ori;
        break;
      }
    }
    if (cState !== -1) break;
  }

  let eState = -1;
  for (let i = 0; i < 12; i++) {
    const [a, b] = ALL_EDGE_INDICES[i];
    if (canon[a] === target.eSet[0] && canon[b] === target.eSet[1]) {
      eState = i * 2;
      break;
    }
    if (canon[a] === target.eSet[1] && canon[b] === target.eSet[0]) {
      eState = i * 2 + 1;
      break;
    }
  }

  return cState * 24 + eState;
}

function solveSingleF2LPairBfs(canonArr, slot, solvedSlots) {
  if (isSlotSolved(canonArr, slot)) return [];

  // Macros préservant impérativement la croix et tous les slots déjà résolus.
  const triggerPool = [];
  for (const mv of ['U', "U'", 'U2']) {
    triggerPool.push([mv]);
  }
  const availableSlots = F2L_SLOTS.filter((s) => !solvedSlots.has(s));
  for (const s of availableSlots) {
    for (const alg of SLOT_MACROS[s]) {
      triggerPool.push(parseMoveList(alg));
    }
  }

  const startKey = encodePairState(canonArr, slot);
  const visited = new Set([startKey]);
  const queue = [{ state: canonArr, moves: [], key: startKey }];
  const MAX_NODES = 1200;

  for (let head = 0; head < queue.length && head < MAX_NODES; head++) {
    const node = queue[head];
    for (const macro of triggerPool) {
      const nextState = applyMovesToStickers(node.state, 3, macro);
      if (!isCrossDSolved(nextState)) continue;
      let brokeSolved = false;
      for (const s of solvedSlots) {
        if (!isSlotSolved(nextState, s)) {
          brokeSolved = true;
          break;
        }
      }
      if (brokeSolved) continue;

      const nextMoves = simplifyMoves([...node.moves, ...macro]);
      if (isSlotSolved(nextState, slot)) {
        return nextMoves;
      }

      const key = encodePairState(nextState, slot);
      if (!visited.has(key)) {
        visited.add(key);
        queue.push({ state: nextState, moves: nextMoves, key });
      }
    }
  }

  // Fallback rare : extraire le coin/arête du slot cible avec une macro d'un slot non résolu
  // puis relancer une recherche un peu plus large
  const largerVisited = new Set([startKey]);
  const largerQueue = [{ state: canonArr, moves: [] }];
  const HARD_MAX = 4000;
  for (let head = 0; head < largerQueue.length && head < HARD_MAX; head++) {
    const node = largerQueue[head];
    for (const macro of triggerPool) {
      const nextState = applyMovesToStickers(node.state, 3, macro);
      if (!isCrossDSolved(nextState)) continue;
      let brokeSolved = false;
      for (const s of solvedSlots) {
        if (!isSlotSolved(nextState, s)) {
          brokeSolved = true;
          break;
        }
      }
      if (brokeSolved) continue;

      const nextMoves = simplifyMoves([...node.moves, ...macro]);
      if (isSlotSolved(nextState, slot)) {
        return nextMoves;
      }

      const key = encodePairState(nextState, slot);
      if (!largerVisited.has(key)) {
        largerVisited.add(key);
        largerQueue.push({ state: nextState, moves: nextMoves });
      }
    }
  }

  return null;
}

function solveOllStep(canonArr) {
  const facelets = canonArr.join('');
  if (isOLLSolved(facelets, 'D')) return { moves: [], caseId: null };

  const ollId = identifyOllCase(facelets, 'D');
  if (ollId && OLL_BY_ID.has(ollId)) {
    const algMoves = OLL_BY_ID.get(ollId);
    for (const pre of AUF_OPTIONS) {
      const preM = pre ? [pre] : [];
      const seq = simplifyMoves([...preM, ...algMoves]);
      const after = applyMovesToStickers(canonArr, 3, seq);
      if (isOLLSolved(after.join(''), 'D')) {
        return { moves: seq, caseId: ollId };
      }
    }
  }

  // Fallback pédagogique 2-Look (si état exotique)
  const crossAlgs = [
    parseMoveList("F R U R' U' F'"),
    parseMoveList("f R U R' U' f'")
  ].map((m) => expandAlgoToOuterMoves(m, true));

  const isUCross = (st) => st[1] === 'U' && st[3] === 'U' && st[5] === 'U' && st[7] === 'U';
  let cur = canonArr;
  const out = [];
  for (let iter = 0; iter < 3 && !isUCross(cur); iter++) {
    let progressed = false;
    for (const pre of AUF_OPTIONS) {
      for (const alg of crossAlgs) {
        const seq = [...(pre ? [pre] : []), ...alg];
        const next = applyMovesToStickers(cur, 3, seq);
        const uCount = [1, 3, 5, 7].filter((i) => next[i] === 'U').length;
        const curCount = [1, 3, 5, 7].filter((i) => cur[i] === 'U').length;
        if (isUCross(next) || uCount > curCount) {
          cur = next;
          out.push(...seq);
          progressed = true;
          break;
        }
      }
      if (progressed) break;
    }
    if (!progressed) break;
  }

  if (isOLLSolved(cur.join(''), 'D')) {
    return { moves: simplifyMoves(out), caseId: ollId };
  }

  const finalId = identifyOllCase(cur.join(''), 'D');
  if (finalId && OLL_BY_ID.has(finalId)) {
    const algMoves = OLL_BY_ID.get(finalId);
    for (const pre of AUF_OPTIONS) {
      const seq = simplifyMoves([...(pre ? [pre] : []), ...algMoves]);
      const after = applyMovesToStickers(cur, 3, seq);
      if (isOLLSolved(after.join(''), 'D')) {
        return { moves: simplifyMoves([...out, ...seq]), caseId: finalId };
      }
    }
  }

  throw new Error('Cas OLL introuvable.');
}

function solvePllStep(canonArr) {
  if (isNxNSolved(canonArr, 3)) return { moves: [], caseId: null };

  // AUF seul
  for (const auf of AUF_OPTIONS) {
    if (!auf) continue;
    if (isNxNSolved(applyMovesToStickers(canonArr, 3, [auf]), 3)) {
      return { moves: [auf], caseId: 'AUF' };
    }
  }

  const pllId = identifyPllCase(canonArr.join(''), 'D');
  if (pllId && PLL_BY_ID.has(pllId)) {
    const algMoves = PLL_BY_ID.get(pllId);
    for (const pre of AUF_OPTIONS) {
      const afterPre = pre ? applyMovesToStickers(canonArr, 3, [pre]) : canonArr;
      const afterAlg = applyMovesToStickers(afterPre, 3, algMoves);
      for (const post of AUF_OPTIONS) {
        const after = post ? applyMovesToStickers(afterAlg, 3, [post]) : afterAlg;
        if (isNxNSolved(after, 3)) {
          return {
            moves: simplifyMoves([...(pre ? [pre] : []), ...algMoves, ...(post ? [post] : [])]),
            caseId: pllId
          };
        }
      }
    }
  }

  throw new Error('Cas PLL introuvable.');
}

/**
 * Résout un 3x3 en CFOP pédagogique.
 * @param {string|string[]} facelets54
 * @param {object} [options]
 * @param {function|null} [options.onBeforeOll] - Hook appelé avec (canonArr) -> { moves } | null (pour parité OLL 4x4)
 * @param {function|null} [options.onBeforePll] - Hook appelé avec (canonArr) -> { moves } | null (pour parité PLL 4x4)
 * @param {boolean} [options.flipWhiteDown] - Met Blanc en D via z2 si U est 'U' (true par défaut)
 */
export function solve3x3Cfop(facelets54, options = {}) {
  const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const initialArr = Array.isArray(facelets54) ? facelets54.slice() : String(facelets54).split('');

  if (isNxNSolved(initialArr, 3)) {
    return {
      stages: [{ key: 'cross', label: 'Croix', labelKey: 'solver.stage.cross', phase: 'cross', moves: [] }],
      allMoves: [],
      totalMoves: 0,
      durationMs: 0
    };
  }

  const flipWhiteDown = options.flipWhiteDown !== false;
  const stages = [];
  let working = initialArr;
  const crossPrefix = [];

  if (flipWhiteDown && working[4] === 'U' && working[31] === 'D') {
    working = applyMovesToStickers(working, 3, ['z2']);
    crossPrefix.push('z2');
  }

  // Travail dans l'étiquetage canonique basé sur les 6 centres courants
  const relabeled = relabelByCurrentCenters(working);
  let canon = relabeled.canonical.split('');

  // 1) Croix en D
  const crossRes = solveOptimalCross(canon.join(''), 'D');
  const crossMoves = [...crossPrefix, ...crossRes.moves];
  canon = applyMovesToStickers(canon, 3, crossRes.moves);
  stages.push({
    key: 'cross',
    label: 'Croix',
    labelKey: 'solver.stage.cross',
    phase: 'cross',
    moves: crossMoves
  });

  // 2) F2L (4 paires gloutonnes selon la plus courte)
  const solvedSlots = new Set();
  for (const s of F2L_SLOTS) {
    if (isSlotSolved(canon, s)) solvedSlots.add(s);
  }

  const f2lMovesAll = [];
  while (solvedSlots.size < 4) {
    const remaining = F2L_SLOTS.filter((s) => !solvedSlots.has(s));
    let bestSlot = null;
    let bestSeq = null;

    for (const s of remaining) {
      const seq = solveSingleF2LPairBfs(canon, s, solvedSlots);
      if (seq && (bestSeq === null || seq.length < bestSeq.length)) {
        bestSeq = seq;
        bestSlot = s;
      }
    }

    if (bestSlot === null || bestSeq === null) {
      throw new Error('Impossible de résoudre une paire F2L.');
    }

    canon = applyMovesToStickers(canon, 3, bestSeq);
    solvedSlots.add(bestSlot);
    f2lMovesAll.push(...bestSeq);
  }

  stages.push({
    key: 'f2l',
    label: 'F2L',
    labelKey: 'solver.stage.f2l',
    phase: 'f2l',
    moves: simplifyMoves(f2lMovesAll)
  });

  // 3) Hook parité OLL (4x4 Pédagogique)
  if (typeof options.onBeforeOll === 'function') {
    const parityOll = options.onBeforeOll(canon);
    if (parityOll && parityOll.moves && parityOll.moves.length > 0) {
      canon = Array.isArray(parityOll.nextCanonState)
        ? parityOll.nextCanonState.slice()
        : applyMovesToStickers(canon, 3, parityOll.moves);
      stages.push({
        key: 'oll_parity',
        label: parityOll.label || 'Parité OLL',
        labelKey: parityOll.labelKey || 'solver.stage.ollParity',
        phase: 'parity',
        moves: parityOll.moves
      });
    }
  }

  // 4) OLL
  const ollRes = solveOllStep(canon);
  canon = applyMovesToStickers(canon, 3, ollRes.moves);
  stages.push({
    key: 'oll',
    label: 'OLL',
    labelKey: 'solver.stage.oll',
    phase: 'oll',
    moves: ollRes.moves
  });

  // 5) Hook parité PLL (4x4 Pédagogique)
  if (typeof options.onBeforePll === 'function') {
    const parityPll = options.onBeforePll(canon);
    if (parityPll && parityPll.moves && parityPll.moves.length > 0) {
      canon = Array.isArray(parityPll.nextCanonState)
        ? parityPll.nextCanonState.slice()
        : applyMovesToStickers(canon, 3, parityPll.moves);
      stages.push({
        key: 'pll_parity',
        label: parityPll.label || 'Parité PLL',
        labelKey: 'solver.stage.pllParity',
        phase: 'parity',
        moves: parityPll.moves
      });
    }
  }

  // 6) PLL
  const pllRes = solvePllStep(canon);
  canon = applyMovesToStickers(canon, 3, pllRes.moves);
  stages.push({
    key: 'pll',
    label: 'PLL',
    labelKey: 'solver.stage.pll',
    phase: 'pll',
    moves: pllRes.moves
  });

  const allMoves = stages.flatMap((s) => s.moves);
  if (!options.skipFinalCheck) {
    const check = applyMovesToStickers(initialArr, 3, allMoves);
    if (!isNxNSolved(check, 3)) {
      throw new Error('Échec de vérification de la solution CFOP 3x3.');
    }
  }

  const durationMs = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - start);
  return {
    stages,
    allMoves,
    totalMoves: allMoves.length,
    durationMs
  };
}
