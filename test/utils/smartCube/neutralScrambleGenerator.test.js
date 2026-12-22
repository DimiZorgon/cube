import { describe, it, expect } from 'vitest';
import {
  normalizeSolverMoves,
  generateNeutralCaseScramble
} from '../../../src/utils/smartCube/neutralScrambleGenerator.js';
import { getAllQuizCases } from '../../../src/utils/smartCube/quizCaseCatalog.js';
import { CubeStateSimulator, SOLVED_FACELETS } from '../../../src/utils/cubeMath.js';
import { identifyOllCase, identifyPllCase } from '../../../src/utils/smartCube/cfopCaseIdentifier.js';
import { isF2LSolved, isOLLSolved } from '../../../src/utils/smartCube/solvePhaseDetector.js';

describe('neutralScrambleGenerator', () => {
  it('normalise les tokens externes purs', () => {
    expect(normalizeSolverMoves("R2' U’ F'  L2")).toEqual(['R2', "U'", "F'", 'L2']);
  });

  it('génère des scrambles neutres exacts pour OLL et PLL', async () => {
    const all = getAllQuizCases();
    const sune = all.find(c => c.id === 'foll_27');
    const pllT = all.find(c => c.id === 'pll_t');
    const pllGa = all.find(c => c.id === 'pll_ga');

    const resOll = await generateNeutralCaseScramble(sune, {
      preAuf: 'U',
      postAuf: 'U2',
      randomPllAlg: pllT.alg
    });
    expect(resOll.tokens.length).toBeGreaterThan(0);
    const simOll = new CubeStateSimulator(SOLVED_FACELETS);
    simOll.applyMoves(resOll.tokens);
    expect(isF2LSolved(simOll.getFaceletString(), 'D')).toBe(true);
    expect(identifyOllCase(simOll.getFaceletString(), 'D')).toBe('foll_27');

    for (const pll of [pllT, pllGa]) {
      const resPll = await generateNeutralCaseScramble(pll, { preAuf: "U'", postAuf: 'U' });
      expect(resPll.tokens.length).toBeGreaterThan(0);
      const simPll = new CubeStateSimulator(SOLVED_FACELETS);
      simPll.applyMoves(resPll.tokens);
      expect(isOLLSolved(simPll.getFaceletString(), 'D')).toBe(true);
      expect(identifyPllCase(simPll.getFaceletString(), 'D')).toBe(pll.id);
    }
  });
});
