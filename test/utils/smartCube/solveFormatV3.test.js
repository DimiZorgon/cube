import { describe, it, expect } from 'vitest';
import {
  normalizeSolveToV3,
  loadSmartCubeSolvesAsync,
  IDB_SOLVES_KEY,
  IDB_SOLVES_V2_KEY,
  IDB_COUNTER_KEY,
  IDB_MIGRATED_KEY,
  IDB_MIGRATED_V3_KEY
} from '../../../src/utils/smartCube/sessionStorage.js';
import {
  getSolveElapsedMs,
  getSolveTimestamp,
  getSolveMoves,
  getSolveMoveCount,
  getSolveTps,
  getSolvePauses,
  computeSolveFluency,
  isSolveDnf,
  getPhaseMoves,
  getPhaseTps,
  getPhaseExecutionTps,
  buildAnnotatedReconstruction
} from '../../../src/utils/smartCube/solveMetrics.js';
import {
  EXPORT_VERSION,
  buildFullJsonExport,
  buildCsvExport,
  buildCsTimerExport,
  parseImportedSolvesJson,
  parseImportedSolvesInput,
  compressJsonToGzip,
  isGzipBytes,
  isGzipSupported
} from '../../../src/utils/smartCube/solveExport.js';
import { calculateSessionStats } from '../../../src/utils/smartCube/wcaStats.js';
import { prepareEvolutionChartData } from '../../../src/utils/smartCube/chartStats.js';
import { encodeReplayPayload, decodeReplayPayload } from '../../../src/utils/smartCube/replayCodec.js';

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

function makeLegacyV2Solve() {
  const baseTs = 1710000000000;
  const f2lBreakdown = {
    f1: {
      slot: 'FR',
      durationMs: 1200,
      splitMs: 2200,
      timestamp: baseTs + 2200,
      moveCount: 2,
      moves: 2,
      tps: 1.67,
      startMoveIndex: 2,
      endMoveIndex: 3,
      recognitionMs: 500,
      executionMs: 700
    }
  };
  return {
    id: 'solve-1710000000000-ab12c',
    solveNumber: 7,
    timestamp: baseTs,
    date: baseTs,
    elapsedMs: 5000,
    timeMs: 5000,
    moveCount: 6,
    tps: 1.2,
    scramble: "R U R' U'",
    moves: "U R U' R' R U'",
    moveTimings: [
      { move: 'U', timestamp: baseTs, relMs: 0, stepTime: 0, cubeTimestamp: 100, serial: 1 },
      { move: 'R', timestamp: baseTs + 300, relMs: 300, stepTime: 300, cubeTimestamp: 400, serial: 2 },
      { move: "U'", timestamp: baseTs + 800, relMs: 800, stepTime: 500, cubeTimestamp: 900, serial: 3 },
      { move: "R'", timestamp: baseTs + 1000, relMs: 1000, stepTime: 200, cubeTimestamp: 1100, serial: 4 },
      { move: 'R', timestamp: baseTs + 1600, relMs: 1600, stepTime: 600, cubeTimestamp: 1700, serial: 5 },
      { move: "U'", timestamp: baseTs + 1850, relMs: 1850, stepTime: 250, cubeTimestamp: 1950, serial: 6 }
    ],
    pauses: {
      count: 2,
      totalPauseMs: 1100,
      maxPauseMs: 600,
      items: [
        { moveIndex: 3, move: "U'", durationMs: 500, atMs: 800, phase: 'cross' },
        { moveIndex: 5, move: 'R', durationMs: 600, atMs: 1600, phase: 'f2l' }
      ]
    },
    regrips: {
      count: 1,
      items: [
        { atMs: 800, moveIndex: 3, phase: 'cross', source: 'gyro', angleDeg: 72 }
      ]
    },
    crossFace: 'D',
    droppedPackets: 1,
    penalty: '+2',
    isDnf: false,
    splits: {
      cross: {
        phase: 'cross',
        name: 'Cross',
        durationMs: 1000,
        splitMs: 1000,
        moveCount: 2,
        moves: 2,
        tps: 2,
        skipped: false,
        startMoveIndex: 0,
        endMoveIndex: 1,
        recognitionMs: 0,
        executionMs: 1000,
        executionTps: 2
      },
      f2l: {
        phase: 'f2l',
        name: 'F2L',
        durationMs: 1200,
        splitMs: 2200,
        moveCount: 2,
        moves: 2,
        tps: 1.67,
        skipped: false,
        startMoveIndex: 2,
        endMoveIndex: 3,
        recognitionMs: 500,
        executionMs: 700,
        executionTps: 2.86,
        breakdown: f2lBreakdown
      },
      oll: {
        phase: 'oll',
        name: 'OLL',
        durationMs: 1000,
        splitMs: 3200,
        moveCount: 1,
        moves: 1,
        tps: 1,
        skipped: false,
        startMoveIndex: 4,
        endMoveIndex: 4,
        recognitionMs: 600,
        executionMs: 400,
        executionTps: 2.5
      },
      pll: {
        phase: 'pll',
        name: 'PLL',
        durationMs: 1800,
        splitMs: 5000,
        moveCount: 1,
        moves: 1,
        tps: 0.56,
        skipped: false,
        startMoveIndex: 5,
        endMoveIndex: 5,
        recognitionMs: 250,
        executionMs: 1550,
        executionTps: 0.65
      },
      f2lBreakdown
    },
    f2lBreakdown,
    steps: [{ phase: 'cross', name: 'Cross', durationMs: 1000, splitMs: 1000, moveCount: 2, moves: 2, tps: 2, skipped: false }]
  };
}

