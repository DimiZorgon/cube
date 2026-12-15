import { describe, it, expect } from 'vitest';
import { SOLVED_FACELETS, CubeStateSimulator } from '../../../src/utils/cubeMath.js';
import {
  CFOP_PHASES,
  VALID_CROSS_FACES,
  F2L_SLOT_NAMES,
  F2L_SLOT_DEFINITIONS,
  isFaceMonochrome,
  isCrossSolved,
  isF2LSolved,
  isOLLSolved,
  isPLLSolved,
  detectSolvePhase,
  detectF2LSlots,
  detectActiveF2LCompletions,
  reconstructF2LBreakdown,
} from '../../../src/utils/smartCube/solvePhaseDetector.js';

describe('solvePhaseDetector', () => {
  it('expose les constantes CFOP et vérifie un cube résolu', () => {
    expect(CFOP_PHASES).toEqual(['cross', 'f2l', 'oll', 'pll', 'complete']);
    expect(VALID_CROSS_FACES).toHaveLength(6);
    expect(F2L_SLOT_NAMES).toEqual(['FR', 'FL', 'BR', 'BL']);
    expect(F2L_SLOT_DEFINITIONS.D.FR).toBeDefined();

    expect(isFaceMonochrome(SOLVED_FACELETS, 'U')).toBe(true);
    expect(isCrossSolved(SOLVED_FACELETS, 'D')).toBe(true);
    expect(isF2LSolved(SOLVED_FACELETS, 'D')).toBe(true);
    expect(isOLLSolved(SOLVED_FACELETS, 'D')).toBe(true);
    expect(isPLLSolved(SOLVED_FACELETS, 'D')).toBe(true);
    expect(detectSolvePhase(SOLVED_FACELETS, 'cross', 'D').phase).toBe('complete');
  });

  it('détecte les slots F2L et l avancement des phases sur un cube mélangé', () => {
    const sim = new CubeStateSimulator();
    sim.applyMoves("R U R' U'");
    const afterSexy = sim.getFaceletString();

    expect(isCrossSolved(afterSexy, 'D')).toBe(true);
    expect(isF2LSolved(afterSexy, 'D')).toBe(false);
    expect(detectSolvePhase(afterSexy, 'cross', 'D').phase).toBe('f2l');

    const slots = detectF2LSlots(afterSexy, 'D');
    expect(slots).toHaveLength(4);
    expect(slots.find((s) => s.slot === 'FR')?.solved).toBe(false);
    expect(slots.find((s) => s.slot === 'BL')?.solved).toBe(true);
  });

  it('détecte les complétions actives de F2L et reconstruit le breakdown', () => {
    const prevSlots = [
      { slot: 'FR', solved: false },
      { slot: 'FL', solved: true },
      { slot: 'BR', solved: true },
      { slot: 'BL', solved: true },
    ];
    const currSlots = [
      { slot: 'FR', solved: true },
      { slot: 'FL', solved: true },
      { slot: 'BR', solved: true },
      { slot: 'BL', solved: true },
    ];

    const completions = detectActiveF2LCompletions(prevSlots, currSlots, 1500, 1500, 1000);
    expect(completions).toHaveLength(1);
    expect(completions[0].slot).toBe('FR');
    expect(completions[0].durationMs).toBe(500);

    const breakdown = reconstructF2LBreakdown("R U R' U'", [
      { move: 'U', relMs: 100 },
      { move: 'R', relMs: 200 },
      { move: "U'", relMs: 300 },
      { move: "R'", relMs: 400 },
    ], 'D');
    expect(breakdown).toBeDefined();
  });
});
