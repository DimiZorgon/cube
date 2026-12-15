export const PUZZLE_TYPES = [
  { id: '2x2x2', label: '2x2x2', size: 2, eventId: '222' },
  { id: '3x3x3', label: '3x3x3', size: 3, eventId: '333' },
  { id: '4x4x4', label: '4x4x4', size: 4, eventId: '444' },
  { id: '5x5x5', label: '5x5x5', size: 5, eventId: '555' }
];

export async function generateRandomStateScramble(puzzleId = '3x3x3') {
  const puzzle = PUZZLE_TYPES.find(item => item.id === puzzleId);
  if (!puzzle) {
    throw new RangeError(`Unsupported puzzle type: ${puzzleId}`);
  }

  const { randomScrambleForEvent } = await import('cubing/scramble');
  const scramble = await randomScrambleForEvent(puzzle.eventId);
  return scramble.toString();
}
