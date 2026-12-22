// src/utils/solver/solver5x5.js
// Solveur 5x5 par réduction (Centres X -> Centres T -> Arêtes/Tredges + Parité -> Kociemba ou CFOP).

import {
  FACES,
  isNxNSolved,
  applyMovesToStickers,
  extractReduced3x3Facelets,
  simplifyMoves,
  stickerIndex
} from './cubeStateNxN.js';
import { extract3x3Data } from './cubeValidator.js';
import {
  solveCenterOrbit,
  getEdgeWingSlots,
  isEdgePairedClean,
  swapTwoWingsClean,
  flipSingleEdgeWingsClean
} from './nxnReductionHelpers.js';
import { solve3x3Cfop } from './solver3x3.js';

const X_CENTERS_5X5 = Object.freeze([[1, 1], [1, 3], [3, 1], [3, 3]]);
const T_CENTERS_5X5 = Object.freeze([[1, 2], [2, 1], [2, 3], [3, 2]]);

function getFixedCenterColors5x5(stickers) {
  const out = {};
  for (let f = 0; f < 6; f++) {
    out[FACES[f]] = stickers[stickerIndex(5, f, 2, 2)];
  }
  return out;
}

function areOrbitSolved5x5(stickers, coords, targetColors) {
  for (let f = 0; f < 6; f++) {
    const want = targetColors[FACES[f]];
    for (const [r, c] of coords) {
      if (stickers[stickerIndex(5, f, r, c)] !== want) return false;
    }
  }
  return true;
}

