import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  formatLocalDateKey,
  parseLocalDateKey,
  shiftDateKey,
  diffDateKeys
} from '../../../src/utils/daily/dailyDate.js';
import { hashDailySeed, createSeededRng } from '../../../src/utils/daily/dailyPrng.js';
import {
  generateDailyScramble,
  generateDailyCross,
  generateDailyFewest,
  generateDailyChallenges
} from '../../../src/utils/daily/dailyGenerator.js';
import {
  generateDailyChallengesInWorker,
  generateDailyModeInWorker,
  generateDailyScrambleInWorker,
  generateDailyCrossInWorker,
  generateDailyFewestInWorker,
  clearDailyChallengeCache
} from '../../../src/utils/daily/dailyChallengeClient.js';
import {
  isDailyModeCompleted,
  isDailyDayCompleted,
  computeDailyStreakStats
} from '../../../src/utils/daily/dailyStreak.js';
import {
  toFiniteNumberOrNull,
  normalizeDailyHistory
} from '../../../src/utils/storage/dailyHistoryStorage.js';
import { useDailyHistoryStore } from '../../../src/store/useDailyHistoryStore.js';
import { CubeStateSimulator, SOLVED_FACELETS } from '../../../src/utils/cubeMath.js';
import { computeMoveMetrics } from '../../../src/utils/virtualMoveMetrics.js';
import { isCrossSolved } from '../../../src/utils/smartCube/solvePhaseDetector.js';
import {
  buildFullProfileExport,
  importGlobalProfileMergeAsync
} from '../../../src/utils/storage/profileExport.js';
import { loadDailyHistoryAsync } from '../../../src/utils/storage/dailyHistoryStorage.js';
import {
  IDB_SOLVES_KEY,
  IDB_MIGRATED_KEY,
  IDB_MIGRATED_V3_KEY,
  IDB_COUNTER_KEY
} from '../../../src/utils/smartCube/sessionStorage.js';
import { useLearnedAlgosStore } from '../../../src/store/useLearnedAlgosStore.js';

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

function findShortestSolutionHtm(scrambledFacelets, maxDepth) {
  const faces = ['U', 'D', 'R', 'L', 'F', 'B'];
  const mods = ['', "'", '2'];
  const allMoves = faces.flatMap((f) => mods.map((m) => `${f}${m}`));

  const queue = [{ state: scrambledFacelets, depth: 0, lastFace: null }];
  const visited = new Set([scrambledFacelets]);
  let head = 0;

  while (head < queue.length) {
    const { state, depth, lastFace } = queue[head++];
    if (state === SOLVED_FACELETS) return depth;
    if (depth >= maxDepth) continue;

    for (const move of allMoves) {
      if (move[0] === lastFace) continue;
      const sim = new CubeStateSimulator(state);
      sim.applyMove(move);
      const next = sim.getFaceletString();
      if (next === SOLVED_FACELETS) return depth + 1;
      if (!visited.has(next)) {
        visited.add(next);
        queue.push({ state: next, depth: depth + 1, lastFace: move[0] });
      }
    }
  }
  return Infinity;
}

describe('dailyDate & dailyPrng', () => {
  it('formate une date locale YYYY-MM-DD et rejette les dates calendaires invalides', () => {
    expect(formatLocalDateKey(new Date(2026, 2, 5))).toBe('2026-03-05');
    expect(parseLocalDateKey('2026-12-22')).toEqual({ year: 2026, month: 12, day: 22 });
    expect(parseLocalDateKey('2024-02-29')).toEqual({ year: 2024, month: 2, day: 29 });
    expect(parseLocalDateKey('2025-02-29')).toBeNull();
    expect(parseLocalDateKey('2026-02-30')).toBeNull();
    expect(parseLocalDateKey('2026-04-31')).toBeNull();
    expect(parseLocalDateKey('2026-13-01')).toBeNull();
    expect(parseLocalDateKey('22-12-2026')).toBeNull();
  });

  it('effectue des décalages et différences DST-safe', () => {
    expect(shiftDateKey('2026-03-28', 2)).toBe('2026-03-30');
    expect(shiftDateKey('2026-10-26', -2)).toBe('2026-10-24');
    expect(diffDateKeys('2026-03-30', '2026-03-28')).toBe(2);
    expect(diffDateKeys('2026-10-24', '2026-10-26')).toBe(-2);
    expect(() => shiftDateKey('2026-02-30', 1)).toThrow();
  });

  it('produit un PRNG FNV-1a + Mulberry32 déterministe dans [0, 1)', () => {
    const s1 = hashDailySeed('cube-daily-v1:2026-12-22:scramble');
    const s2 = hashDailySeed('cube-daily-v1:2026-12-22:scramble');
    const s3 = hashDailySeed('cube-daily-v1:2026-12-23:scramble');
    expect(s1).toBe(s2);
    expect(s1).not.toBe(s3);

    const rngA = createSeededRng(s1);
    const rngB = createSeededRng(s2);
    for (let i = 0; i < 20; i += 1) {
      const a = rngA();
      const b = rngB();
      expect(a).toBe(b);
      expect(a).toBeGreaterThanOrEqual(0);
      expect(a).toBeLessThan(1);
    }
  });
});

