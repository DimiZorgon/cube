import { describe, it, expect } from 'vitest';
import {
  isValidDailyDateKey,
  normalizeDailyHistory,
  mergeDailyHistory,
  loadDailyHistoryAsync,
  saveDailyHistoryAsync
} from '../../../src/utils/storage/dailyHistoryStorage.js';
import { IDB_DAILY_HISTORY_KEY } from '../../../src/utils/smartCube/sessionStorage.js';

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

describe('dailyHistoryStorage', () => {
  it('valide les clés YYYY-MM-DD et ignore les entrées invalides', () => {
    expect(isValidDailyDateKey('2026-12-22')).toBe(true);
    expect(isValidDailyDateKey('2026-02-31')).toBe(false);
    expect(isValidDailyDateKey('2026-99-99')).toBe(false);
    expect(isValidDailyDateKey('22-12-2026')).toBe(false);
    expect(isValidDailyDateKey('invalid')).toBe(false);

    const normalized = normalizeDailyHistory({
      'invalid-date': { date: 'invalid-date', cross: { bestMoveCount: 5, attemptsCount: 1 } },
      '2026-12-22': {
        cross: { bestMoveCount: 6, bestTimeMs: 1900, optimalMoveCount: 5, attemptsCount: 2, source: 'virtual', completedAt: 100 }
      }
    });

    expect(Object.keys(normalized)).toEqual(['2026-12-22']);
    expect(normalized['2026-12-22'].cross.bestMoveCount).toBe(6);
  });

  it('fusionne non destructivement en gardant 1er essai le plus tôt et meilleur essai le plus rapide', async () => {
    const existing = {
      '2026-12-22': {
        date: '2026-12-22',
        scramble: {
          firstAttempt: { timeMs: 15000, penalty: 'none', moveCount: 55, tps: 3.6, source: 'timer', timestamp: 2000 },
          bestAttempt: { timeMs: 12000, penalty: 'none', moveCount: 50, tps: 4.1, source: 'timer', timestamp: 3000 },
          attemptsCount: 2
        },
        cross: { bestTimeMs: 2500, bestMoveCount: 7, optimalMoveCount: 5, attemptsCount: 1, source: 'virtual', completedAt: 1000 },
        fewest: { targetMoves: 5, bestMoveCount: 6, solved: false, attemptsCount: 1, completedAt: 1000 }
      }
    };

    const incoming = {
      '2026-12-22': {
        date: '2026-12-22',
        scramble: {
          firstAttempt: { timeMs: 14000, penalty: 'none', moveCount: 52, tps: 3.7, source: 'smart_cube', timestamp: 1500 },
          bestAttempt: { timeMs: 11000, penalty: 'none', moveCount: 48, tps: 4.3, source: 'smart_cube', timestamp: 4000 },
          attemptsCount: 3
        },
        cross: { bestTimeMs: 2100, bestMoveCount: 6, optimalMoveCount: 5, attemptsCount: 2, source: 'smart_cube', completedAt: 2000 },
        fewest: { targetMoves: 5, bestMoveCount: 5, solved: true, attemptsCount: 2, completedAt: 2000 }
      },
      '2026-12-23': {
        date: '2026-12-23',
        fewest: { targetMoves: 4, bestMoveCount: 4, solved: true, attemptsCount: 1, completedAt: 3000 }
      }
    };

    const merged = mergeDailyHistory(existing, incoming);
    const day = merged.historyByDate['2026-12-22'];
    expect(day.scramble.firstAttempt.timestamp).toBe(1500);
    expect(day.scramble.bestAttempt.timeMs).toBe(11000);
    expect(day.scramble.attemptsCount).toBe(3);
    expect(day.cross.bestMoveCount).toBe(6);
    expect(day.cross.bestTimeMs).toBe(2100);
    expect(day.fewest.solved).toBe(true);
    expect(day.fewest.bestMoveCount).toBe(5);
    expect(merged.historyByDate['2026-12-23'].fewest.solved).toBe(true);

    const { store, backing } = createMemoryIdbStore();
    await saveDailyHistoryAsync(merged.historyByDate, store);
    expect(backing.has(IDB_DAILY_HISTORY_KEY)).toBe(true);
    const loaded = await loadDailyHistoryAsync(store);
    expect(loaded).toEqual(merged.historyByDate);
  });
});