function pairAllTredges5x5(stickers) {
  const edges = getEdgeWingSlots(5);
  let cur = stickers.slice();
  const edgeSteps = [];
  const pushOp = (kind, moves) => {
    if (!moves || moves.length === 0) return;
    const last = edgeSteps[edgeSteps.length - 1];
    if (last && last.kind === kind) {
      last.moves.push(...moves);
    } else {
      edgeSteps.push({ kind, moves: [...moves] });
    }
  };

  const colorPairKey = (a, b) => (a < b ? `${a}${b}` : `${b}${a}`);

  const countWingsMatched = (st) => {
    let matched = 0;
    for (const e of edges) {
      const [am, bm] = e.mid;
      const mKey = colorPairKey(st[am], st[bm]);
      for (const slot of [e.w0, e.w1]) {
        const wKey = colorPairKey(st[slot[0]], st[slot[1]]);
        if (wKey === mKey && st[slot[0]] === st[am] && st[slot[1]] === st[bm]) {
          matched += 1;
        }
      }
    }
    return matched;
  };

  let guard = 0;
  while (countWingsMatched(cur) < 24) {
    guard += 1;
    if (guard > 60) {
      throw new Error('Blocage lors de l’appariement des tredges 5x5.');
    }

    const beforeMatched = countWingsMatched(cur);

    // 1) Trouver une arête dont au moins une aile n'est pas encore correctement appariée au midge
    let progressed = false;

    for (const targetEdge of edges) {
      const [am, bm] = targetEdge.mid;
      const mA = cur[am];
      const mB = cur[bm];
      const mKey = colorPairKey(mA, mB);

      const wrongSlots = [targetEdge.w0, targetEdge.w1].filter(
        ([sa, sb]) => cur[sa] !== mA || cur[sb] !== mB
      );
      if (wrongSlots.length === 0) continue;

      // Chercher une aile portant le même duo de couleurs qui est actuellement MAL placée
      const candidateWingSlots = [];
      for (const e of edges) {
        const [emA, emB] = e.mid;
        for (const slot of [e.w0, e.w1]) {
          const [sa, sb] = slot;
          if (colorPairKey(cur[sa], cur[sb]) !== mKey) continue;
          // Ignorer une aile déjà parfaitement résolue sur son propre midge
          if (cur[sa] === cur[emA] && cur[sb] === cur[emB]) continue;
          candidateWingSlots.push({ edge: e, slot });
        }
      }

      // Cas spécial : parité d'arête 5x5 (les 2 ailes sont déjà sur targetEdge mais inversées !)
      const selfParity =
        wrongSlots.length === 2 &&
        colorPairKey(cur[targetEdge.w0[0]], cur[targetEdge.w0[1]]) === mKey &&
        colorPairKey(cur[targetEdge.w1[0]], cur[targetEdge.w1[1]]) === mKey &&
        cur[targetEdge.w0[0]] === mB && cur[targetEdge.w0[1]] === mA &&
        cur[targetEdge.w1[0]] === mB && cur[targetEdge.w1[1]] === mA;

      if (selfParity) {
        const flipped = flipSingleEdgeWingsClean(cur, 5, targetEdge);
        if (countWingsMatched(flipped.state) > beforeMatched) {
          cur = flipped.state;
          pushOp('parity', flipped.moves);
          progressed = true;
          break;
        }
      }

      // Essayer d'échanger directement une wrongSlot avec une candidateWingSlot sur une autre arête
      for (const wrongSlot of wrongSlots) {
        for (const cand of candidateWingSlots) {
          if (cand.edge.id === targetEdge.id) continue;
          const trial = swapTwoWingsClean(cur, 5, wrongSlot, cand.slot);
          if (countWingsMatched(trial.state) > beforeMatched) {
            cur = trial.state;
            pushOp('edges', trial.moves);
            progressed = true;
            break;
          }
        }
        if (progressed) break;
      }

      if (progressed) break;
    }

    if (!progressed) {
      // Deuxième passe : conjuguer par flip(e2) -> swap(ws, s2) -> flip(e2) pour ne casser aucune aile déjà résolue sur e2 !
      for (const targetEdge of edges) {
        if (isEdgePairedClean(cur, targetEdge, 5)) continue;
        const flippedSelf = flipSingleEdgeWingsClean(cur, 5, targetEdge);
        if (countWingsMatched(flippedSelf.state) > beforeMatched) {
          cur = flippedSelf.state;
          pushOp('parity', flippedSelf.moves);
          progressed = true;
          break;
        }

        const [am, bm] = targetEdge.mid;
        const mKey = colorPairKey(cur[am], cur[bm]);
        const wrongSlots = [targetEdge.w0, targetEdge.w1].filter(
          ([sa, sb]) => cur[sa] !== cur[am] || cur[sb] !== cur[bm]
        );
        for (const e2 of edges) {
          if (e2.id === targetEdge.id || isEdgePairedClean(cur, e2, 5)) continue;
          for (const slot2 of [e2.w0, e2.w1]) {
            if (colorPairKey(cur[slot2[0]], cur[slot2[1]]) !== mKey) continue;
            const [e2a, e2b] = e2.mid;
            if (cur[slot2[0]] === cur[e2a] && cur[slot2[1]] === cur[e2b]) continue;

            const f2 = flipSingleEdgeWingsClean(cur, 5, e2);
            const swappedSlot2 = slot2 === e2.w0 ? e2.w1 : e2.w0;
            for (const ws of wrongSlots) {
              const swapped = swapTwoWingsClean(f2.state, 5, ws, swappedSlot2);
              const unflipped = flipSingleEdgeWingsClean(swapped.state, 5, e2);
              if (countWingsMatched(unflipped.state) > beforeMatched) {
                cur = unflipped.state;
                pushOp('edges', [...f2.moves, ...swapped.moves, ...unflipped.moves]);
                progressed = true;
                break;
              }
              if (countWingsMatched(swapped.state) > beforeMatched) {
                cur = swapped.state;
                pushOp('edges', [...f2.moves, ...swapped.moves]);
                progressed = true;
                break;
              }
            }
            if (progressed) break;
          }
          if (progressed) break;
        }
        if (progressed) break;
      }
    }

    if (!progressed) {
      const rem = edges.filter((e) => !isEdgePairedClean(cur, e, 5)).map((e) => {
        const [am, bm] = e.mid;
        return `${e.name}[mid=${cur[am]}${cur[bm]},w0=${cur[e.w0[0]]}${cur[e.w0[1]]},w1=${cur[e.w1[0]]}${cur[e.w1[1]]}]`;
      });
      throw new Error(`Impossible de progresser sur l’appariement des arêtes 5x5 (${countWingsMatched(cur)}/24): ${rem.join(' ')}`);
    }
  }

  return {
    state: cur,
    stages: edgeSteps
      .map((step, idx) => ({
        key: step.kind === 'parity' ? `parity_${idx}` : `edges_${idx}`,
        label: step.kind === 'parity' ? 'Parité d’arête' : 'Arêtes',
        labelKey: step.kind === 'parity' ? 'solver.stage.edgeParity' : 'solver.stage.edges',
        phase: step.kind === 'parity' ? 'parity' : 'edges',
        moves: simplifyMoves(step.moves)
      }))
      .filter((s) => s.moves.length > 0)
  };
}

