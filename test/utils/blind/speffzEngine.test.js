import { describe, it, expect } from 'vitest';
import {
  VALID_FACES,
  SPEFFZ_LETTERS,
  EDGE_BUFFERS,
  CORNER_BUFFERS,
  VALID_ORIENTATIONS,
  SPEFFZ_EDGE_STICKERS,
  SPEFFZ_CORNER_STICKERS,
  getValidFrontFaces,
  isValidOrientation,
  getOrientationRotationMoves,
  orientCubeToTopFront,
  getOrientationFaceColors,
  resolveEdgeBuffer,
  resolveCornerBuffer,
  toLetterPairs,
  getSpeffzQuizPrompt,
  traceBldMemo,
  buildBldExecutionMoves,
  executeBldMemo
} from '../../../src/utils/blind/speffzEngine.js';
import { BLD_ALGOS, EDGE_SETUPS, CORNER_SETUPS } from '../../../src/data/blind3x3Data.js';
import { CubeStateSimulator, SOLVED_FACELETS } from '../../../src/utils/cubeMath.js';

describe('speffzEngine', () => {
  describe('Speffz A-X geometry & blind3x3Data alignment', () => {
    it('defines all 24 Speffz letters for edges and corners matching blind3x3Data', () => {
      expect(SPEFFZ_LETTERS).toHaveLength(24);
      expect(Object.keys(SPEFFZ_EDGE_STICKERS)).toEqual(SPEFFZ_LETTERS);
      expect(Object.keys(SPEFFZ_CORNER_STICKERS)).toEqual(SPEFFZ_LETTERS);

      for (const item of EDGE_SETUPS) {
        const s = SPEFFZ_EDGE_STICKERS[item.letter];
        expect(s.pos).toBe(item.pos);
        expect(s.face).toBe(item.face[0]);
        expect(SOLVED_FACELETS[s.index]).toBe(s.face);
      }

      for (const item of CORNER_SETUPS) {
        const s = SPEFFZ_CORNER_STICKERS[item.letter];
        expect(s.pos).toBe(item.pos);
        expect(s.face).toBe(item.face[0]);
        expect(SOLVED_FACELETS[s.index]).toBe(s.face);
      }
    });

    it('resolves default and custom edge/corner buffers by id or letter', () => {
      expect(resolveEdgeBuffer('UR').letter).toBe('B');
      expect(resolveEdgeBuffer('B').id).toBe('UR');
      expect(resolveEdgeBuffer('DF').letter).toBe('U');
      expect(resolveCornerBuffer('UBL').letter).toBe('A');
      expect(resolveCornerBuffer('A').id).toBe('UBL');
      expect(resolveCornerBuffer('DFR').letter).toBe('V');
      expect(() => resolveEdgeBuffer('ZZ')).toThrow();
      expect(() => resolveCornerBuffer('ZZ')).toThrow();
    });
  });

  describe('24 orientations', () => {
    it('enumerates exactly 24 valid (topFace, frontFace) orientations', () => {
      expect(VALID_ORIENTATIONS).toHaveLength(24);
      for (const top of VALID_FACES) {
        const fronts = getValidFrontFaces(top);
        expect(fronts).toHaveLength(4);
        for (const front of fronts) {
          expect(isValidOrientation(top, front)).toBe(true);
          const oriented = orientCubeToTopFront(SOLVED_FACELETS, top, front);
          const colors = getOrientationFaceColors(top, front);
          expect(colors.U).toBe(top);
          expect(colors.F).toBe(front);
          expect(oriented[4]).toBe(top);
          expect(oriented[22]).toBe(front);
        }
      }
      expect(isValidOrientation('U', 'D')).toBe(false);
      expect(isValidOrientation('F', 'F')).toBe(false);
      expect(() => getOrientationRotationMoves('U', 'D')).toThrow();
    });
  });

  describe('getSpeffzQuizPrompt', () => {
    it('returns valid 3D sticker prompts and respects mode and excludeBuffer', () => {
      const edgePrompt = getSpeffzQuizPrompt('edges', { excludeBuffer: true, edgeBuffer: 'UR', rng: () => 0 });
      expect(edgePrompt.pieceType).toBe('edge');
      expect(edgePrompt.letter).toBe('A');
      expect(edgePrompt.cubiePosition).toEqual([0, 1, -1]);
      expect(edgePrompt.normal).toEqual([0, 1, 0]);

      // Excluding buffer UR skips both B and M
      for (let i = 0; i < 22; i++) {
        const p = getSpeffzQuizPrompt('edges', {
          excludeBuffer: true,
          edgeBuffer: 'UR',
          rng: () => i / 22
        });
        expect(['B', 'M']).not.toContain(p.letter);
      }

      // Excluding buffer UBL skips A, E, R
      for (let i = 0; i < 21; i++) {
        const p = getSpeffzQuizPrompt('corners', {
          excludeBuffer: true,
          cornerBuffer: 'UBL',
          rng: () => i / 21
        });
        expect(['A', 'E', 'R']).not.toContain(p.letter);
      }

      const bothCorner = getSpeffzQuizPrompt('both', { rng: () => 0.99 });
      expect(bothCorner.pieceType).toBe('corner');
      expect(bothCorner.letter).toBe('X');
      expect(bothCorner.normal).toEqual([0, -1, 0]);
    });
  });

  describe('traceBldMemo & Old Pochmann execution in CubeStateSimulator', () => {
    it('returns empty memo for a solved cube', () => {
      const memo = traceBldMemo('');
      expect(memo.isSolved).toBe(true);
      expect(memo.edgeLetters).toEqual([]);
      expect(memo.cornerLetters).toEqual([]);
      expect(memo.hasParity).toBe(false);
      expect(memo.parityAlg).toBeNull();
      expect(memo.solvedCount.edges).toBe(11);
      expect(memo.solvedCount.corners).toBe(7);
      expect(toLetterPairs(['A', 'B', 'C'])).toEqual(['AB', 'C']);
    });

    it('traces and solves flipped edges in place', () => {
      const twoFlipScramble = "M' U M' U M' U2 M U M U M U2";
      const memo = traceBldMemo(twoFlipScramble);
      expect(memo.edges.flippedCount).toBe(2);
      expect(memo.edges.cycleBreakCount).toBe(2);
      expect(memo.edges.steps.some(s => s.isFlip && s.isCycleBreak)).toBe(true);
      expect(memo.hasParity).toBe(false);

      const res = executeBldMemo(twoFlipScramble);
      expect(res.isSolved).toBe(true);
      expect(res.sim.isSolved()).toBe(true);
    });

    it('traces and solves CW and CCW twisted corners in place', () => {
      const twoTwistScramble = "R' D' R D R' D' R D U' D' R' D R D' R' D R U";
      const memo = traceBldMemo(twoTwistScramble);
      expect(memo.corners.twistedCount).toBe(2);
      expect(memo.corners.cycleBreakCount).toBe(2);
      const dirs = memo.corners.cycles.map(c => c.twistDirection);
      expect(dirs).toContain('CCW');
      expect(dirs).toContain('CW');

      const res = executeBldMemo(twoTwistScramble);
      expect(res.isSolved).toBe(true);
      expect(res.sim.isSolved()).toBe(true);
    });

    it('handles multiple cycle breaks (pure 2-cycles scramble)', () => {
      const scramble = 'U2 D2 R2 L2 F2 B2';
      const memo = traceBldMemo(scramble);
      expect(memo.edges.cycleBreakCount).toBeGreaterThan(0);
      expect(memo.edgeLetters.length).toBeGreaterThan(0);
      expect(memo.edges.steps.some(s => s.isCycleBreak)).toBe(true);

      const res = executeBldMemo(scramble);
      expect(res.isSolved).toBe(true);
      expect(res.sim.isSolved()).toBe(true);
    });

    it('detects odd parity and solves with Ra-Perm between edges and corners', () => {
      // T-Perm swaps 2 edges and 2 corners => odd permutation (parity)
      const parityScramble = BLD_ALGOS.T_PERM;
      const memo = traceBldMemo(parityScramble);
      expect(memo.hasParity).toBe(true);
      expect(memo.edgeLetters.length % 2).toBe(1);
      expect(memo.cornerLetters.length % 2).toBe(1);
      expect(memo.parityAlg).toBe(BLD_ALGOS.RA_PERM);

      const exec = buildBldExecutionMoves(memo);
      expect(exec.parityMoves.length).toBeGreaterThan(0);

      const sim = new CubeStateSimulator(SOLVED_FACELETS);
      sim.applyMoves(parityScramble);
      sim.applyMoves(exec.edgeMoves);
      sim.applyMoves(exec.parityMoves);
      sim.applyMoves(exec.cornerMoves);
      expect(sim.isSolved()).toBe(true);
    });

    it('solves complex WCA-style scrambles in CubeStateSimulator', () => {
      const scrambles = [
        "D2 F' R2 U B' L2 F R U' D L B2 R2 F' D2",
        "L2 B2 U' F2 D R2 U2 L2 D2 R' B' L U' F D2 R F2",
        "R U2 R' D' R U' R' D R' F' R U R U' R' F",
        "F R U' R' U' R U R' F' R U R' U' R' F R F'",
        "B2 L2 D' R2 U F2 D2 B2 U' L D' R' B L' U' R2 B'"
      ];

      for (const scramble of scrambles) {
        const res = executeBldMemo(scramble);
        expect(res.isSolved).toBe(true);
        expect(res.sim.isSolved()).toBe(true);
      }
    });

    it('solves memos across all 24 orientations in CubeStateSimulator', () => {
      const scramble = "D2 F' R2 U B' L2 F R U' D L B2 R2 F' D2";
      for (const ori of VALID_ORIENTATIONS) {
        const res = executeBldMemo(scramble, {
          topFace: ori.topFace,
          frontFace: ori.frontFace
        });
        expect(res.isSolved).toBe(true);
        expect(res.sim.isSolved()).toBe(true);
      }
    });

    it('solves memos with all configurable edge & corner buffers in CubeStateSimulator', () => {
      const scrambles = [
        "R U R' U'",
        "D2 F' R2 U B' L2 F R U' D L B2 R2 F' D2",
        "F R U' R' U' R U R' F' R U R' U' R' F R F'"
      ];

      for (const eb of EDGE_BUFFERS) {
        for (const cb of CORNER_BUFFERS) {
          for (const scramble of scrambles) {
            const res = executeBldMemo(scramble, {
              edgeBuffer: eb.id,
              cornerBuffer: cb.id
            });
            expect(res.isSolved).toBe(true);
            expect(res.sim.isSolved()).toBe(true);
          }
        }
      }
    });
  });
});