describe('dailyGenerator & dailyChallengeClient', () => {
  beforeEach(() => {
    clearDailyChallengeCache();
  });

  it('génère exactement les mêmes 3 défis sur des exécutions indépendantes pour une date donnée', () => {
    const run1 = generateDailyChallenges('2026-12-22');
    const run2 = generateDailyChallenges('2026-12-22');
    const otherDay = generateDailyChallenges('2026-12-23');

    expect(run1).toEqual(run2);
    expect(run1.scramble.moves).toHaveLength(21);
    expect(run1.cross.moves).toHaveLength(21);
    expect(run1.scramble.scramble).not.toBe(otherDay.scramble.scramble);
  });

  it('génère une croix optimale >= 3 coups sur la face U (blanc en haut)', () => {
    const dates = ['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23'];
    for (const dateKey of dates) {
      const crossChallenge = generateDailyCross(dateKey);
      expect(crossChallenge.optimalCross.face).toBe('U');
      expect(crossChallenge.optimalCross.moveCount).toBeGreaterThanOrEqual(3);

      const sim = new CubeStateSimulator(SOLVED_FACELETS);
      sim.applyMoves(crossChallenge.scramble);
      sim.applyMoves(crossChallenge.optimalCross.moves);
      expect(isCrossSolved(sim.getFaceletString(), 'U')).toBe(true);
    }
  });

  it('génère Daily Fewest avec targetMoves dans [3, 6], HTM exact et aucune solution plus courte', () => {
    const dates = [
      '2026-12-01',
      '2026-12-02',
      '2026-12-05',
      '2026-12-10',
      '2026-12-15',
      '2026-12-22'
    ];

    for (const dateKey of dates) {
      const fewest = generateDailyFewest(dateKey);
      expect(fewest.targetMoves).toBeGreaterThanOrEqual(3);
      expect(fewest.targetMoves).toBeLessThanOrEqual(6);
      expect(fewest.moves).toHaveLength(fewest.targetMoves);
      expect(computeMoveMetrics(fewest.moves).htm).toBe(fewest.targetMoves);

      const sim = new CubeStateSimulator(SOLVED_FACELETS);
      sim.applyMoves(fewest.moves);
      expect(sim.isSolved()).toBe(false);

      // Aucune solution HTM strictement inférieure à targetMoves (pour targetMoves <= 4 vérification BFS directe)
      if (fewest.targetMoves <= 4) {
        const shorter = findShortestSolutionHtm(sim.getFaceletString(), fewest.targetMoves - 1);
        expect(shorter).toBe(Infinity);
      }
    }
  });

  it('fournit un fallback sans Worker et met en cache par dateKey', async () => {
    const c1 = await generateDailyChallengesInWorker('2026-12-22');
    const c2 = await generateDailyChallengesInWorker('2026-12-22');
    expect(c1).toBe(c2);

    const scramble = await generateDailyScrambleInWorker('2026-12-22');
    const cross = await generateDailyCrossInWorker('2026-12-22');
    const fewest = await generateDailyFewestInWorker('2026-12-22');
    expect(scramble).toEqual(c1.scramble);
    expect(cross).toEqual(c1.cross);
    expect(fewest).toEqual(c1.fewest);

    const standaloneFewest = await generateDailyModeInWorker('2026-12-24', 'fewest');
    expect(standaloneFewest.dateKey).toBe('2026-12-24');
    expect(generateDailyScramble('2026-12-24').mode).toBe('scramble');
    await expect(generateDailyModeInWorker('2026-12-24', 'invalid')).rejects.toThrow();
  });
});

