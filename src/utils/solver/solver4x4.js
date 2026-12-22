// src/utils/solver/solver4x4.js
// Solveur 4x4 par réduction (Centres -> Arêtes -> Parités -> Kociemba ou CFOP).

import {
  isNxNSolved,
  applyMovesToStickers,
  extractReduced3x3Facelets,
  parseMoveList,
  simplifyMoves,
  stickerIndex
} from './cubeStateNxN.js';
import { getChiralOrientations, extract3x3Data } from './cubeValidator.js';
import {
  solveCenterOrbit,
  getEdgeWingSlots,
  isEdgePairedClean,
  swapTwoWingsClean,
  flipSingleEdgeWingsClean
} from './nxnReductionHelpers.js';
import { solve3x3Cfop } from './solver3x3.js';

const CENTERS_4X4 = Object.freeze([[1, 1], [1, 2], [2, 1], [2, 2]]);

// Parité OLL pure (retourne uniquement UF) & Parité PLL pure (échange uniquement UF <-> UB).
const OLL_PARITY_4X4 = parseMoveList("2R2 B2 U2 2L U2 2R' U2 2R U2 F2 2R F2 2L' B2 2R2");
const PLL_PARITY_4X4 = parseMoveList("2R2 U2 2R2 Uw2 2R2 2U2");

