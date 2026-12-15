import { describe, it, expect } from 'vitest';
import {
  formatSolveTime,
  computeProgressivePb,
  computeRollingAverage,
  calculateDeltas,
  formatChartTimestamp,
  prepareEvolutionChartData,
  computeEvolutionChartData,
} from '../../../src/utils/smartCube/chartStats.js';

describe('chartStats', () => {
  it('formate les temps de résolution, DNF et valeurs invalides', () => {
    expect(formatSolveTime(12340)).toBe('12.34');
    expect(formatSolveTime(65430)).toBe('1:05.43');
    expect(formatSolveTime('DNF')).toBe('DNF');
    expect(formatSolveTime(Infinity)).toBe('DNF');
    expect(formatSolveTime(null)).toBe('-');
    expect(formatSolveTime(NaN)).toBe('-');
  });

  it('calcule les PB progressifs et les moyennes glissantes', () => {
    expect(computeProgressivePb([])).toEqual([]);
    expect(computeProgressivePb([12000, 'DNF', 10000, 11000, 9500])).toEqual([
      12000, 12000, 10000, 10000, 9500,
    ]);

    const rolling5 = computeRollingAverage([10000, 12000, 11000, 13000, 14000, 9000], 5);
    expect(rolling5).toEqual([null, null, null, null, 12000, 12000]);
  });

  it('calcule les deltas, formate les timestamps et prépare le dataset du graphe', () => {
    expect(calculateDeltas(10000, 12000, 9500)).toEqual({ deltaPrev: -2000, deltaPb: 500 });
    expect(calculateDeltas('DNF', 12000, 9500)).toEqual({ deltaPrev: null, deltaPb: null });

    const ts = new Date(2026, 0, 5, 9, 7).getTime();
    expect(formatChartTimestamp(ts, 'date')).toBe('05/01');
    expect(formatChartTimestamp(ts, 'time')).toBe('09:07');
    expect(formatChartTimestamp(ts, 'short')).toBe('05/01 09:07');
    expect(formatChartTimestamp(null)).toBe('');

    expect(computeEvolutionChartData).toBe(prepareEvolutionChartData);
    const points = prepareEvolutionChartData(
      [
        { elapsedMs: 12000, moveCount: 48, scramble: 'R U', timestamp: ts },
        { elapsedMs: 10000, moveCount: 50, timestamp: ts },
      ],
      'date'
    );
    expect(points).toHaveLength(2);
    expect(points[0].formattedTime).toBe('12.00');
    expect(points[0].tps).toBe(4);
    expect(points[1].pbMs).toBe(10000);
    expect(points[1].deltaPrev).toBe(-2000);
    expect(points[1].dateStr).toBe('05/01');
  });
});