describe('dailyStreak (>= 1 sur 3 défis)', () => {
  it('valide une journée dès qu’au moins 1 des 3 modes est complété', () => {
    expect(isDailyDayCompleted(null)).toBe(false);

    // Scramble DNF uniquement -> non complété
    const dnfOnly = {
      date: '2026-12-22',
      scramble: {
        firstAttempt: { timeMs: 12000, penalty: 'dnf', moveCount: 50, tps: 4, source: 'timer', timestamp: 1000 },
        bestAttempt: { timeMs: 12000, penalty: 'dnf', moveCount: 50, tps: 4, source: 'timer', timestamp: 1000 },
        attemptsCount: 1
      }
    };
    expect(isDailyModeCompleted(dnfOnly, 'scramble')).toBe(false);
    expect(isDailyDayCompleted(dnfOnly)).toBe(false);

    // Scramble valide seul -> complété
    const scrambleOnly = {
      date: '2026-12-22',
      scramble: {
        firstAttempt: { timeMs: 12000, penalty: 'none', moveCount: 50, tps: 4, source: 'timer', timestamp: 1000 },
        bestAttempt: { timeMs: 12000, penalty: 'none', moveCount: 50, tps: 4, source: 'timer', timestamp: 1000 },
        attemptsCount: 1
      }
    };
    expect(isDailyDayCompleted(scrambleOnly)).toBe(true);

    // Cross seul -> complété
    const crossOnly = {
      date: '2026-12-23',
      cross: { bestTimeMs: 1900, bestMoveCount: 5, optimalMoveCount: 4, attemptsCount: 1, source: 'virtual', completedAt: 2000 }
    };
    expect(isDailyDayCompleted(crossOnly)).toBe(true);

    // Fewest non résolu (solved: false) -> non complété
    const fewestUnsolved = {
      date: '2026-12-24',
      fewest: { targetMoves: 5, bestMoveCount: 7, solved: false, attemptsCount: 1, completedAt: 3000 }
    };
    expect(isDailyModeCompleted(fewestUnsolved, 'fewest')).toBe(false);
    expect(isDailyDayCompleted(fewestUnsolved)).toBe(false);

    // Fewest résolu -> complété
    const fewestSolved = {
      date: '2026-12-24',
      fewest: { targetMoves: 5, bestMoveCount: 5, solved: true, attemptsCount: 2, completedAt: 4000 }
    };
    expect(isDailyDayCompleted(fewestSolved)).toBe(true);
  });

  it('calcule currentStreak (actif via aujourd’hui ou hier) et bestStreak', () => {
    const history = {
      '2026-12-10': { date: '2026-12-10', fewest: { targetMoves: 4, bestMoveCount: 4, solved: true, attemptsCount: 1, completedAt: 1 } },
      '2026-12-11': { date: '2026-12-11', cross: { bestTimeMs: 1500, bestMoveCount: 5, optimalMoveCount: 4, attemptsCount: 1, source: 'virtual', completedAt: 2 } },
      '2026-12-12': { date: '2026-12-12', fewest: { targetMoves: 5, bestMoveCount: 5, solved: true, attemptsCount: 1, completedAt: 3 } },
      '2026-12-20': { date: '2026-12-20', cross: { bestTimeMs: 1400, bestMoveCount: 4, optimalMoveCount: 4, attemptsCount: 1, source: 'virtual', completedAt: 4 } },
      '2026-12-21': { date: '2026-12-21', fewest: { targetMoves: 3, bestMoveCount: 3, solved: true, attemptsCount: 1, completedAt: 5 } }
    };

    // Aujourd'hui = 2026-12-22 (pas encore fait aujourd'hui, mais hier 2026-12-21 oui -> streak = 2)
    const statsYesterdayActive = computeDailyStreakStats(history, '2026-12-22');
    expect(statsYesterdayActive.currentStreak).toBe(2);
    expect(statsYesterdayActive.bestStreak).toBe(3);
    expect(statsYesterdayActive.totalCompletedDays).toBe(5);
    expect(statsYesterdayActive.completedDateSet.has('2026-12-21')).toBe(true);

    // Aujourd'hui = 2026-12-23 (trou d'un jour -> currentStreak = 0)
    const statsBroken = computeDailyStreakStats(history, '2026-12-23');
    expect(statsBroken.currentStreak).toBe(0);
    expect(statsBroken.bestStreak).toBe(3);
  });
});

