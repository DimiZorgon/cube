import { describe, it, expect } from 'vitest';
import {
  solveOptimalCross,
  VALID_CROSS_FACES,
  X_CROSS_MAX_DEPTH
} from '../../../src/utils/smartCube/optimalCrossSolver.js';
import { solveOptimalCrossInWorker } from '../../../src/utils/smartCube/optimalCrossClient.js';
import { normalizeSolveAnalysis } from '../../../src/utils/smartCube/sessionStorage.js';
import { CubeStateSimulator, SOLVED_FACELETS } from '../../../src/utils/cubeMath.js';
import { isCrossSolved, detectF2LSlots } from '../../../src/utils/smartCube/solvePhaseDetector.js';

const CORNER_FACES = [
  { faces: ['U', 'F', 'R'], stickers: [8, 20, 9], centers: [4, 22, 13] },
  { faces: ['U', 'F', 'L'], stickers: [6, 18, 38], centers: [4, 22, 40] },
  { faces: ['U', 'B', 'R'], stickers: [2, 45, 11], centers: [4, 49, 13] },
  { faces: ['U', 'B', 'L'], stickers: [0, 47, 36], centers: [4, 49, 40] },
  { faces: ['D', 'F', 'R'], stickers: [29, 26, 15], centers: [31, 22, 13] },
  { faces: ['D', 'F', 'L'], stickers: [27, 24, 44], centers: [31, 22, 40] },
  { faces: ['D', 'B', 'R'], stickers: [35, 51, 17], centers: [31, 49, 13] },
  { faces: ['D', 'B', 'L'], stickers: [33, 53, 42], centers: [31, 49, 40] }
];

const EDGE_FACES = [
  { faces: ['U', 'F'], stickers: [7, 19], centers: [4, 22] },
  { faces: ['U', 'R'], stickers: [5, 10], centers: [4, 13] },
  { faces: ['U', 'B'], stickers: [1, 46], centers: [4, 49] },
  { faces: ['U', 'L'], stickers: [3, 37], centers: [4, 40] },
  { faces: ['D', 'F'], stickers: [28, 25], centers: [31, 22] },
  { faces: ['D', 'R'], stickers: [32, 16], centers: [31, 13] },
  { faces: ['D', 'B'], stickers: [34, 52], centers: [31, 49] },
  { faces: ['D', 'L'], stickers: [30, 43], centers: [31, 40] },
  { faces: ['F', 'L'], stickers: [21, 41], centers: [22, 40] },
  { faces: ['F', 'R'], stickers: [23, 12], centers: [22, 13] },
  { faces: ['B', 'R'], stickers: [48, 14], centers: [49, 13] },
  { faces: ['B', 'L'], stickers: [50, 39], centers: [49, 40] }
];

function isPhysicalSlotSolved(facelets, crossFace, slotName) {
  const [fA, fB] = slotName.split('');
  const corner = CORNER_FACES.find(
    (c) => c.faces.includes(crossFace) && c.faces.includes(fA) && c.faces.includes(fB)
  );
  const edge = EDGE_FACES.find(
    (e) => e.faces.includes(fA) && e.faces.includes(fB)
  );
  if (!corner || !edge) return false;
  const cornerOk = corner.stickers.every((s, idx) => facelets[s] === facelets[corner.centers[idx]]);
  const edgeOk = edge.stickers.every((s, idx) => facelets[s] === facelets[edge.centers[idx]]);
  return cornerOk && edgeOk;
}