describe('SmartCube solve format v3', () => {
  it('strips all redundant/dead v2 fields while preserving canonical data and gyro regrips', () => {
    const v2 = makeLegacyV2Solve();
    const v3 = normalizeSolveToV3(v2);

    expect(v3).not.toHaveProperty('date');
    expect(v3).not.toHaveProperty('timeMs');
    expect(v3).not.toHaveProperty('isDnf');
    expect(v3).not.toHaveProperty('moves');
    expect(v3).not.toHaveProperty('moveCount');
    expect(v3).not.toHaveProperty('tps');
    expect(v3).not.toHaveProperty('pauses');
    expect(v3).not.toHaveProperty('steps');
    expect(v3.splits).not.toHaveProperty('f2lBreakdown');
    expect(v3.splits.f2l).not.toHaveProperty('breakdown');

    for (const timing of v3.moveTimings) {
      expect(Object.keys(timing).sort()).toEqual(['move', 'relMs', 'stepTime']);
    }

    for (const phase of ['cross', 'f2l', 'oll', 'pll']) {
      expect(v3.splits[phase]).not.toHaveProperty('phase');
      expect(v3.splits[phase]).not.toHaveProperty('name');
      expect(v3.splits[phase]).not.toHaveProperty('moveCount');
      expect(v3.splits[phase]).not.toHaveProperty('tps');
      expect(v3.splits[phase]).not.toHaveProperty('executionTps');
    }

    expect(v3.f2lBreakdown.f1).not.toHaveProperty('timestamp');
    expect(v3.f2lBreakdown.f1).not.toHaveProperty('moveCount');
    expect(v3.f2lBreakdown.f1).not.toHaveProperty('tps');
    expect(v3.regrips).toEqual(v2.regrips);
    expect(v3.droppedPackets).toBe(1);
    expect(v3.penalty).toBe('+2');
  });

  it('preserves quota-compacted solves without moveTimings', () => {
    const compacted = {
      id: 'solve-1710000000000-comp1',
      timestamp: 1710000000000,
      elapsedMs: 10000,
      moves: "R U R' U'",
      pauses: {
        count: 1,
        totalPauseMs: 600,
        maxPauseMs: 600,
        items: [{ moveIndex: 3, move: "R'", durationMs: 600, atMs: 1200, phase: 'cross' }]
      },
      scramble: "R U R' U'"
    };
    const v3 = normalizeSolveToV3(compacted);
    expect(v3).not.toHaveProperty('moveTimings');
    expect(getSolveMoves(v3)).toBe("R U R' U'");
    expect(getSolveMoveCount(v3)).toBe(4);
    expect(getSolveTps(v3)).toBe(0.4);
    expect(getSolvePauses(v3)).toEqual(compacted.pauses);
  });

  it('keeps full metric parity between v2 and normalized v3 solves', () => {
    const v2 = makeLegacyV2Solve();
    const v3 = normalizeSolveToV3(v2);

    expect(getSolveElapsedMs(v3)).toBe(getSolveElapsedMs(v2));
    expect(getSolveTimestamp(v3)).toBe(getSolveTimestamp(v2));
    expect(getSolveMoves(v3)).toBe(getSolveMoves(v2));
    expect(getSolveMoveCount(v3)).toBe(getSolveMoveCount(v2));
    expect(getSolveTps(v3)).toBe(getSolveTps(v2));
    expect(isSolveDnf(v3)).toBe(isSolveDnf(v2));
    expect(getSolvePauses(v3)).toEqual(getSolvePauses(v2));
    expect(computeSolveFluency(v3)).toBe(computeSolveFluency(v2));
    expect(getPhaseMoves(v3.splits.f2l)).toBe(getPhaseMoves(v2.splits.f2l));
    expect(getPhaseTps(v3.splits.f2l)).toBe(getPhaseTps(v2.splits.f2l));
    expect(getPhaseExecutionTps(v3.splits.f2l)).toBe(getPhaseExecutionTps(v2.splits.f2l));

    expect(calculateSessionStats([v3])).toEqual(calculateSessionStats([v2]));

    const chartV2 = prepareEvolutionChartData([v2]);
    const chartV3 = prepareEvolutionChartData([v3]);
    expect(chartV3[0].timeMs).toBe(chartV2[0].timeMs);
    expect(chartV3[0].moveCount).toBe(chartV2[0].moveCount);
    expect(chartV3[0].tps).toBe(chartV2[0].tps);
    expect(chartV3[0].timestamp).toBe(chartV2[0].timestamp);

    expect(buildAnnotatedReconstruction(v3)).toEqual(buildAnnotatedReconstruction(v2));
    expect(buildCsvExport([v3])).toBe(buildCsvExport([v2]));

    const csV2 = buildCsTimerExport([v2]);
    const csV3 = buildCsTimerExport([v3]);
    expect(csV3.session1).toEqual(csV2.session1);
  });

  it('exports compact v3 tuple JSON significantly smaller than v2 and round-trips losslessly', () => {
    const v2 = makeLegacyV2Solve();
    const v2Json = JSON.stringify({ version: 2, exportedAt: '2026-01-01T00:00:00.000Z', source: 'cube-smartcube', count: 1, solves: [v2] }, null, 2);

    const importedFromV2 = parseImportedSolvesJson(v2Json);
    const v3Export = buildFullJsonExport(importedFromV2);
    expect(v3Export.version).toBe(EXPORT_VERSION);
    expect(v3Export.solves[0].moveTimings).toEqual([
      ['U', 0],
      ['R', 300],
      ["U'", 500],
      ["R'", 200],
      ['R', 600],
      ["U'", 250]
    ]);

    const v3Json = JSON.stringify(v3Export);
    expect(v3Json.length).toBeLessThan(v2Json.length / 2);

    const roundTripped = parseImportedSolvesJson(v3Json);
    expect(roundTripped).toEqual(importedFromV2);
  });

  it('round-trips Gzip export and rejects unsupported future versions', async () => {
    expect(() => parseImportedSolvesJson(JSON.stringify({ version: 99, solves: [] }))).toThrow(/v99/);

    if (!isGzipSupported()) return;

    const v3 = normalizeSolveToV3(makeLegacyV2Solve());
    const exported = buildFullJsonExport([v3]);
    const gzBytes = await compressJsonToGzip(JSON.stringify(exported));
    expect(isGzipBytes(gzBytes)).toBe(true);

    const reimported = await parseImportedSolvesInput(gzBytes);
    expect(reimported).toEqual([v3]);
  });

  it('migrates IndexedDB v2 -> v3 while leaving smartcube_solves_v2 intact as backup', async () => {
    const v2 = makeLegacyV2Solve();
    const { store, backing } = createMemoryIdbStore({
      [IDB_MIGRATED_KEY]: true,
      [IDB_SOLVES_V2_KEY]: [v2],
      [IDB_COUNTER_KEY]: 8
    });

    const res = await loadSmartCubeSolvesAsync(store);
    expect(res.storageError).toBe(false);
    expect(res.nextSolveNumber).toBe(8);
    expect(res.solves).toHaveLength(1);
    expect(res.solves[0]).not.toHaveProperty('date');
    expect(res.solves[0]).not.toHaveProperty('pauses');
    expect(backing.get(IDB_MIGRATED_V3_KEY)).toBe(true);
    expect(backing.get(IDB_SOLVES_KEY)).toEqual(res.solves);
    expect(backing.get(IDB_SOLVES_V2_KEY)).toEqual([v2]);
  });

  it('round-trips replayCodec on v3 solves and emits a clean v3 shared solve', async () => {
    const v3 = normalizeSolveToV3(makeLegacyV2Solve());
    const encoded = await encodeReplayPayload(v3);
    const decoded = await decodeReplayPayload(encoded);

    expect(decoded.isShared).toBe(true);
    expect(decoded).not.toHaveProperty('date');
    expect(decoded).not.toHaveProperty('timeMs');
    expect(decoded).not.toHaveProperty('isDnf');
    expect(decoded).not.toHaveProperty('steps');
    expect(decoded).not.toHaveProperty('pauses');
    expect(decoded.penalty).toBe('+2');
    expect(getSolveMoves(decoded)).toBe(getSolveMoves(v3));
    expect(getSolveElapsedMs(decoded)).toBe(getSolveElapsedMs(v3));
  });
});