export function solve5x5Reduction(stickers5, { mode = 'short' } = {}) {
  const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (isNxNSolved(stickers5, 5)) {
    return {
      stages: [{ key: 'centers', label: 'Centres', labelKey: 'solver.stage.centers', phase: 'centers', moves: [] }],
      allMoves: [],
      totalMoves: 0,
      reduced3x3Facelets: extractReduced3x3Facelets(stickers5, 5),
      durationMs: 0
    };
  }

  const stages = [];
  let cur = stickers5.slice();
  const targetColors = getFixedCenterColors5x5(cur);

  // 1) Centres (X-centres puis T-centres)
  const centerMoves = [];
  if (!areOrbitSolved5x5(cur, X_CENTERS_5X5, targetColors)) {
    const xRes = solveCenterOrbit({
      stickers: cur,
      size: 5,
      targetColors,
      coords: X_CENTERS_5X5,
      adjAlg: "2R U 2R' U' 2L' U 2R U' 2L 2R'",
      adjTargetSlot: [1, 1],
      adjSourceSlot: [1, 1],
      oppAlg: "2R2 U' 2L2 U 2R2 U' 2L2 U",
      oppTargetSlot: [1, 3],
      oppSourceSlot: [1, 1]
    });
    cur = xRes.state;
    centerMoves.push(...xRes.moves);
  }

  if (!areOrbitSolved5x5(cur, T_CENTERS_5X5, targetColors)) {
    // M = 3Lw Lw', M' = 3Lw' Lw, M2 = 3Lw2 Lw2 (compatible conjugaison mapMovesByRotMap)
    const tRes = solveCenterOrbit({
      stickers: cur,
      size: 5,
      targetColors,
      coords: T_CENTERS_5X5,
      adjAlg: "2R U 2R' U' 3Lw' Lw U 2R U' 3Lw Lw' 2R'",
      adjTargetSlot: [1, 2],
      adjSourceSlot: [1, 2],
      oppAlg: "2R2 U' 3Lw2 Lw2 U 2R2 U' 3Lw2 Lw2 U",
      oppTargetSlot: [2, 3],
      oppSourceSlot: [1, 2]
    });
    cur = tRes.state;
    centerMoves.push(...tRes.moves);
  }

  if (centerMoves.length > 0) {
    stages.push({
      key: 'centers',
      label: 'Centres',
      labelKey: 'solver.stage.centers',
      phase: 'centers',
      moves: simplifyMoves(centerMoves)
    });
  }

  // 2) Tredges + Parité d'arête (ordre chronologique strict)
  const edgesRes = pairAllTredges5x5(cur);
  cur = edgesRes.state;
  stages.push(...edgesRes.stages);

  const reduced = extractReduced3x3Facelets(cur, 5);
  const data3 = extract3x3Data(reduced);
  if (data3.error || data3.edgeOriSum % 2 !== 0 || data3.cornerParity !== data3.edgeParity) {
    throw new Error('La réduction 5x5 a produit un état 3x3 invalide.');
  }

  if (mode === 'short') {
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

  // 3) Mode pédagogique : enchaîner CFOP
  const cfopRes = solve3x3Cfop(reduced, { flipWhiteDown: true });
  stages.push(...cfopRes.stages);

  const allMoves = stages.flatMap((s) => s.moves);
  const finalCheck = applyMovesToStickers(stickers5, 5, allMoves);
  if (!isNxNSolved(finalCheck, 5)) {
    throw new Error('Échec de vérification de la solution 5x5 Réduction + CFOP.');
  }

  const durationMs = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - start);
  return {
    stages,
    allMoves,
    totalMoves: allMoves.length,
    durationMs
  };
}