describe('optimalCrossSolver', () => {
  it('résout une croix déjà faite en 0 coup sur toutes les 6 faces et en Color-Neutral', () => {
    for (const face of VALID_CROSS_FACES) {
      const res = solveOptimalCross('', face);
      expect(res.moveCount).toBe(0);
      expect(res.moves).toEqual([]);
      expect(res.face).toBe(face);
    }

    const cn = solveOptimalCross('', 'all');
    expect(cn.face).toBe('U');
    expect(cn.moveCount).toBe(0);
    expect(cn.moves).toEqual([]);
    expect(Object.keys(cn.byFace)).toHaveLength(6);
  });

  it('trouve une solution optimale sur les 6 faces (U, D, F, B, R, L)', () => {
    const cases = [
      { scramble: 'R', maxMoves: 1 },
      { scramble: "F U R'", maxMoves: 3 },
      { scramble: "R U F' L D2", maxMoves: 5 },
      { scramble: "D2 F' R2 U B' L2 F R U' D L B2 R2 F' D2", maxMoves: 8 },
      { scramble: "L2 B2 U' F2 D R2 U2 L2 D2 R' B' L U' F D2 R F2", maxMoves: 8 }
    ];

    for (const { scramble, maxMoves } of cases) {
      for (const face of VALID_CROSS_FACES) {
        const res = solveOptimalCross(scramble, face);
        expect(res.face).toBe(face);
        expect(res.moveCount).toBeLessThanOrEqual(maxMoves);
        expect(res.moves).toHaveLength(res.moveCount);

        const sim = new CubeStateSimulator(SOLVED_FACELETS);
        sim.applyMoves(scramble);
        sim.applyMoves(res.moves);
        expect(isCrossSolved(sim.getFaceletString(), face)).toBe(true);
      }
    }
  });

  it('sélectionne la meilleure face en mode Color-Neutral all avec tie-break déterministe', () => {
    // F laisse la face opposée B intacte (0 coup), B2 laisse F intacte (0 coup)
    const resF = solveOptimalCross('F2', 'all');
    expect(resF.face).toBe('B');
    expect(resF.moveCount).toBe(0);

    const resB = solveOptimalCross('B2', 'all');
    expect(resB.face).toBe('F');
    expect(resB.moveCount).toBe(0);

    // R L laisse R et L à 1 coup chacun -> tie-break 'R' avant 'L'
    const tieRL = solveOptimalCross('R L', 'all');
    expect(tieRL.face).toBe('R');
    expect(tieRL.moveCount).toBe(1);

    // U D laisse U et D à 1 coup chacun -> tie-break 'U' avant 'D'
    const tieUD = solveOptimalCross('U D', 'all');
    expect(tieUD.face).toBe('U');
    expect(tieUD.moveCount).toBe(1);

    // Vérifie que la face retournée par 'all' a bien le minimum des 6 faces et résout la croix
    const scramble = "R U F' D2 L B' R2";
    const cn = solveOptimalCross(scramble, 'all');
    const minCount = Math.min(...Object.values(cn.byFace).map((e) => e.moveCount));
    expect(cn.moveCount).toBe(minCount);
    expect(cn.byFace[cn.face].moveCount).toBe(minCount);

    const sim = new CubeStateSimulator(SOLVED_FACELETS);
    sim.applyMoves(scramble);
    sim.applyMoves(cn.moves);
    expect(isCrossSolved(sim.getFaceletString(), cn.face)).toBe(true);
  });

  it('résout une X-Cross bornée (<= 9 HTM) sur U, D et faces latérales avec vérification de slot', () => {
    // Setup d'un slot précis sur U (FR) et sur D (FR) via un scramble connu
    const uXCrossScramble = "R U R' U' F' U F";
    const resU = solveOptimalCross(uXCrossScramble, 'U', { mode: 'xcross' });
    expect(resU.mode).toBe('xcross');
    expect(resU.found).toBe(true);
    expect(resU.face).toBe('U');
    expect(resU.maxDepth).toBe(X_CROSS_MAX_DEPTH);
    expect(resU.moveCount).toBeLessThanOrEqual(X_CROSS_MAX_DEPTH);
    expect(resU.slot).toBeTruthy();
    expect(Object.keys(resU.bySlot)).toHaveLength(4);

    const simU = new CubeStateSimulator(SOLVED_FACELETS);
    simU.applyMoves(uXCrossScramble);
    simU.applyMoves(resU.moves);
    const afterU = simU.getFaceletString();
    expect(isCrossSolved(afterU, 'U')).toBe(true);
    expect(isPhysicalSlotSolved(afterU, 'U', resU.slot)).toBe(true);
    const uSlotStatus = detectF2LSlots(afterU, 'U').find((s) => s.slot === resU.slot);
    expect(uSlotStatus?.solved).toBe(true);

    // Test explicite sur D avec alignement exact F2L_SLOT_DEFINITIONS.D
    const dXCrossScramble = "R U R' F' U' F D";
    const resD = solveOptimalCross(dXCrossScramble, 'D', { mode: 'xcross' });
    expect(resD.found).toBe(true);
    expect(resD.face).toBe('D');
    expect(resD.moveCount).toBeLessThanOrEqual(X_CROSS_MAX_DEPTH);

    const simD = new CubeStateSimulator(SOLVED_FACELETS);
    simD.applyMoves(dXCrossScramble);
    simD.applyMoves(resD.moves);
    const afterD = simD.getFaceletString();
    expect(isCrossSolved(afterD, 'D')).toBe(true);
    expect(isPhysicalSlotSolved(afterD, 'D', resD.slot)).toBe(true);
    const dSlotStatus = detectF2LSlots(afterD, 'D').find((s) => s.slot === resD.slot);
    expect(dSlotStatus?.solved).toBe(true);

    // Test sur face latérale 'F'
    const fXCrossScramble = "R U' R' F2 U L";
    const resF = solveOptimalCross(fXCrossScramble, 'F', { mode: 'xcross' });
    expect(resF.found).toBe(true);
    expect(resF.face).toBe('F');
    expect(resF.moveCount).toBeLessThanOrEqual(X_CROSS_MAX_DEPTH);
    expect(['UR', 'UL', 'DR', 'DL']).toContain(resF.slot);

    const simF = new CubeStateSimulator(SOLVED_FACELETS);
    simF.applyMoves(fXCrossScramble);
    simF.applyMoves(resF.moves);
    const afterF = simF.getFaceletString();
    expect(isCrossSolved(afterF, 'F')).toBe(true);
    expect(isPhysicalSlotSolved(afterF, 'F', resF.slot)).toBe(true);
  });

  it('résout X-Cross Color-Neutral (face="all") et gère proprement found: false', () => {
    const scramble = "R U R' F' U' F";
    const cnX = solveOptimalCross(scramble, 'all', { mode: 'xcross' });
    expect(cnX.mode).toBe('xcross');
    expect(cnX.found).toBe(true);
    expect(VALID_CROSS_FACES).toContain(cnX.face);
    expect(cnX.moveCount).toBeLessThanOrEqual(X_CROSS_MAX_DEPTH);
    expect(Object.keys(cnX.byFace)).toHaveLength(6);

    const sim = new CubeStateSimulator(SOLVED_FACELETS);
    sim.applyMoves(scramble);
    sim.applyMoves(cnX.moves);
    const after = sim.getFaceletString();
    expect(isCrossSolved(after, cnX.face)).toBe(true);
    expect(isPhysicalSlotSolved(after, cnX.face, cnX.slot)).toBe(true);

    // Profondeur trop faible pour résoudre -> found: false propre sans timeout
    const deepScramble = "R U2 F' L D2 B2 R' U F2 L' D B'";
    const notFound = solveOptimalCross(deepScramble, 'all', { mode: 'xcross', maxDepth: 2 });
    expect(notFound.mode).toBe('xcross');
    expect(notFound.found).toBe(false);
    expect(notFound.moves).toEqual([]);
    expect(notFound.moveCount).toBeNull();
    expect(notFound.slot).toBeNull();

    // Scramble WCA complet à profondeur max 9 en CN ('all') termine bien sous le budget worker
    const t0 = Date.now();
    const fullWca = solveOptimalCross("D2 F' R2 U B' L2 F R U' D L B2 R2 F' D2", 'all', { mode: 'xcross' });
    const elapsedMs = Date.now() - t0;
    expect(elapsedMs).toBeLessThan(9500);
    expect(fullWca.mode).toBe('xcross');
    expect(fullWca.maxDepth).toBe(X_CROSS_MAX_DEPTH);
    if (fullWca.found) {
      expect(fullWca.moveCount).toBeLessThanOrEqual(X_CROSS_MAX_DEPTH);
      const simFull = new CubeStateSimulator(SOLVED_FACELETS);
      simFull.applyMoves("D2 F' R2 U B' L2 F R U' D L B2 R2 F' D2");
      simFull.applyMoves(fullWca.moves);
      const afterFull = simFull.getFaceletString();
      expect(isCrossSolved(afterFull, fullWca.face)).toBe(true);
      expect(isPhysicalSlotSolved(afterFull, fullWca.face, fullWca.slot)).toBe(true);
    }
  });

  it('supporte le client worker (fallback Node) pour CN et X-Cross', async () => {
    const resCn = await solveOptimalCrossInWorker('R', 'all');
    expect(resCn.face).toBe('L');
    expect(resCn.moveCount).toBe(0);

    const resX = await solveOptimalCrossInWorker("R U R'", 'U', { mode: 'xcross' });
    expect(resX.mode).toBe('xcross');
    expect(resX.found).toBe(true);
    expect(resX.moveCount).toBeLessThanOrEqual(3);
  });

  it('normalise les 6 faces et métadonnées X-Cross dans sessionStorage.normalizeSolveAnalysis', () => {
    const normalizedF = normalizeSolveAnalysis({
      optimalCross: {
        moves: ['F', "R'"],
        moveCount: 2,
        face: 'F'
      }
    });
    expect(normalizedF.optimalCross).toEqual({
      moves: ['F', "R'"],
      moveCount: 2,
      face: 'F'
    });

    const normalizedX = normalizeSolveAnalysis({
      optimalCross: {
        mode: 'xcross',
        found: true,
        face: 'R',
        slot: 'DF',
        moves: ['U', 'R2'],
        moveCount: 2,
        maxDepth: 9,
        byFace: {
          R: { face: 'R', found: true, slot: 'DF', moves: ['U', 'R2'], moveCount: 2 }
        },
        bySlot: {
          DF: { slot: 'DF', found: true, moves: ['U', 'R2'], moveCount: 2 }
        }
      }
    });
    expect(normalizedX.optimalCross.face).toBe('R');
    expect(normalizedX.optimalCross.mode).toBe('xcross');
    expect(normalizedX.optimalCross.slot).toBe('DF');
    expect(normalizedX.optimalCross.byFace.R.moveCount).toBe(2);
    expect(normalizedX.optimalCross.bySlot.DF.slot).toBe('DF');
  });
});