function pickBestTargetColors4x4(stickers) {
  const orientations = getChiralOrientations();
  let best = orientations[0];
  let bestScore = -1;

  for (const ori of orientations) {
    let score = 0;
    for (let f = 0; f < 6; f++) {
      const faceChar = ['U', 'R', 'F', 'D', 'L', 'B'][f];
      const want = ori[faceChar];
      for (const [r, c] of CENTERS_4X4) {
        if (stickers[stickerIndex(4, f, r, c)] === want) score += 1;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      best = ori;
    }
  }
  return best;
}

function pairAllEdges4x4(stickers) {
  const edges = getEdgeWingSlots(4);
  let cur = stickers.slice();
  const outMoves = [];

  const colorPairKey = (a, b) => (a < b ? `${a}${b}` : `${b}${a}`);

  const countPaired = (st) => edges.filter((e) => isEdgePairedClean(st, e, 4)).length;

  let guard = 0;
  while (countPaired(cur) < 12) {
    guard += 1;
    if (guard > 40) {
      throw new Error('Blocage lors de l’appariement des arêtes 4x4.');
    }

    // Trouver une arête non appariée
    const targetEdge = edges.find((e) => !isEdgePairedClean(cur, e, 4));
    const targetKey = colorPairKey(cur[targetEdge.w0[0]], cur[targetEdge.w0[1]]);

    // Trouver son aile partenaire sur une autre arête non appariée
    let partnerEdge = null;
    let partnerSlot = null;

    for (const e of edges) {
      if (e.id === targetEdge.id || isEdgePairedClean(cur, e, 4)) continue;
      for (const slotName of ['w0', 'w1']) {
        const slot = e[slotName];
        const k = colorPairKey(cur[slot[0]], cur[slot[1]]);
        if (k === targetKey) {
          partnerEdge = e;
          partnerSlot = slot;
          break;
        }
      }
      if (partnerEdge) break;
    }

    if (!partnerEdge) {
      throw new Error('Partenaire d’arête 4x4 introuvable.');
    }

    // Si déjà dans le bon ordre face/côté -> échanger targetEdge.w1 avec partnerSlot
    // Si inversé -> retourner targetEdge OU partnerEdge pour aligner !
    // NOTE : l'échange pur 2 ailes inverse naturellement les couleurs lors du passage UF_left <-> UB_right !
    // Testons directement `swapTwoWingsClean(cur, 4, targetEdge.w1, partnerSlot)` et vérifions
    // que `targetEdge` devient apparié. Si non, essayons `targetEdge.w0` (et si besoin un flip).
    const beforePaired = countPaired(cur);
    let progressed = false;

    const candidates = [
      [targetEdge.w1, partnerSlot],
      [targetEdge.w0, partnerSlot]
    ];

    for (const [slotA, slotB] of candidates) {
      const trial = swapTwoWingsClean(cur, 4, slotA, slotB);
      if (countPaired(trial.state) > beforePaired) {
        cur = trial.state;
        outMoves.push(...trial.moves);
        progressed = true;
        break;
      }
    }

    if (!progressed) {
      // Flipper partnerEdge pour changer l'orientation relative puis apparier !
      const flipped = flipSingleEdgeWingsClean(cur, 4, partnerEdge);
      const nextPartnerSlot = partnerSlot === partnerEdge.w0 ? partnerEdge.w1 : partnerEdge.w0;
      const afterFlip = [
        [targetEdge.w1, nextPartnerSlot],
        [targetEdge.w0, nextPartnerSlot],
        [targetEdge.w1, partnerSlot],
        [targetEdge.w0, partnerSlot]
      ];
      for (const [slotA, slotB] of afterFlip) {
        const trial = swapTwoWingsClean(flipped.state, 4, slotA, slotB);
        if (countPaired(trial.state) > beforePaired) {
          cur = trial.state;
          outMoves.push(...flipped.moves, ...trial.moves);
          progressed = true;
          break;
        }
      }
    }

    if (!progressed) {
      throw new Error(`Impossible d'apparier l'arête ${targetEdge.name} (4x4).`);
    }
  }

  return { state: cur, moves: simplifyMoves(outMoves) };
}

function areAllCenters4x4Solved(stickers) {
  for (let f = 0; f < 6; f++) {
    const ref = stickers[stickerIndex(4, f, 1, 1)];
    for (const [r, c] of CENTERS_4X4) {
      if (stickers[stickerIndex(4, f, r, c)] !== ref) return false;
    }
  }
  return true;
}

export function solve4x4Reduction(stickers4, { mode = 'short' } = {}) {
  const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (isNxNSolved(stickers4, 4)) {
    return {
      stages: [{ key: 'centers', label: 'Centres', labelKey: 'solver.stage.centers', phase: 'centers', moves: [] }],
      allMoves: [],
      totalMoves: 0,
      reduced3x3Facelets: extractReduced3x3Facelets(stickers4, 4),
      durationMs: 0
    };
  }

  const stages = [];
  let cur = stickers4.slice();

  // 1) Centres
  if (!areAllCenters4x4Solved(cur)) {
    const targetColors = pickBestTargetColors4x4(cur);
    const centersRes = solveCenterOrbit({
      stickers: cur,
      size: 4,
      targetColors,
      coords: CENTERS_4X4,
      adjAlg: "2R U 2R' U' 2L' U 2R U' 2L 2R'",
      adjTargetSlot: [1, 1],
      adjSourceSlot: [1, 1],
      oppAlg: "2R2 U' 2L2 U 2R2 U' 2L2 U",
      oppTargetSlot: [1, 2],
      oppSourceSlot: [1, 1]
    });
    cur = centersRes.state;
    stages.push({
      key: 'centers',
      label: 'Centres',
      labelKey: 'solver.stage.centers',
      phase: 'centers',
      moves: centersRes.moves
    });
  }

  // 2) Arêtes
  const edgesRes = pairAllEdges4x4(cur);
  cur = edgesRes.state;
  if (edgesRes.moves.length > 0) {
    stages.push({
      key: 'edges',
      label: 'Arêtes',
      labelKey: 'solver.stage.edges',
      phase: 'edges',
      moves: edgesRes.moves
    });
  }

  // 3) Mode court : corriger parités OLL/PLL puis renvoyer le 3x3 réduit pour Kociemba
  if (mode === 'short') {
    const parityMoves = [];
    let reduced = extractReduced3x3Facelets(cur, 4);
    let data3 = extract3x3Data(reduced);

    if (data3.edgeOriSum % 2 !== 0) {
      cur = applyMovesToStickers(cur, 4, OLL_PARITY_4X4);
      parityMoves.push(...OLL_PARITY_4X4);
      reduced = extractReduced3x3Facelets(cur, 4);
      data3 = extract3x3Data(reduced);
    }

    if (data3.cornerParity !== data3.edgeParity) {
      cur = applyMovesToStickers(cur, 4, PLL_PARITY_4X4);
      parityMoves.push(...PLL_PARITY_4X4);
      reduced = extractReduced3x3Facelets(cur, 4);
      data3 = extract3x3Data(reduced);
    }

    if (data3.error || data3.edgeOriSum % 2 !== 0 || data3.cornerParity !== data3.edgeParity) {
      throw new Error('La réduction 4x4 a produit un état 3x3 invalide.');
    }

    if (parityMoves.length > 0) {
      stages.push({
        key: 'parity',
        label: 'Parité',
        labelKey: 'solver.stage.parity',
        phase: 'parity',
        moves: parityMoves
      });
    }

    const allMoves = stages.flatMap((s) => s.moves);
    const durationMs = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - start);
    return {
      stages,
      allMoves,
      totalMoves: allMoves.length,
      reduced3x3Facelets: reduced,
      durationMs
    };
  }

  // 4) Mode pédagogique : Réduction + CFOP (avec hooks parité OLL/PLL)
  const initial3x3 = extractReduced3x3Facelets(cur, 4);
  const cfopRes = solve3x3Cfop(initial3x3, {
    flipWhiteDown: true,
    skipFinalCheck: true,
    onBeforeOll: (canonArr) => {
      const d = extract3x3Data(canonArr);
      if (d.edgeOriSum % 2 !== 0) {
        const next = canonArr.slice();
        // Flip pur de l'arête UF (7 <-> 19) dans le modèle 3x3 virtuel
        const tmp = next[7];
        next[7] = next[19];
        next[19] = tmp;
        return {
          moves: OLL_PARITY_4X4,
          nextCanonState: next,
          label: 'Parité OLL',
          labelKey: 'solver.stage.ollParity'
        };
      }
      return null;
    },
    onBeforePll: (canonArr) => {
      const d = extract3x3Data(canonArr);
      if (d.cornerParity !== d.edgeParity) {
        const next = canonArr.slice();
        // Échange pur des arêtes UF (7, 19) <-> UB (1, 46) dans le modèle 3x3 virtuel
        const tmpU = next[7];
        next[7] = next[1];
        next[1] = tmpU;
        const tmpS = next[19];
        next[19] = next[46];
        next[46] = tmpS;
        return {
          moves: PLL_PARITY_4X4,
          nextCanonState: next,
          label: 'Parité PLL',
          labelKey: 'solver.stage.pllParity'
        };
      }
      return null;
    }
  });

  stages.push(...cfopRes.stages);
  const allMoves = stages.flatMap((s) => s.moves);
  const finalCheck = applyMovesToStickers(stickers4, 4, allMoves);
  if (!isNxNSolved(finalCheck, 4)) {
    throw new Error('Échec de vérification de la solution 4x4 Réduction + CFOP.');
  }

  const durationMs = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - start);
  return {
    stages,
    allMoves,
    totalMoves: allMoves.length,
    durationMs
  };
}
