import { describe, it, expect } from 'vitest';
import {
  UNPAINTED_COLOR,
  createSolvedStickers,
  createBlankStickers,
  isNxNSolved,
  isFixedCenterIndex,
  stickerIndexToCubieNormal,
  cubieNormalToStickerIndex,
  applyMoveToStickers,
  applyMovesToStickers,
  simplifyMoves,
  stickersToCubies
} from '../../../src/utils/solver/cubeStateNxN.js';
import { CubeStateSimulator, SOLVED_FACELETS } from '../../../src/utils/cubeMath.js';
import { createCaseCubies, applyMoveInstant, getStickerColor } from '../../../src/utils/algoParser.js';
import { STANDARD_COLORS } from '../../../src/utils/algoParser.js';

describe('cubeStateNxN', () => {
  it('effectue un aller-retour exact stickerIndex <-> (cubiePos, normal) pour 2x2..5x5', () => {
    for (const size of [2, 3, 4, 5]) {
      const total = 6 * size * size;
      for (let idx = 0; idx < total; idx++) {
        const info = stickerIndexToCubieNormal(size, idx);
        const back = cubieNormalToStickerIndex(size, info.cubiePos, info.normal);
        expect(back).toBe(idx);
      }
    }
  });

  it('pré-remplit les 6 centres fixes sur 3x3 et 5x5 et utilise UNPAINTED_COLOR != CORE_COLOR', () => {
    expect(UNPAINTED_COLOR).not.toBe(STANDARD_COLORS.core);
    for (const size of [2, 3, 4, 5]) {
      const blank = createBlankStickers(size);
      const paintedCount = blank.filter((c) => c !== null).length;
      if (size === 3 || size === 5) {
        expect(paintedCount).toBe(6);
        blank.forEach((c, i) => {
          expect(c !== null).toBe(isFixedCenterIndex(size, i));
        });
      } else {
        expect(paintedCount).toBe(0);
      }
      const cubies = stickersToCubies(size, blank);
      expect(cubies.length).toBeGreaterThan(0);
    }
  });

  it('correspond exactement à CubeStateSimulator sur 3x3 (externes, larges, tranches, rotations)', () => {
    const moves = [
      'U', "U'", 'U2', 'D', "D'", 'D2',
      'R', "R'", 'R2', 'L', "L'", 'L2',
      'F', "F'", 'F2', 'B', "B'", 'B2',
      'M', "M'", 'M2', 'E', "E'", 'S', "S'",
      'Rw', "Rw'", 'Uw', 'Fw', 'x', "x'", 'y', 'z'
    ];
    for (const mv of moves) {
      const nxn = applyMoveToStickers(createSolvedStickers(3), 3, mv).join('');
      const sim = new CubeStateSimulator(SOLVED_FACELETS);
      sim.applyMove(mv);
      expect(nxn).toBe(sim.getFaceletString());
    }
  });

  it('correspond exactement à applyMoveInstant (3D algoParser) sur 2x2, 4x4 et 5x5', () => {
    const hexToFace = Object.fromEntries([
      [STANDARD_COLORS.up, 'U'],
      [STANDARD_COLORS.right, 'R'],
      [STANDARD_COLORS.front, 'F'],
      [STANDARD_COLORS.down, 'D'],
      [STANDARD_COLORS.left, 'L'],
      [STANDARD_COLORS.back, 'B']
    ]);

    const moveSets = {
      2: ['U', "R'", 'F2', 'D', 'L', 'B', 'x', 'y'],
      4: ['U', "R'", 'F2', 'Rw', "Uw'", '2R', '2U', "2F'", 'M', 'x', 'z'],
      5: ['U', "R'", 'F2', 'Rw', '3Lw', '2R', "2U'", 'M', 'E', 'S', 'y']
    };

    for (const size of [2, 4, 5]) {
      for (const mv of moveSets[size]) {
        const nxn = applyMoveToStickers(createSolvedStickers(size), size, mv);
        const cubies = applyMoveInstant(
          createCaseCubies({ size, yellowTop: false, applySetup: false }),
          mv,
          size
        );
        for (let idx = 0; idx < 6 * size * size; idx++) {
          const { cubiePos, normal } = stickerIndexToCubieNormal(size, idx);
          const hex = getStickerColor(cubies, cubiePos[0], cubiePos[1], cubiePos[2], normal[0], normal[1], normal[2]);
          expect(nxn[idx]).toBe(hexToFace[hex]);
        }
      }
    }
  });

  it('simplifie les mouvements consécutifs et détecte les états résolus', () => {
    expect(simplifyMoves(['U', "U'", 'R', 'R', 'R', 'F2', 'F2'])).toEqual(["R'"]);
    expect(isNxNSolved(createSolvedStickers(4), 4)).toBe(true);
    expect(isNxNSolved(applyMovesToStickers(createSolvedStickers(4), 4, ['Rw']), 4)).toBe(false);
  });
});
