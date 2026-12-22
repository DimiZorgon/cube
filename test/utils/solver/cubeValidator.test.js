import { describe, it, expect } from 'vitest';
import {
  createSolvedStickers,
  createBlankStickers,
  applyMovesToStickers,
  stickerIndex,
  generateRandomScrambleForSize
} from '../../../src/utils/solver/cubeStateNxN.js';
import { validateCubeStickers } from '../../../src/utils/solver/cubeValidator.js';
import { swapTwoWingsClean, getEdgeWingSlots } from '../../../src/utils/solver/nxnReductionHelpers.js';

function createSeededRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function swapStickers(stickers, i, j) {
  const next = stickers.slice();
  const tmp = next[i];
  next[i] = next[j];
  next[j] = tmp;
  return next;
}

describe('cubeValidator', () => {
  it('valide les états résolus et mélangés pour 2x2, 3x3, 4x4 et 5x5', () => {
    const rng = createSeededRng(424242);
    for (const size of [2, 3, 4, 5]) {
      expect(validateCubeStickers(size, createSolvedStickers(size)).valid).toBe(true);
      const scrambled = applyMovesToStickers(
        createSolvedStickers(size),
        size,
        generateRandomScrambleForSize(size, rng)
      );
      expect(validateCubeStickers(size, scrambled).valid).toBe(true);
    }
  });

  it('rejette les tailles non prises en charge et empêche swapTwoWingsClean sur même arête', () => {
    for (const badSize of [0, 1, 6, 7]) {
      const res = validateCubeStickers(badSize, ['U', 'R', 'F', 'D', 'L', 'B']);
      expect(res.valid).toBe(false);
      expect(res.errors[0].code).toBe('UNSUPPORTED_SIZE');
    }

    const edges4 = getEdgeWingSlots(4);
    expect(() => swapTwoWingsClean(createSolvedStickers(4), 4, edges4[0].w0, edges4[0].w1)).toThrow(/même arête/i);
  });

  it('détecte les saisies incomplètes et les comptages de couleurs invalides', () => {
    const resBlank = validateCubeStickers(3, createBlankStickers(3));
    expect(resBlank.valid).toBe(false);
    expect(resBlank.errors[0].code).toBe('INCOMPLETE');

    const badCount = createSolvedStickers(3);
    badCount[0] = 'R'; // 10 R, 8 U
    const resCount = validateCubeStickers(3, badCount);
    expect(resCount.valid).toBe(false);
    expect(resCount.errors[0].code).toBe('COLOR_COUNT');
  });

  it('détecte un coin vrillé sur 2x2, 3x3, 4x4 et 5x5', () => {
    for (const size of [2, 3, 4, 5]) {
      const m = size - 1;
      const st = createSolvedStickers(size);
      // Tourner le coin URF : U(m,m)->R(0,0)->F(0,m)->U(m,m)
      const iU = stickerIndex(size, 0, m, m);
      const iR = stickerIndex(size, 1, 0, 0);
      const iF = stickerIndex(size, 2, 0, m);
      const t = st[iU];
      st[iU] = st[iF];
      st[iF] = st[iR];
      st[iR] = t;

      const res = validateCubeStickers(size, st);
      expect(res.valid).toBe(false);
      expect(res.errors.some((e) => e.code === 'CORNER_TWIST')).toBe(true);
    }
  });

  it('détecte arête retournée (EDGE_FLIP) et parité de permutation (PERM_PARITY) sur 3x3 et 5x5', () => {
    for (const size of [3, 5]) {
      const mid = (size - 1) / 2;
      // Flip arête UF
      const flipped = swapStickers(
        createSolvedStickers(size),
        stickerIndex(size, 0, size - 1, mid),
        stickerIndex(size, 2, 0, mid)
      );
      const rFlip = validateCubeStickers(size, flipped);
      expect(rFlip.valid).toBe(false);
      expect(rFlip.errors.some((e) => e.code === 'EDGE_FLIP')).toBe(true);

      // Échange 2 arêtes UF <-> UB uniquement (parité permutation)
      let permBad = swapStickers(
        createSolvedStickers(size),
        stickerIndex(size, 0, size - 1, mid),
        stickerIndex(size, 0, 0, mid)
      );
      permBad = swapStickers(
        permBad,
        stickerIndex(size, 2, 0, mid),
        stickerIndex(size, 5, 0, mid)
      );
      const rPerm = validateCubeStickers(size, permBad);
      expect(rPerm.valid).toBe(false);
      expect(rPerm.errors.some((e) => e.code === 'PERM_PARITY')).toBe(true);
    }
  });

  it('détecte les ailes invalides sur 4x4/5x5 et les centres X/T invalides sur 5x5', () => {
    // 4x4 : échanger les 2 facettes d'une même aile UF_left (inverse chirale impossible)
    const badWing4 = swapStickers(
      createSolvedStickers(4),
      stickerIndex(4, 0, 3, 1),
      stickerIndex(4, 2, 0, 1)
    );
    const rWing4 = validateCubeStickers(4, badWing4);
    expect(rWing4.valid).toBe(false);
    expect(rWing4.errors.some((e) => e.code === 'INVALID_WINGS')).toBe(true);

    // 5x5 : échanger un X-centre U(1,1) avec un T-centre U(1,2) d'une autre face F(1,2)
    const badCenters5 = swapStickers(
      createSolvedStickers(5),
      stickerIndex(5, 0, 1, 1),
      stickerIndex(5, 2, 1, 2)
    );
    const rCen5 = validateCubeStickers(5, badCenters5);
    expect(rCen5.valid).toBe(false);
    expect(rCen5.errors.some((e) => e.code === 'INVALID_X_CENTERS')).toBe(true);
    expect(rCen5.errors.some((e) => e.code === 'INVALID_T_CENTERS')).toBe(true);

    // 5x5 : inverser une aile UF
    const badWing5 = swapStickers(
      createSolvedStickers(5),
      stickerIndex(5, 0, 4, 1),
      stickerIndex(5, 2, 0, 1)
    );
    const rWing5 = validateCubeStickers(5, badWing5);
    expect(rWing5.valid).toBe(false);
    expect(rWing5.errors.some((e) => e.code === 'INVALID_WINGS')).toBe(true);
  });
});
