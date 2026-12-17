import { describe, it, expect } from 'vitest';
import {
  encodeReplayPayload,
  decodeReplayPayload,
  buildReplayShareUrl,
} from '../../../src/utils/smartCube/replayCodec.js';

describe('replayCodec', () => {
  it('encode et décode un replay complet avec timings et métadonnées', async () => {
    const solve = {
      solveNumber: 12,
      elapsedMs: 1200,
      scramble: "R U R' U'",
      penalty: 'none',
      timestamp: 1700000000000,
      moveTimings: [
        { move: 'U', stepTime: 200 },
        { move: 'R', stepTime: 300 },
        { move: "U'", stepTime: 350 },
        { move: "R'", stepTime: 350 },
      ],
    };

    const encoded = await encodeReplayPayload(solve);
    expect(typeof encoded).toBe('string');
    expect(encoded.length).toBeGreaterThan(0);

    const decoded = await decodeReplayPayload(encoded);
    expect(decoded.solveNumber).toBe(12);
    expect(decoded.elapsedMs).toBe(1200);
    expect(decoded.scramble).toBe("R U R' U'");
    expect(decoded.moveTimings).toHaveLength(4);
    expect(decoded.moveTimings.map((m) => m.move)).toEqual(['U', 'R', "U'", "R'"]);
  });

  it('construit une URL de partage localisée et rejette les entrées invalides', async () => {
    const url = await buildReplayShareUrl(
      { elapsedMs: 500, scramble: 'R', moves: ["R'"] },
      'https://cube.noullez.com',
      'en'
    );
    expect(url).toContain('https://cube.noullez.com/en/smart-cube/replay/?d=');

    await expect(encodeReplayPayload(null)).rejects.toThrow();
    await expect(encodeReplayPayload({ elapsedMs: 500, moves: [] })).rejects.toThrow();
    await expect(encodeReplayPayload({ elapsedMs: 0.4, moves: ['R'] })).rejects.toThrow(
      /Durée de résolution invalide/
    );
    await expect(decodeReplayPayload('')).rejects.toThrow();
  });

  it('refuse les séquences excessives et les notations de mouvement invalides', async () => {
    const oversizedMoves = Array.from({ length: 1001 }, () => 'R').join(' ');
    const payload = btoa(JSON.stringify({ v: 1, m: oversizedMoves, e: 1000 }))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');

    await expect(decodeReplayPayload(`u.${payload}`)).rejects.toThrow(/trop longue/);
    await expect(
      encodeReplayPayload({ elapsedMs: 1000, moves: ['not-a-move'] })
    ).rejects.toThrow(/limites autorisées/);
  });
});
