import { describe, it, expect, vi } from 'vitest';
import { PUZZLE_TYPES, generateRandomStateScramble } from '../../src/utils/scrambleGenerator.js';

const randomScrambleForEvent = vi.fn(async eventId => ({
  toString: () => `${eventId} scramble`
}));

vi.mock('cubing/scramble', () => ({ randomScrambleForEvent }));

describe('generateRandomStateScramble', () => {
  it.each([
    ['2x2x2', '222'],
    ['3x3x3', '333'],
    ['4x4x4', '444'],
    ['5x5x5', '555']
  ])('uses the random-state event for %s', async (puzzleId, eventId) => {
    await expect(generateRandomStateScramble(puzzleId)).resolves.toBe(`${eventId} scramble`);
    expect(randomScrambleForEvent).toHaveBeenLastCalledWith(eventId);
  });

  it('rejects unsupported puzzle ids instead of silently generating another event', async () => {
    await expect(generateRandomStateScramble('unsupported')).rejects.toThrow(RangeError);
    expect(randomScrambleForEvent).not.toHaveBeenCalledWith(PUZZLE_TYPES[1].eventId);
  });
});
