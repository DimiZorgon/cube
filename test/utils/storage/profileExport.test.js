import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  PROFILE_EXPORT_VERSION,
  PROFILE_EXPORT_SOURCE,
  buildFullProfileExport,
  parseImportedProfileJson,
  parseImportedProfileInput,
  importGlobalProfileMergeAsync
} from '../../../src/utils/storage/profileExport.js';
import {
  normalizeSolveToV3,
  loadSmartCubeSolvesAsync,
  IDB_SOLVES_KEY,
  IDB_MIGRATED_KEY,
  IDB_MIGRATED_V3_KEY,
  IDB_COUNTER_KEY
} from '../../../src/utils/smartCube/sessionStorage.js';
import { loadAlgoStatsAsync } from '../../../src/utils/storage/algoStatsStorage.js';
import { loadDailyHistoryAsync } from '../../../src/utils/storage/dailyHistoryStorage.js';
import { compressJsonToGzip, isGzipSupported } from '../../../src/utils/smartCube/solveExport.js';
import { useLearnedAlgosStore, LEARNED_STORAGE_KEY } from '../../../src/store/useLearnedAlgosStore.js';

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

describe('profileExport & solve analysis metadata', () => {
  beforeEach(() => {
    const mem = {};
    vi.stubGlobal('localStorage', {
      getItem: vi.fn((k) => mem[k] ?? null),
      setItem: vi.fn((k, v) => { mem[k] = String(v); }),
      removeItem: vi.fn((k) => { delete mem[k]; })
    });
    useLearnedAlgosStore.setState({ learnedIds: [] });
  });

  it('préserve optionnellement analysis sur un solve v3 sans polluer les solves sans analysis', () => {
    const withoutAnalysis = normalizeSolveToV3({
      id: 's-no-a',
      timestamp: 1710000000000,
      elapsedMs: 10000,
      scramble: 'R U'
    });
    expect(withoutAnalysis).not.toHaveProperty('analysis');

    const withAnalysis = normalizeSolveToV3({
      id: 's-with-a',
      timestamp: 1710000000000,
      elapsedMs: 10000,
      scramble: 'R U',
      analysis: {
        inefficiencies: {
          redundantMoves: [{ index: 2, moves: ['U', "U'"], type: 'cancel' }],
          cancelledCount: 2,
          redundantCount: 0
        },
        rotations: {
          count: 1,
          f2lCount: 1,
          items: [{ atMs: 3200, axis: 'y', angleDeg: 90, phase: 'f2l', source: 'gyro' }]
        },
        optimalCross: {
          moves: ['D', 'F2', "R'"],
          moveCount: 3,
          face: 'U'
        },
        detectedCases: { ollId: 'oll_21', pllId: 'pll_t' }
      }
    });
    expect(withAnalysis.analysis.optimalCross.moves).toEqual(['D', 'F2', "R'"]);
    expect(withAnalysis.analysis.detectedCases).toEqual({ ollId: 'oll_21', pllId: 'pll_t' });
  });

  it('rejette les fichiers non-profil et les versions futures', () => {
    expect(() => parseImportedProfileJson(JSON.stringify({ version: 3, source: 'cube-smartcube', solves: [] }))).toThrow(/profil global/i);
    expect(() => parseImportedProfileJson(JSON.stringify({ version: 99, source: PROFILE_EXPORT_SOURCE }))).toThrow(/v99/);
  });

  it('restaure un profil complet (JSON & Gzip) sur un navigateur vierge et fusionne sans écraser', async () => {
    const profile = buildFullProfileExport({
      settings: { cubeStyle: 'hollow', turnSpeed: 8 },
      smartCubeSolves: [{
        id: 'solve-1710000000000-p1',
        solveNumber: 1,
        timestamp: 1710000000000,
        elapsedMs: 12000,
        scramble: "R U R' U'",
        moveTimings: [{ move: 'R', relMs: 0, stepTime: 0 }],
        analysis: { optimalCross: { moves: ['F', 'D'], moveCount: 2, face: 'U' } }
      }],
      algoStats: {
        pll_t: [{
          id: 'att-1',
          caseId: 'pll_t',
          category: 'PLL',
          origin: 'full_solve',
          timestamp: 1710000001000,
          durationMs: 1800,
          recognitionMs: 400,
          executionMs: 1400,
          moves: 14,
          tps: 10,
          solveId: 'solve-1710000000000-p1'
        }]
      },
      dailyHistory: {
        '2026-12-22': {
          cross: { bestTimeMs: 1800, bestMoveCount: 5, optimalMoveCount: 4, attemptsCount: 1, source: 'virtual', completedAt: 1710000002000 }
        }
      },
      learnedAlgos: ['pll_t', 'oll_21'],
      virtualSessions: { '3x3': [{ id: 'v1', timestamp: 1710000000000, timeMs: 15000 }] },
      timerSessions: {
        '3x3x3_s1': [{ id: 'ts1', time: 11000, penalty: null, scramble: 'R2', date: '12:00' }]
      },
      highScores: { '3x3': 14000 }
    });

    expect(profile.version).toBe(PROFILE_EXPORT_VERSION);
    expect(profile.source).toBe(PROFILE_EXPORT_SOURCE);

    const payload = isGzipSupported()
      ? await compressJsonToGzip(JSON.stringify(profile))
      : JSON.stringify(profile);

    // Navigateur vierge
    const emptyIdb = createMemoryIdbStore({
      [IDB_MIGRATED_KEY]: true,
      [IDB_MIGRATED_V3_KEY]: true,
      [IDB_SOLVES_KEY]: [],
      [IDB_COUNTER_KEY]: 1
    });

    const summary1 = await importGlobalProfileMergeAsync(payload, emptyIdb.store);
    expect(summary1.smartCubeAdded).toBe(1);
    expect(summary1.algoStatsAdded).toBe(1);
    expect(summary1.dailyDatesMerged).toBe(1);
    expect(summary1.learnedAdded).toBe(2);
    expect(summary1.virtualAdded).toBe(1);
    expect(summary1.timerAdded).toBe(1);

    const restoredSolves = await loadSmartCubeSolvesAsync(emptyIdb.store);
    expect(restoredSolves.solves[0].analysis.optimalCross.moves).toEqual(['F', 'D']);
    const restoredStats = await loadAlgoStatsAsync(emptyIdb.store);
    expect(restoredStats.pll_t).toHaveLength(1);
    const restoredDaily = await loadDailyHistoryAsync(emptyIdb.store);
    expect(restoredDaily['2026-12-22'].cross.bestMoveCount).toBe(5);
    expect(JSON.parse(localStorage.getItem(LEARNED_STORAGE_KEY))).toEqual(['pll_t', 'oll_21']);
    expect(localStorage.getItem('rubiksHighScore_3x3')).toBe('14000');
    expect(JSON.parse(localStorage.getItem('rubiks_cstimer_sessions_v1'))['3x3x3_s1']).toHaveLength(1);

    // Ré-import du même profil : aucun doublon, rien d'écrasé
    const summary2 = await importGlobalProfileMergeAsync(await parseImportedProfileInput(payload), emptyIdb.store);
    expect(summary2.smartCubeAdded).toBe(0);
    expect(summary2.smartCubeSkipped).toBe(1);
    expect(summary2.algoStatsAdded).toBe(0);
    expect(summary2.learnedAdded).toBe(0);
    expect(summary2.virtualAdded).toBe(0);
    expect(summary2.timerAdded).toBe(0);

    // Fusion dans une session SpeedTimer existante non vide
    const extraProfile = buildFullProfileExport({
      timerSessions: {
        '3x3x3_s1': [
          { id: 'ts1', time: 11000, penalty: null, scramble: 'R2', date: '12:00' },
          { id: 'ts2', time: 9800, penalty: null, scramble: 'U2', date: '12:05' }
        ],
        '2x2x2_s1': [
          { id: 'ts3', time: 3500, penalty: null, scramble: 'F R', date: '12:06' }
        ]
      }
    });
    const summary3 = await importGlobalProfileMergeAsync(extraProfile, emptyIdb.store);
    expect(summary3.timerAdded).toBe(2);
    const mergedTimer = JSON.parse(localStorage.getItem('rubiks_cstimer_sessions_v1'));
    expect(mergedTimer['3x3x3_s1'].map(s => s.id)).toEqual(['ts1', 'ts2']);
    expect(mergedTimer['2x2x2_s1'].map(s => s.id)).toEqual(['ts3']);
  });

  it('bloque la prototype pollution, valide les couleurs et ne jamais écraser les settings locaux', async () => {
    localStorage.setItem('rubiks_settings_v1', JSON.stringify({ cubeStyle: 'stickered', turnSpeed: 4 }));
    const maliciousJson = JSON.stringify({
      version: PROFILE_EXPORT_VERSION,
      source: PROFILE_EXPORT_SOURCE,
      settings: { cubeStyle: 'hollow', colors: { up: 123, front: '#112233' } },
      algoStats: JSON.parse('{"__proto__":[{"id":"bad","caseId":"pll_t","origin":"quiz","durationMs":1000}]}'),
      timerSessions: JSON.parse('{"__proto__":[{"id":"bad"}],"3x3x3_s1":[{"id":"ok1","time":5000}]}')
    });
    const parsed = parseImportedProfileJson(maliciousJson);
    expect(Object.getPrototypeOf(parsed.algoStats)).toBe(Object.prototype);
    expect(Object.getPrototypeOf(parsed.timerSessions)).toBe(Object.prototype);
    expect(typeof parsed.settings.colors.up).toBe('string');
    expect(parsed.settings.colors.front).toBe('#112233');

    const emptyIdb = createMemoryIdbStore({
      [IDB_MIGRATED_KEY]: true,
      [IDB_MIGRATED_V3_KEY]: true,
      [IDB_SOLVES_KEY]: [],
      [IDB_COUNTER_KEY]: 1
    });
    const res = await importGlobalProfileMergeAsync(maliciousJson, emptyIdb.store);
    expect(res.warnings).toEqual([]);
    // Settings locaux intacts
    expect(JSON.parse(localStorage.getItem('rubiks_settings_v1')).cubeStyle).toBe('stickered');
  });
});
