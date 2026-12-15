import { describe, it, expect } from 'vitest';
import {
  STANDARD_COLORS,
  parseAlgoTokens,
  invertSingleMove,
  invertAlgo,
  getMoveParams,
  applyQuarterTurn,
  applyMoveInstant,
  applyAlgoInstant,
  getBaseCubieColors,
  createCaseCubies,
  getStickerColor,
  PHYSICAL_TO_LOGICAL_CFOP_MAP,
  mapPhysicalToLogicalAlgoMove,
  mapRelativeGyroToYellowTopOrientation,
  transformYellowTopGyroQuaternion,
} from '../../src/utils/algoParser.js';
import { checkIsSolved, generateInitialCubies } from '../../src/utils/cubeMath.js';

describe('algoParser', () => {
  it('parse les tokens avec parenthèses, crochets optionnels et apostrophes typographiques', () => {
    const tokens = parseAlgoTokens("R (U R’) [U']");
    expect(tokens).toEqual([
      { display: 'R', move: 'R', isOptional: false },
      { display: '(U', move: 'U', isOptional: false },
      { display: "R')", move: "R'", isOptional: false },
      { display: "[U']", move: "U'", isOptional: true },
    ]);
    expect(parseAlgoTokens('')).toEqual([]);
  });

  it('inverse un mouvement simple et un algorithme complet', () => {
    expect(invertSingleMove('R')).toBe("R'");
    expect(invertSingleMove("U'")).toBe('U');
    expect(invertSingleMove('F2')).toBe('F2');
    expect(invertSingleMove('')).toBe('');

    expect(invertAlgo("R U R' [U2]")).toBe("U2 R U' R'");
    expect(invertAlgo("R U R' [U2]", false)).toBe("R U' R'");
  });

  it('calcule les paramètres de mouvement et applique des rotations sur cubies', () => {
    expect(getMoveParams('R', 3)).toEqual({ axis: 'x', value: [1], direction: 1, quarterTurns: 1 });
    expect(getMoveParams("M'", 3)).toEqual({ axis: 'x', value: [0], direction: 1, quarterTurns: 1 });
    expect(getMoveParams('2R2', 4)).toEqual({ axis: 'x', value: [0.5], direction: 1, quarterTurns: 2 });
    expect(getMoveParams('invalid', 3)).toBeNull();

    const cubies = generateInitialCubies(3);
    const turned = applyQuarterTurn(cubies, 'y', [1], 1);
    expect(checkIsSolved(turned)).toBe(false);

    const moved = applyMoveInstant(cubies, 'R2', 3);
    const restored = applyMoveInstant(moved, 'R2', 3);
    expect(checkIsSolved(restored)).toBe(true);

    const scrambled = applyAlgoInstant(cubies, "R U R' U'", 3);
    const solved = applyAlgoInstant(scrambled, invertAlgo("R U R' U'"), 3);
    expect(checkIsSolved(solved)).toBe(true);
  });

  it('génère les couleurs de base, les cas et lit les couleurs de facettes', () => {
    const colors = getBaseCubieColors([1, 1, 1]);
    expect(colors[0]).toBe(STANDARD_COLORS.right);
    expect(colors[2]).toBe(STANDARD_COLORS.up);
    expect(colors[1]).toBe(STANDARD_COLORS.core);

    const caseCubies = createCaseCubies({ alg: "R U R' U'", size: 3 });
    expect(caseCubies).toHaveLength(26);
    expect(getStickerColor(generateInitialCubies(3), 0, 1, 0, 0, 1, 0)).toBe(STANDARD_COLORS.up);
  });

  it('mappe les mouvements physiques CFOP et les quaternions gyro', () => {
    expect(PHYSICAL_TO_LOGICAL_CFOP_MAP.U).toBe('D');
    expect(mapPhysicalToLogicalAlgoMove("U'")).toBe("D'");
    expect(mapPhysicalToLogicalAlgoMove("R2")).toBe("L2");
    expect(mapPhysicalToLogicalAlgoMove('F')).toBe('F');
    expect(mapPhysicalToLogicalAlgoMove(null)).toBeNull();

    expect(mapRelativeGyroToYellowTopOrientation([0.1, -0.2, 0.3, 0.9])).toEqual([-0.1, 0.2, 0.3, 0.9]);
    expect(mapRelativeGyroToYellowTopOrientation(null)).toEqual([0, 0, 0, 1]);
    const q = transformYellowTopGyroQuaternion({ x: 0.5, y: -0.5, z: 0, w: 0.7 });
    expect(q.x).toBe(-0.5);
    expect(q.y).toBe(0.5);
    expect(q.z).toBe(0);
    expect(q.w).toBe(0.7);
  });
});