describe('dailyHistoryStorage null-coercion regression & useDailyHistoryStore actions', () => {
  beforeEach(() => {
    useDailyHistoryStore.setState({ historyByDate: {}, isHydrated: true });
  });

  it('préserve null au lieu de coercer Number(null) === 0', () => {
    expect(toFiniteNumberOrNull(null)).toBeNull();
    expect(toFiniteNumberOrNull(undefined)).toBeNull();
    expect(toFiniteNumberOrNull('')).toBeNull();
    expect(toFiniteNumberOrNull(-5)).toBeNull();
    expect(toFiniteNumberOrNull(0)).toBe(0);

    const normalized = normalizeDailyHistory({
      '2026-12-22': {
        scramble: {
          firstAttempt: { timeMs: null, penalty: 'none' },
          bestAttempt: { timeMs: undefined, penalty: 'none' },
          attemptsCount: 0
        },
        cross: {
          bestTimeMs: null,
          bestMoveCount: null,
          optimalMoveCount: null,
          attemptsCount: 0
        },
        fewest: {
          targetMoves: 5,
          bestMoveCount: null,
          solved: false,
          attemptsCount: 0
        }
      },
      '2026-12-23': {
        cross: {
          bestTimeMs: 1200,
          bestMoveCount: null,
          optimalMoveCount: null,
          attemptsCount: 1
        }
      }
    });

    expect(normalized['2026-12-22']).toBeUndefined();
    expect(normalized['2026-12-23'].cross.bestTimeMs).toBe(1200);
    expect(normalized['2026-12-23'].cross.bestMoveCount).toBeNull();
    expect(normalized['2026-12-23'].cross.optimalMoveCount).toBeNull();
  });

  it('enregistre les tentatives Scramble et gère les bascules de pénalité (+2, DNF, dnf -> none)', async () => {
    const { store } = createMemoryIdbStore();
    const actions = useDailyHistoryStore.getState();

    // 1er essai : 10000ms
    actions.recordScrambleAttempt('2026-12-22', {
      timeMs: 10000,
      penalty: 'none',
      moveCount: 45,
      tps: 4.5,
      source: 'timer',
      timestamp: 1000
    }, store);

    // 2e essai : 9000ms (devient bestAttempt)
    const secondSnapshot = {
      timeMs: 9000,
      penalty: 'none',
      moveCount: 42,
      tps: 4.6,
      source: 'smart_cube',
      timestamp: 2000
    };
    actions.recordScrambleAttempt('2026-12-22', secondSnapshot, store);

    let day = useDailyHistoryStore.getState().historyByDate['2026-12-22'];
    expect(day.scramble.firstAttempt.timeMs).toBe(10000);
    expect(day.scramble.bestAttempt.timeMs).toBe(9000);
    expect(day.scramble.attemptsCount).toBe(2);

    // Pénalité +2 sur le 2e essai (9000 + 2000 = 11000ms > 10000ms -> bestAttempt redevient firstAttempt)
    actions.updateLatestScramblePenalty('2026-12-22', 2000, '+2', secondSnapshot, store);
    day = useDailyHistoryStore.getState().historyByDate['2026-12-22'];
    expect(day.scramble.bestAttempt.timestamp).toBe(1000);
    expect(day.scramble.bestAttempt.timeMs).toBe(10000);

    // Pénalité DNF majuscule normalisée -> 'dnf'
    actions.updateLatestScramblePenalty('2026-12-22', 2000, 'DNF', secondSnapshot, store);
    day = useDailyHistoryStore.getState().historyByDate['2026-12-22'];
    expect(day.scramble.bestAttempt.timestamp).toBe(1000);

    // Bascule dnf -> none avec attemptSnapshot : 9000ms redevient bestAttempt
    actions.updateLatestScramblePenalty('2026-12-22', 2000, 'none', secondSnapshot, store);
    day = useDailyHistoryStore.getState().historyByDate['2026-12-22'];
    expect(day.scramble.bestAttempt.timestamp).toBe(2000);
    expect(day.scramble.bestAttempt.penalty).toBe('none');
    expect(day.scramble.bestAttempt.timeMs).toBe(9000);
  });

  it('enregistre Cross et Fewest avec conservation des meilleurs scores et solved', () => {
    const { store } = createMemoryIdbStore();
    const actions = useDailyHistoryStore.getState();

    actions.recordCrossAttempt('2026-12-22', {
      timeMs: 2400,
      moveCount: 7,
      optimalMoveCount: 5,
      source: 'virtual',
      completedAt: 1000
    }, store);

    actions.recordCrossAttempt('2026-12-22', {
      timeMs: 2800,
      moveCount: 5,
      optimalMoveCount: 5,
      source: 'smart_cube',
      completedAt: 2000
    }, store);

    actions.recordFewestAttempt('2026-12-22', {
      targetMoves: 4,
      moveCount: 4,
      solved: true,
      completedAt: 3000
    }, store);

    actions.recordFewestAttempt('2026-12-22', {
      targetMoves: 4,
      moveCount: 7,
      solved: false,
      completedAt: 4000
    }, store);

    const day = useDailyHistoryStore.getState().historyByDate['2026-12-22'];
    expect(day.cross).toEqual({
      bestTimeMs: 2400,
      bestMoveCount: 5,
      optimalMoveCount: 5,
      attemptsCount: 2,
      source: 'smart_cube',
      completedAt: 2000
    });
    expect(day.fewest).toEqual({
      targetMoves: 4,
      bestMoveCount: 4,
      solved: true,
      attemptsCount: 2,
      completedAt: 4000
    });
  });

  it('préserve et fusionne les 3 modes Daily via profileExport', async () => {
    const mem = {};
    vi.stubGlobal('localStorage', {
      getItem: vi.fn((k) => mem[k] ?? null),
      setItem: vi.fn((k, v) => { mem[k] = String(v); }),
      removeItem: vi.fn((k) => { delete mem[k]; })
    });
    useLearnedAlgosStore.setState({ learnedIds: [] });

    const profileA = buildFullProfileExport({
      dailyHistory: {
        '2026-12-22': {
          scramble: {
            firstAttempt: { timeMs: 14000, penalty: 'none', moveCount: 55, tps: 3.9, source: 'timer', timestamp: 1000 },
            bestAttempt: { timeMs: 12500, penalty: 'none', moveCount: 50, tps: 4.0, source: 'timer', timestamp: 2000 },
            attemptsCount: 2
          },
          cross: { bestTimeMs: 2100, bestMoveCount: 6, optimalMoveCount: 4, attemptsCount: 1, source: 'virtual', completedAt: 2500 },
          fewest: { targetMoves: 5, bestMoveCount: 7, solved: false, attemptsCount: 1, completedAt: 2600 }
        }
      }
    });

    const profileB = buildFullProfileExport({
      dailyHistory: {
        '2026-12-22': {
          scramble: {
            firstAttempt: { timeMs: 15000, penalty: 'none', moveCount: 58, tps: 3.8, source: 'smart_cube', timestamp: 1500 },
            bestAttempt: { timeMs: 10900, penalty: 'none', moveCount: 46, tps: 4.2, source: 'smart_cube', timestamp: 3000 },
            attemptsCount: 3
          },
          cross: { bestTimeMs: 1900, bestMoveCount: 5, optimalMoveCount: 4, attemptsCount: 2, source: 'smart_cube', completedAt: 3500 },
          fewest: { targetMoves: 5, bestMoveCount: 5, solved: true, attemptsCount: 2, completedAt: 3600 }
        }
      }
    });

    const idb = createMemoryIdbStore({
      [IDB_MIGRATED_KEY]: true,
      [IDB_MIGRATED_V3_KEY]: true,
      [IDB_SOLVES_KEY]: [],
      [IDB_COUNTER_KEY]: 1
    });

    await importGlobalProfileMergeAsync(profileA, idb.store);
    await importGlobalProfileMergeAsync(profileB, idb.store);

    const merged = await loadDailyHistoryAsync(idb.store);
    const day = merged['2026-12-22'];
    expect(day.scramble.firstAttempt.timestamp).toBe(1000);
    expect(day.scramble.bestAttempt.timeMs).toBe(10900);
    expect(day.scramble.attemptsCount).toBe(3);
    expect(day.cross.bestMoveCount).toBe(5);
    expect(day.cross.bestTimeMs).toBe(1900);
    expect(day.fewest.solved).toBe(true);
    expect(day.fewest.bestMoveCount).toBe(5);
  });
});
