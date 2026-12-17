import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  SESSIONS_STORAGE_KEY,
  IDB_SOLVES_KEY,
  IDB_COUNTER_KEY,
  IDB_MIGRATED_KEY,
  sanitizeSolveEntry,
  assignMissingSolveNumbers,
  mergeImportedSolves,
  loadSmartCubeSolves,
  saveSmartCubeSolves,
  loadSmartCubeSolvesAsync,
  saveSmartCubeSolvesAsync,
  getSmartCubeSolveByNumberAsync,
} from '../../../src/utils/smartCube/sessionStorage.js';

function createMockIdbStore() {
  const data = new Map();
  const customStore = (_txMode, callback) => {
    const tx = { oncomplete: null, onerror: null, onabort: null };
    const fakeObjectStore = {
      transaction: tx,
      get(key) {
        const req = {
          result: data.has(key) ? structuredClone(data.get(key)) : undefined,
          onsuccess: null,
          onerror: null,
        };
        queueMicrotask(() => req.onsuccess?.());
        return req;
      },
      put(value, key) {
        data.set(key, structuredClone(value));
        queueMicrotask(() => tx.oncomplete?.());
      },
    };
    return Promise.resolve(callback(fakeObjectStore));
  };
  return { customStore, data };
}

describe('sessionStorage', () => {
  beforeEach(() => {
    const store = {};
    vi.stubGlobal('localStorage', {
      getItem: vi.fn((k) => store[k] ?? null),
      setItem: vi.fn((k, v) => { store[k] = String(v); }),
      removeItem: vi.fn((k) => { delete store[k]; }),
    });
  });

  it('normalise les timestamps et assigne des solveNumber monotones', () => {
    const sanitized = sanitizeSolveEntry({ id: 'solve-1700000000000-aa', elapsedMs: 1000 });
    expect(sanitized.timestamp).toBe(1700000000000);
    expect(sanitized.date).toBe(1700000000000);

    const res = assignMissingSolveNumbers([{ id: 'a', solveNumber: 3 }, { id: 'b' }, { id: 'c', solveNumber: 5 }]);
    expect(res.modified).toBe(true);
    expect(res.solves.map((s) => s.solveNumber)).toEqual([3, 6, 5]);
    expect(res.nextSolveNumber).toBe(7);
  });

  it('déduplique par id lors du merge, renumérote chronologiquement par date/heure et gère localStorage sync', () => {
    const merged = mergeImportedSolves(
      [{ id: 's-mid', solveNumber: 1, timestamp: 1700000010000 }],
      [
        { id: 's-mid', elapsedMs: 999, timestamp: 1700000010000 },
        { id: 's-new', elapsedMs: 1200, timestamp: 1700000020000 },
        { id: 's-old', elapsedMs: 1500, timestamp: 1700000000000 },
      ],
      2
    );
    expect(merged.addedCount).toBe(2);
    expect(merged.skippedCount).toBe(1);
    expect(merged.solves.map((s) => ({ id: s.id, num: s.solveNumber }))).toEqual([
      { id: 's-old', num: 1 },
      { id: 's-mid', num: 2 },
      { id: 's-new', num: 3 },
    ]);
    expect(merged.nextSolveNumber).toBe(4);

    saveSmartCubeSolves([{ id: 's1', timestamp: 1700000000000 }]);
    expect(loadSmartCubeSolves()).toHaveLength(1);
  });

  it('migre localStorage vers IndexedDB mocké, sauvegarde et retrouve par solveNumber', async () => {
    localStorage.setItem(
      SESSIONS_STORAGE_KEY,
      JSON.stringify([{ id: 'solve-1700000000000-aa', elapsedMs: 5000 }])
    );

    const { customStore, data } = createMockIdbStore();
    const loaded = await loadSmartCubeSolvesAsync(customStore);

    expect(loaded.solves).toHaveLength(1);
    expect(loaded.solves[0].solveNumber).toBe(1);
    expect(data.get(IDB_MIGRATED_KEY)).toBe(true);
    expect(data.get(IDB_COUNTER_KEY)).toBe(2);
    expect(localStorage.getItem(SESSIONS_STORAGE_KEY)).toBeNull();

    await saveSmartCubeSolvesAsync(
      [...loaded.solves, { id: 'solve-1700000005000-bb', solveNumber: 2, elapsedMs: 4200 }],
      3,
      customStore
    );
    expect(data.get(IDB_SOLVES_KEY)).toHaveLength(2);
    const found = await getSmartCubeSolveByNumberAsync(2, customStore);
    expect(found?.elapsedMs).toBe(4200);
  });
});
