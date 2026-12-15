import { describe, it, expect } from 'vitest';
import {
  rotationToCanonicalMove,
  computeMoveMetrics,
} from '../../src/utils/virtualMoveMetrics.js';

describe('rotationToCanonicalMove', () => {
  it('convertit les rotations de faces externes et tranches 3x3', () => {
    expect(rotationToCanonicalMove('x', [1], 1, 3)).toBe('R');
    expect(rotationToCanonicalMove('x', [1], -1, 3)).toBe("R'");
    expect(rotationToCanonicalMove('x', [-1], -1, 3)).toBe('L');
    expect(rotationToCanonicalMove('y', [1], 1, 3)).toBe('U');
    expect(rotationToCanonicalMove('z', [1], 1, 3)).toBe('F');
    expect(rotationToCanonicalMove('x', [0], -1, 3)).toBe('M');
    expect(rotationToCanonicalMove('x', [-1, 0, 1], 1, 3)).toBe('x');
    expect(rotationToCanonicalMove('w', [1], 1, 3)).toBeNull();
  });

  it('convertit les mouvements larges et internes sur 4x4 et 5x5', () => {
    expect(rotationToCanonicalMove('x', [1.5, 0.5], 1, 4)).toBe('Rw');
    expect(rotationToCanonicalMove('x', [0.5], 1, 4)).toBe('2R');
    expect(rotationToCanonicalMove('y', [2, 1, 0], 1, 5)).toBe('3Uw');
  });
});

describe('computeMoveMetrics', () => {
  it('simplifie les mouvements consécutifs identiques et calcule HTM/STM', () => {
    const cancelled = computeMoveMetrics(['R', "R'", 'U', 'U']);
    expect(cancelled.simplifiedMoves).toEqual(['U2']);
    expect(cancelled.htm).toBe(1);
    expect(cancelled.stm).toBe(1);
    expect(cancelled.rawCount).toBe(4);

    const withSlice = computeMoveMetrics("x R M U'");
    expect(withSlice.rawCount).toBe(3);
    expect(withSlice.simplifiedMoves).toEqual(['R', 'M', "U'"]);
    expect(withSlice.stm).toBe(3);
    expect(withSlice.htm).toBe(4);
  });
});
