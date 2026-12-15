import { describe, it, expect } from 'vitest';
import { SOLVED_FACELETS, CubeStateSimulator } from '../../../src/utils/cubeMath.js';
import {
  normalizeStage,
  isF2LStageCompleted,
  isOLLStageCompleted,
  isPLLStageCompleted,
  isStageObjectiveMet,
} from '../../../src/utils/smartCube/stageCompletion.js';

describe('stageCompletion', () => {
  it('normalise les noms d étapes CFOP', () => {
    expect(normalizeStage('F2L')).toBe('f2l');
    expect(normalizeStage('2-Look OLL')).toBe('oll');
    expect(normalizeStage('PLL Perm')).toBe('pll');
    expect(normalizeStage('other')).toBe('unknown');
    expect(normalizeStage(null)).toBe('unknown');
  });

  it('évalue F2L, OLL et PLL sur cube résolu et non résolu', () => {
    expect(isF2LStageCompleted(SOLVED_FACELETS)).toBe(true);
    expect(isOLLStageCompleted(SOLVED_FACELETS)).toBe(true);
    expect(isPLLStageCompleted(SOLVED_FACELETS)).toBe(true);

    const sim = new CubeStateSimulator();
    sim.applyMoves("R U R' U'");
    const scrambled = sim.getFaceletString();

    expect(isPLLStageCompleted(scrambled)).toBe(false);
    expect(isOLLStageCompleted(scrambled)).toBe(false);
    expect(isF2LStageCompleted(scrambled, { slot: 'FR' })).toBe(false);

    // Un U simple garde F2L et OLL résolus mais casse PLL
    const simU = new CubeStateSimulator();
    simU.applyMove('U');
    const afterU = simU.getFaceletString();
    expect(isF2LStageCompleted(afterU)).toBe(true);
    expect(isOLLStageCompleted(afterU)).toBe(true);
    expect(isPLLStageCompleted(afterU)).toBe(false);
  });

  it('retourne le statut structuré via isStageObjectiveMet', () => {
    expect(isStageObjectiveMet(null, 'pll').completed).toBe(false);
    expect(isStageObjectiveMet(SOLVED_FACELETS, 'pll')).toEqual({
      completed: true,
      stage: 'pll',
      reason: 'Cube is fully solved',
    });
    expect(isStageObjectiveMet(SOLVED_FACELETS, 'unknown').completed).toBe(false);
  });
});
