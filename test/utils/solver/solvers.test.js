import { describe, it, expect } from 'vitest';
import {
  createSolvedStickers,
  applyMovesToStickers,
  isNxNSolved,
  generateRandomScrambleForSize
} from '../../../src/utils/solver/cubeStateNxN.js';
import { solveCubeAsync } from '../../../src/utils/solver/solverClient.js';

function createSeededRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('solveurs multi-tailles (8 combinaisons taille × mode)', () => {
  it('résout 2x2 en mode court (<= 11 HTM) et pédagogique (Ortega)', async () => {
    const rng = createSeededRng(202601);
    for (let i = 0; i < 3; i++) {
      const scrambled = applyMovesToStickers(
        createSolvedStickers(2),
        2,
        generateRandomScrambleForSize(2, rng)
      );
      const shortRes = await solveCubeAsync({ size: 2, mode: 'short', stickers: scrambled });
      expect(shortRes.totalMoves).toBeLessThanOrEqual(11);
      expect(isNxNSolved(applyMovesToStickers(scrambled, 2, shortRes.allMoves), 2)).toBe(true);

      const pedRes = await solveCubeAsync({ size: 2, mode: 'pedagogical', stickers: scrambled });
      expect(pedRes.stages.length).toBeGreaterThanOrEqual(1);
      expect(isNxNSolved(applyMovesToStickers(scrambled, 2, pedRes.allMoves), 2)).toBe(true);
    }
  });

  it('résout 3x3 en mode court (Kociemba <= 25 HTM) et pédagogique (CFOP)', async () => {
    const rng = createSeededRng(202602);
    for (let i = 0; i < 3; i++) {
      const scrambled = applyMovesToStickers(
        createSolvedStickers(3),
        3,
        generateRandomScrambleForSize(3, rng)
      );
      const shortRes = await solveCubeAsync({ size: 3, mode: 'short', stickers: scrambled });
      expect(shortRes.totalMoves).toBeLessThanOrEqual(25);
      expect(isNxNSolved(applyMovesToStickers(scrambled, 3, shortRes.allMoves), 3)).toBe(true);

      const pedRes = await solveCubeAsync({ size: 3, mode: 'pedagogical', stickers: scrambled });
      expect(pedRes.stages.map((s) => s.key)).toEqual(['cross', 'f2l', 'oll', 'pll']);
      expect(isNxNSolved(applyMovesToStickers(scrambled, 3, pedRes.allMoves), 3)).toBe(true);
    }
  });

  it('résout 4x4 en mode court (réduction + Kociemba) et pédagogique (réduction + CFOP) incluant parités', async () => {
    const rng = createSeededRng(202603);
    for (let i = 0; i < 2; i++) {
      const scrambled = applyMovesToStickers(
        createSolvedStickers(4),
        4,
        generateRandomScrambleForSize(4, rng)
      );
      const shortRes = await solveCubeAsync({ size: 4, mode: 'short', stickers: scrambled });
      expect(shortRes.stages.some((s) => s.key === 'centers')).toBe(true);
      expect(shortRes.stages.some((s) => s.key === 'edges')).toBe(true);
      expect(shortRes.stages.some((s) => s.key === 'kociemba')).toBe(true);
      expect(isNxNSolved(applyMovesToStickers(scrambled, 4, shortRes.allMoves), 4)).toBe(true);

      const pedRes = await solveCubeAsync({ size: 4, mode: 'pedagogical', stickers: scrambled });
      expect(pedRes.stages.some((s) => s.key === 'centers')).toBe(true);
      expect(pedRes.stages.some((s) => s.key === 'edges')).toBe(true);
      expect(pedRes.stages.some((s) => s.key === 'cross')).toBe(true);
      expect(pedRes.stages.some((s) => s.key === 'f2l')).toBe(true);
      expect(isNxNSolved(applyMovesToStickers(scrambled, 4, pedRes.allMoves), 4)).toBe(true);
    }

    // Cas explicite avec double parité OLL + PLL
    const parityScrambled = applyMovesToStickers(
      createSolvedStickers(4),
      4,
      "2R2 B2 U2 2L U2 2R' U2 2R U2 F2 2R F2 2L' B2 2R2 2R2 U2 2R2 Uw2 2R2 2U2".split(' ')
    );
    const parityRes = await solveCubeAsync({ size: 4, mode: 'pedagogical', stickers: parityScrambled });
    expect(isNxNSolved(applyMovesToStickers(parityScrambled, 4, parityRes.allMoves), 4)).toBe(true);
  });

  it('résout 5x5 en mode court (réduction + Kociemba) et pédagogique (réduction + CFOP)', async () => {
    const rng = createSeededRng(202604);
    for (let i = 0; i < 2; i++) {
      const scrambled = applyMovesToStickers(
        createSolvedStickers(5),
        5,
        generateRandomScrambleForSize(5, rng)
      );
      const shortRes = await solveCubeAsync({ size: 5, mode: 'short', stickers: scrambled });
      expect(shortRes.stages.some((s) => s.key === 'centers')).toBe(true);
      expect(shortRes.stages.some((s) => s.key === 'kociemba')).toBe(true);
      expect(isNxNSolved(applyMovesToStickers(scrambled, 5, shortRes.allMoves), 5)).toBe(true);

      const pedRes = await solveCubeAsync({ size: 5, mode: 'pedagogical', stickers: scrambled });
      expect(pedRes.stages.some((s) => s.key === 'centers')).toBe(true);
      expect(pedRes.stages.some((s) => s.key === 'cross')).toBe(true);
      expect(pedRes.stages.some((s) => s.key === 'f2l')).toBe(true);
      expect(isNxNSolved(applyMovesToStickers(scrambled, 5, pedRes.allMoves), 5)).toBe(true);
    }

    // Cas explicite avec parité d'arête 5x5
    const edgeParity = applyMovesToStickers(
      createSolvedStickers(5),
      5,
      "2R2 B2 U2 2L U2 2R' U2 2R U2 F2 2R F2 2L' B2 2R2".split(' ')
    );
    const epRes = await solveCubeAsync({ size: 5, mode: 'pedagogical', stickers: edgeParity });
    expect(isNxNSolved(applyMovesToStickers(edgeParity, 5, epRes.allMoves), 5)).toBe(true);
  });

  it('gère les cubes déjà résolus (0 coup) et rejette les états invalides', async () => {
    for (const size of [2, 3, 4, 5]) {
      const res = await solveCubeAsync({ size, mode: 'pedagogical', stickers: createSolvedStickers(size) });
      expect(res.totalMoves).toBe(0);
    }

    const bad = createSolvedStickers(3);
    bad[0] = 'R';
    await expect(solveCubeAsync({ size: 3, mode: 'short', stickers: bad })).rejects.toThrow(/invalide/i);
  });
});
