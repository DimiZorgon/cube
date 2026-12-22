import { describe, it, expect } from 'vitest';
import {
  detectMoveInefficiencies,
  detectCubeRotations,
  computeLookaheadSummary
} from '../../../src/utils/smartCube/solveAnalysis.js';

describe('solveAnalysis', () => {
  it('détecte les annulations et redondances sans faux positif sur les doubles tours GAN', () => {
    // Double tour GAN (R + R rapide < 350ms, incluant burst BLE 0ms) : aucune inefficacité
    const fastDouble = detectMoveInefficiencies([
      { move: 'R', stepTime: 0 },
      { move: 'R', stepTime: 120 },
      { move: 'U', stepTime: 200 },
      { move: 'U', stepTime: 0 }
    ]);
    expect(fastDouble.cancelledCount).toBe(0);
    expect(fastDouble.redundantCount).toBe(0);

    // Annulation U U'
    const cancel = detectMoveInefficiencies([
      { move: 'R', stepTime: 100 },
      { move: 'U', stepTime: 150 },
      { move: "U'", stepTime: 120 },
      { move: 'F', stepTime: 150 }
    ]);
    expect(cancel.cancelledCount).toBe(2);
    expect(cancel.redundantMoves[0]).toEqual({ index: 1, moves: ['U', "U'"], type: 'cancel' });

    // Annulation R R2 R
    const cancel3 = detectMoveInefficiencies([
      { move: 'R', stepTime: 100 },
      { move: 'R2', stepTime: 200 },
      { move: 'R', stepTime: 150 }
    ]);
    expect(cancel3.cancelledCount).toBe(3);

    // Redondance R R2
    const redundant = detectMoveInefficiencies([
      { move: 'R', stepTime: 100 },
      { move: 'R2', stepTime: 200 }
    ]);
    expect(redundant.redundantCount).toBe(1);
    expect(redundant.redundantMoves[0].type).toBe('redundant');
  });

  it('détecte les rotations x/y/z via quaternions gyro et fallback heuristique', () => {
    const s = Math.SQRT1_2;
    const splits = {
      cross: { splitMs: 1000 },
      f2l: { splitMs: 5000 },
      oll: { splitMs: 7000 }
    };
    const gyro = [
      { relMs: 0, q: [0, 0, 0, 1] },
      // Rotation 90° autour de Z dans GAN (= Y dans Three) à 2500ms (F2L)
      { relMs: 2500, q: [0, 0, s, s] },
      // Échantillon dans la fenêtre de cooldown (< 350ms après 2500ms) : doit être ignoré
      { relMs: 2600, q: [0, 0, 1, 0] },
      // Deuxième rotation 90° à 6000ms (OLL)
      { relMs: 6000, q: [0, 0, 1, 0] }
    ];
    const fromGyro = detectCubeRotations([], gyro, splits);
    expect(fromGyro.count).toBe(2);
    expect(fromGyro.f2lCount).toBe(1);
    expect(fromGyro.items[0].source).toBe('gyro');
    expect(fromGyro.items[0].phase).toBe('f2l');

    // Fallback heuristique
    const fromMoves = detectCubeRotations(
      [
        { move: 'R', relMs: 100, stepTime: 100 },
        { move: 'F', relMs: 2000, stepTime: 500 }
      ],
      [],
      splits
    );
    expect(fromMoves.count).toBe(1);
    expect(fromMoves.f2lCount).toBe(1);
    expect(fromMoves.items[0].source).toBe('heuristic');
  });

  it('calcule le résumé lookahead (reconnaissance vs exécution)', () => {
    const summary = computeLookaheadSummary({
      splits: {
        cross: { durationMs: 1500, recognitionMs: 0, executionMs: 1500, skipped: false },
        f2l: { durationMs: 5000, recognitionMs: 1200, executionMs: 3800, skipped: false },
        oll: { durationMs: 2000, recognitionMs: 800, executionMs: 1200, skipped: false },
        pll: { durationMs: 1500, recognitionMs: 500, executionMs: 1000, skipped: false }
      }
    });
    expect(summary.totalRecognitionMs).toBe(2500);
    expect(summary.totalExecutionMs).toBe(7500);
    expect(summary.recognitionRatio).toBe(0.25);
  });
});
