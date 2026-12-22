import { describe, it, expect } from 'vitest';
import { solveOptimalCross } from '../../../src/utils/smartCube/optimalCrossSolver.js';
import { CubeStateSimulator, SOLVED_FACELETS } from '../../../src/utils/cubeMath.js';
import { isCrossSolved } from '../../../src/utils/smartCube/solvePhaseDetector.js';

describe('optimalCrossSolver', () => {
  it('résout une croix déjà faite en 0 coup', () => {
    const res = solveOptimalCross('', 'U');
    expect(res.moveCount).toBe(0);
    expect(res.moves).toEqual([]);
    expect(res.face).toBe('U');
  });

  it('trouve une solution optimale <= longueur du scramble (face U et face D)', () => {
    const cases = [
      { scramble: 'R', maxMoves: 1 },
      { scramble: "F U R'", maxMoves: 3 },
      { scramble: "R U F' L D2", maxMoves: 5 },
      { scramble: "D2 F' R2 U B' L2 F R U' D L B2 R2 F' D2", maxMoves: 8 },
      { scramble: "L2 B2 U' F2 D R2 U2 L2 D2 R' B' L U' F D2 R F2", maxMoves: 8 }
    ];

    for (const { scramble, maxMoves } of cases) {
      const resU = solveOptimalCross(scramble, 'U');
      expect(resU.moveCount).toBeLessThanOrEqual(maxMoves);
      const simU = new CubeStateSimulator(SOLVED_FACELETS);
      simU.applyMoves(scramble);
      simU.applyMoves(resU.moves);
      expect(isCrossSolved(simU.getFaceletString(), 'U')).toBe(true);

      const resD = solveOptimalCross(scramble, 'D');
      expect(resD.moveCount).toBeLessThanOrEqual(maxMoves);
      const simD = new CubeStateSimulator(SOLVED_FACELETS);
      simD.applyMoves(scramble);
      simD.applyMoves(resD.moves);
      expect(isCrossSolved(simD.getFaceletString(), 'D')).toBe(true);
    }
  });
});
