import { describe, it, expect } from 'vitest';
import {
  resolveCanonicalCfopCaseId,
  identifyOllCase,
  identifyPllCase,
  detectSolveCases,
  getCfopLookupStats
} from '../../../src/utils/smartCube/cfopCaseIdentifier.js';
import { CubeStateSimulator, SOLVED_FACELETS } from '../../../src/utils/cubeMath.js';
import { invertAlgo } from '../../../src/utils/algoParser.js';
import { CFOP_DATA } from '../../../src/data/cfopData.js';

describe('cfopCaseIdentifier', () => {
  it('canonicalise les IDs 2-Look OLL vers Full OLL', () => {
    expect(resolveCanonicalCfopCaseId('oll_21')).toBe('foll_21');
    expect(resolveCanonicalCfopCaseId('oll_27')).toBe('foll_27');
    expect(resolveCanonicalCfopCaseId('2oll_line')).toBe('foll_45');
    expect(resolveCanonicalCfopCaseId('2oll_l')).toBe('foll_44');
    expect(resolveCanonicalCfopCaseId('2oll_dot')).toBe('foll_2');
    expect(resolveCanonicalCfopCaseId('foll_45')).toBe('foll_45');
    expect(resolveCanonicalCfopCaseId('pll_t')).toBe('pll_t');
  });

  it('possède 57 signatures OLL et 21 signatures PLL uniques', () => {
    const stats = getCfopLookupStats();
    expect(stats.ollCount).toBe(57);
    expect(stats.pllCount).toBe(21);
  });

  it('identifie les 21 PLL et les 57 OLL avec invariance AUF', () => {
    for (const group of CFOP_DATA.PLL) {
      for (const c of group.cases) {
        for (const auf of ['', 'U', 'U2', "U'"]) {
          const sim = new CubeStateSimulator(SOLVED_FACELETS);
          sim.applyMoves(invertAlgo(c.alg, true));
          if (auf) sim.applyMove(auf);
          expect(identifyPllCase(sim.getFaceletString(), 'D')).toBe(c.id);
        }
      }
    }

    for (const group of CFOP_DATA.OLL) {
      for (const c of group.cases) {
        for (const auf of ['', 'U', 'U2', "U'"]) {
          const sim = new CubeStateSimulator(SOLVED_FACELETS);
          sim.applyMoves(invertAlgo(c.alg, true));
          if (auf) sim.applyMove(auf);
          expect(identifyOllCase(sim.getFaceletString(), 'D')).toBe(c.id);
        }
      }
    }
  });

  it('supporte crossFace = U (retourné z2) et détecte OLL+PLL dans detectSolveCases', () => {
    const pllT = CFOP_DATA.PLL.flatMap(g => g.cases).find(c => c.id === 'pll_t');
    const sim = new CubeStateSimulator(SOLVED_FACELETS);
    sim.applyMoves(invertAlgo(pllT.alg, true));
    sim.applyMove('z2');
    expect(identifyPllCase(sim.getFaceletString(), 'U')).toBe('pll_t');

    const oll27 = CFOP_DATA.OLL.flatMap(g => g.cases).find(c => c.id === 'foll_27');
    const ollInv = invertAlgo(oll27.alg, true).split(/\s+/).filter(Boolean);
    const pllInv = invertAlgo(pllT.alg, true).split(/\s+/).filter(Boolean);
    const scramble = [...pllInv, ...ollInv, 'R'].join(' ');
    const ollMoves = oll27.alg.split(/\s+/).filter(Boolean);
    const pllMoves = pllT.alg.split(/\s+/).filter(Boolean);
    const solveSeq = ["R'", ...ollMoves, ...pllMoves];
    const moveTimings = solveSeq.map((m, i) => ({ move: m, relMs: i * 100, stepTime: 100 }));
    const detected = detectSolveCases(
      scramble,
      moveTimings,
      { f2l: { endMoveIndex: 0 }, oll: { endMoveIndex: ollMoves.length } },
      'D'
    );
    expect(detected.ollId).toBe('foll_27');
    expect(detected.pllId).toBe('pll_t');
  });

  it('retourne null en cas de skip (face U monochrome / cube résolu)', () => {
    expect(identifyOllCase(SOLVED_FACELETS, 'D')).toBeNull();
    expect(identifyPllCase(SOLVED_FACELETS, 'D')).toBeNull();
  });
});
