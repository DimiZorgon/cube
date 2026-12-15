import { describe, it, expect } from 'vitest';
import {
  resolveMoveTiming,
  enrichPhaseSplits,
  detectRegrips,
  buildAnnotatedReconstruction,
} from '../../../src/utils/smartCube/solveMetrics.js';

describe('solveMetrics', () => {
  it('résout le timing des mouvements avec ou sans timestamp matériel', () => {
    const first = resolveMoveTiming({
      moveData: { move: 'R', timestamp: 1000 },
      explicitTimestamp: 5000,
      solveStartWallMs: 5000,
    });
    expect(first.relMs).toBe(0);
    expect(first.stepTime).toBe(0);
    expect(first.cubeTimestamp).toBe(1000);

    const second = resolveMoveTiming({
      moveData: { move: 'U', timestamp: 1250 },
      prevMoveEntry: first,
      solveStartWallMs: 5000,
    });
    expect(second.relMs).toBe(250);
    expect(second.stepTime).toBe(250);
  });

  it('enrichit les splits de phases et détecte les regrips', () => {
    const moveHistory = [
      { move: 'R', relMs: 200, stepTime: 200 },
      { move: 'U', relMs: 400, stepTime: 200 },
      { move: 'F', relMs: 1200, stepTime: 800 },
    ];
    const phaseSplits = {
      cross: { durationMs: 400, moveCount: 2, splitMs: 400 },
      f2l: { durationMs: 800, moveCount: 1, splitMs: 1200 },
      oll: { skipped: true, durationMs: 0, moveCount: 0 },
    };

    const enriched = enrichPhaseSplits(phaseSplits, moveHistory);
    expect(enriched.cross.startMoveIndex).toBe(0);
    expect(enriched.cross.endMoveIndex).toBe(1);
    expect(enriched.f2l.recognitionMs).toBe(800);
    expect(enriched.oll.startMoveIndex).toBeNull();

    const regrips = detectRegrips(moveHistory, [], phaseSplits);
    expect(regrips.count).toBeGreaterThanOrEqual(1);
  });

  it('construit une reconstruction annotée complète à partir d un solve', () => {
    const moveTimings = [
      { move: 'R', relMs: 300, stepTime: 300 },
      { move: 'U', relMs: 1200, stepTime: 900 },
    ];
    const recon = buildAnnotatedReconstruction({
      elapsedMs: 1200,
      moveTimings,
      splits: {
        cross: { durationMs: 300, moveCount: 1, splitMs: 300 },
        f2l: { durationMs: 900, moveCount: 1, splitMs: 1200 },
      },
    });
    expect(recon).toBeDefined();
    expect(Array.isArray(recon.segments)).toBe(true);
    expect(recon.segments.length).toBeGreaterThan(0);
    expect(recon.text).toContain('Cross');
  });
});
