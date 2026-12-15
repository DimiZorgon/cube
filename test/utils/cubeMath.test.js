import { describe, it, expect } from 'vitest';
import {
  checkIsSolved,
  generateInitialCubies,
  applyRotationToCubies,
  SOLVED_FACELETS,
  isFaceletsSolved,
  expandMoveNotation,
  expandAlgoToOuterMoves,
  CubeStateSimulator,
} from '../../src/utils/cubeMath.js';

describe('cubeMath', () => {
  it('génère le bon nombre de cubies de surface et vérifie checkIsSolved', () => {
    const cubies2 = generateInitialCubies(2);
    const cubies3 = generateInitialCubies(3);
    const cubies4 = generateInitialCubies(4);

    expect(cubies2).toHaveLength(8);
    expect(cubies3).toHaveLength(26);
    expect(cubies4).toHaveLength(56);
    expect(checkIsSolved(cubies3)).toBe(true);

    const rotated = applyRotationToCubies(cubies3, 'x', 1, 1);
    expect(checkIsSolved(rotated)).toBe(false);

    let back = cubies3;
    for (let i = 0; i < 4; i++) {
      back = applyRotationToCubies(back, 'x', 1, 1);
    }
    expect(checkIsSolved(back)).toBe(true);
  });

  it('vérifie isFaceletsSolved et expandMoveNotation', () => {
    expect(isFaceletsSolved(SOLVED_FACELETS)).toBe(true);
    expect(isFaceletsSolved('R' + SOLVED_FACELETS.slice(1))).toBe(false);
    expect(isFaceletsSolved('trop_court')).toBe(false);

    expect(expandMoveNotation('x')).toEqual(['R', "L'", "M'"]);
    expect(expandMoveNotation('Rw')).toEqual(['R', "M'"]);
    expect(expandMoveNotation('')).toEqual([]);
  });

  it('développe un algo en mouvements externes et simule un CubeStateSimulator', () => {
    const outer = expandAlgoToOuterMoves("y R [U']");
    expect(outer).toEqual(['B', "U'"]);
    expect(expandAlgoToOuterMoves("y R [U']", false)).toEqual(['B']);

    const sim = new CubeStateSimulator();
    expect(sim.isSolved()).toBe(true);
    sim.applyMove('R');
    expect(sim.isSolved()).toBe(false);
    for (let i = 0; i < 3; i++) sim.applyMove('R');
    expect(sim.isSolved()).toBe(true);

    // 6x Sexy Move ramène le cube à l'état résolu
    for (let i = 0; i < 6; i++) sim.applyMoves("R U R' U'");
    expect(sim.getFaceletString()).toBe(SOLVED_FACELETS);
  });
});
