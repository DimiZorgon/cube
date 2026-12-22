import { describe, it, expect } from 'vitest';
import {
  normalizeAlgoAttempt,
  mergeAlgoStats,
  computeCaseOriginStats,
  loadAlgoStatsAsync,
  saveAlgoStatsAsync
} from '../../../src/utils/storage/algoStatsStorage.js';
import { IDB_ALGO_STATS_KEY } from '../../../src/utils/smartCube/sessionStorage.js';

function createMemoryIdbStore(initial = {}) {
  const backing = new Map(Object.entries(initial));
  const store = (_txMode, callback) => {
    const tx = { oncomplete: null, onerror: null, onabort: null };
    const fake = {
      transaction: tx,
      get(key) {
        const req = { result: undefined, onsuccess: null, onerror: null };
        queueMicrotask(() => {
          req.result = backing.get(key);
          req.onsuccess?.();
        });
        return req;
      },
      put(val, key) {
        backing.set(key, val);
        queueMicrotask(() => {
          tx.oncomplete?.();
        });
      }
    };
    return Promise.resolve(callback(fake));
  };
  return { store, backing };
}

describe('algoStatsStorage', () => {
  it('valide origin et durationMs', () => {
    expect(normalizeAlgoAttempt({ caseId: 'pll_t', origin: 'invalid', durationMs: 1000 })).toBeNull();
    expect(normalizeAlgoAttempt({ caseId: 'pll_t', origin: 'quiz', durationMs: 0 })).toBeNull();
    expect(normalizeAlgoAttempt({ caseId: '', origin: 'quiz', durationMs: 1200 })).toBeNull();

    const ok = normalizeAlgoAttempt({
      id: 'a1',
      caseId: 'pll_t',
      category: 'PLL',
      origin: 'full_solve',
      timestamp: 1700000000000,
      durationMs: 2000,
      recognitionMs: 500,
      moves: 14
    });
    expect(ok.executionMs).toBe(1500);
    expect(ok.tps).toBeGreaterThan(0);
    expect(ok.origin).toBe('full_solve');
  });

  it('distingue full_solve et quiz dans computeCaseOriginStats', () => {
    const stats = computeCaseOriginStats([
      { id: '1', caseId: 'pll_t', category: 'PLL', origin: 'full_solve', durationMs: 2000, recognitionMs: 400, executionMs: 1600, tps: 8.75 },
      { id: '2', caseId: 'pll_t', category: 'PLL', origin: 'full_solve', durationMs: 3000, recognitionMs: 600, executionMs: 2400, tps: 5.83 },
      { id: '3', caseId: 'pll_t', category: 'PLL', origin: 'quiz', durationMs: 1500, recognitionMs: 300, executionMs: 1200, tps: 11.6 }
    ]);

    expect(stats.full_solve.count).toBe(2);
    expect(stats.full_solve.bestMs).toBe(2000);
    expect(stats.full_solve.avgMs).toBe(2500);
    expect(stats.quiz.count).toBe(1);
    expect(stats.quiz.bestMs).toBe(1500);
  });

  it('fusionne sans doublon et persiste dans IndexedDB', async () => {
    const existing = {
      pll_t: [{ id: 'a1', caseId: 'pll_t', category: 'PLL', origin: 'full_solve', timestamp: 1000, durationMs: 2000, recognitionMs: 400, executionMs: 1600, moves: 14, tps: 7, solveId: 's1' }]
    };
    const incoming = {
      pll_t: [
        { id: 'a1', caseId: 'pll_t', category: 'PLL', origin: 'full_solve', timestamp: 1000, durationMs: 9999, recognitionMs: 0, executionMs: 9999, moves: 14, tps: 1, solveId: 's1' },
        { id: 'a2', caseId: 'pll_t', category: 'PLL', origin: 'quiz', timestamp: 2000, durationMs: 1400, recognitionMs: 300, executionMs: 1100, moves: 14, tps: 10, solveId: null }
      ],
      oll_21: [{ id: 'b1', caseId: 'oll_21', category: 'OLL', origin: 'quiz', timestamp: 1500, durationMs: 1200, recognitionMs: 200, executionMs: 1000, moves: 11, tps: 9, solveId: null }]
    };

    const merged = mergeAlgoStats(existing, incoming);
    expect(merged.addedCount).toBe(2);
    expect(merged.statsByCase.pll_t).toHaveLength(2);
    expect(merged.statsByCase.pll_t[0].durationMs).toBe(2000);
    expect(merged.statsByCase.oll_21).toHaveLength(1);

    const { store, backing } = createMemoryIdbStore();
    await saveAlgoStatsAsync(merged.statsByCase, store);
    expect(backing.has(IDB_ALGO_STATS_KEY)).toBe(true);
    const loaded = await loadAlgoStatsAsync(store);
    expect(loaded).toEqual(merged.statsByCase);
  });
});
