import { describe, it, expect } from 'vitest';
import {
  SPEED_TIMER_STORAGE_KEY,
  resolveSolveEpochMs,
  inferPuzzleIdFromSessionMeta,
  parseCsTimerExport,
  mergeCsTimerSessions,
  importCsTimerToSessions
} from '../../../src/utils/timer/csTimerImport.js';

describe('csTimerImport engine (R3)', () => {
  it('résout déterministement l epoch ms (timestamp, id > 1e11, Date.parse)', () => {
    expect(resolveSolveEpochMs({ timestamp: 1700000005000, id: '1' })).toBe(1700000005000);
    expect(resolveSolveEpochMs({ id: '1700000001234', date: '12:00' })).toBe(1700000001234);
    const iso = '2025-05-01T10:00:00.000Z';
    expect(resolveSolveEpochMs({ id: 'short', date: iso })).toBe(Date.parse(iso));
    expect(resolveSolveEpochMs({ id: 'short', date: '12:00' })).toBe(0);
  });

  it('infère les puzzles supportés (222..555) et ignore explicitement les scrType non supportés', () => {
    expect(inferPuzzleIdFromSessionMeta({ opt: { scrType: '222so' } })).toEqual({
      puzzleId: '2x2x2',
      supported: true,
      scrType: '222so'
    });
    expect(inferPuzzleIdFromSessionMeta({ opt: { scrType: '333' } })).toEqual({
      puzzleId: '3x3x3',
      supported: true,
      scrType: '333'
    });
    expect(inferPuzzleIdFromSessionMeta({ opt: { scrType: '444wca' } })).toEqual({
      puzzleId: '4x4x4',
      supported: true,
      scrType: '444wca'
    });
    expect(inferPuzzleIdFromSessionMeta({ opt: { scrType: '555wca' } })).toEqual({
      puzzleId: '5x5x5',
      supported: true,
      scrType: '555wca'
    });

    for (const scrType of ['666wca', '777', 'pyr', 'sq1', 'skewb', 'minx', 'clock']) {
      const res = inferPuzzleIdFromSessionMeta({ name: 'Other', opt: { scrType } });
      expect(res.supported).toBe(false);
      expect(res.puzzleId).toBeNull();
    }

    // Fallback sur le nom uniquement quand opt.scrType est absent
    expect(inferPuzzleIdFromSessionMeta({ name: '4x4x4 - Session 2', opt: {} }).puzzleId).toBe('4x4x4');
    expect(inferPuzzleIdFromSessionMeta({ name: 'Main', opt: {} }).puzzleId).toBe('3x3x3');
  });

  it('parse un export multi-sessions (+2, DNF, 0, scrType supportés et ignorés)', () => {
    const raw = JSON.stringify({
      session1: [
        [[0, 10500], "R U R' U'", '', 1700000100],
        [[2000, 12340], "F R U R' U' F'", 'plus two', 1700000200],
        [[-1, 9800], 'L2 D R2', '', 1700000300]
      ],
      session2: [
        [[0, 4500], "R U2 R'", '', 1700000400]
      ],
      session4: [
        [[0, 52000], 'Rw Uw2', '', 1700000500]
      ],
      session9: [
        [[0, 8000], 'U R L B', '', 1700000600]
      ],
      properties: {
        sessionData: JSON.stringify({
          1: { name: '3x3 Main', opt: { scrType: '333' } },
          2: { name: '2x2 Warmup', opt: { scrType: '222so' } },
          4: { name: '4x4 Practice', opt: { scrType: '444wca' } },
          9: { name: 'Pyraminx', opt: { scrType: 'pyr' } }
        })
      }
    });

    const parsed = parseCsTimerExport(raw);
    expect(SPEED_TIMER_STORAGE_KEY).toBe('rubiks_cstimer_sessions_v1');
    expect(parsed.skippedUnsupportedSessions).toBe(1);
    expect(parsed.skippedUnsupportedSolves).toBe(1);
    expect(parsed.totalParsedSolves).toBe(5);
    expect(Object.keys(parsed.sessions).sort()).toEqual(['2x2x2_s2', '3x3x3_s1', '4x4x4_s4']);

    // Tri du plus récent au plus ancien
    expect(parsed.sessions['3x3x3_s1'].map(s => s.penalty)).toEqual(['DNF', '+2', null]);
    expect(parsed.sessions['3x3x3_s1'].map(s => s.time)).toEqual([9800, 12340, 10500]);
    expect(parsed.sessions['2x2x2_s2'][0].scramble).toBe("R U2 R'");
  });

  it('fusionne de manière non destructive et idempotente (round-trip SpeedTimer.handleExportCsTimer)', () => {
    const existing = {
      '3x3x3_s1': [
        {
          id: '1700000100450',
          time: 10500,
          penalty: null,
          scramble: "R U R' U'",
          date: '10:15'
        }
      ],
      '5x5x5_s1': [
        {
          id: '1700000000100',
          time: 95000,
          penalty: null,
          scramble: 'Rw2 Uw',
          date: '09:00'
        }
      ]
    };

    // Simule un fichier généré par SpeedTimer.handleExportCsTimer (sans scrType, timestampSec = floor(Number(id)/1000))
    const reExportFromSpeedTimer = {
      session1: [
        [[0, 10500], "R U R' U'", '', 1700000100]
      ],
      properties: {
        sessionData: JSON.stringify({
          1: { name: '3x3x3 - Session 1', opt: {} }
        })
      }
    };

    const roundTrip = importCsTimerToSessions(existing, reExportFromSpeedTimer);
    expect(roundTrip.addedCount).toBe(0);
    expect(roundTrip.skippedCount).toBe(1);
    expect(roundTrip.sessions['3x3x3_s1']).toHaveLength(1);
    expect(roundTrip.sessions['5x5x5_s1']).toHaveLength(1);

    // Import avec 1 doublon + 1 nouveau solve plus récent + 1 solve plus ancien
    const secondImport = {
      session1: [
        [[0, 10500], "R U R' U'", '', 1700000100],
        [[2000, 11200], 'F2 L2', '', 1700000900],
        [[0, 9900], 'U2 D2', '', 1700000050]
      ],
      properties: {
        sessionData: {
          1: { name: '3x3', opt: { scrType: '333' } }
        }
      }
    };

    const mergedOnce = importCsTimerToSessions(existing, secondImport);
    expect(mergedOnce.addedCount).toBe(2);
    expect(mergedOnce.skippedCount).toBe(1);
    expect(mergedOnce.sessions['3x3x3_s1']).toHaveLength(3);
    // Vérifie l'ordre newest-first malgré un solve existant sans .timestamp
    expect(mergedOnce.sessions['3x3x3_s1'].map(s => s.time)).toEqual([11200, 10500, 9900]);
    expect(mergedOnce.sessions['5x5x5_s1']).toHaveLength(1);

    // Ré-import du même payload -> 0 ajout
    const mergedTwice = importCsTimerToSessions(mergedOnce.sessions, secondImport);
    expect(mergedTwice.addedCount).toBe(0);
    expect(mergedTwice.skippedCount).toBe(3);

    // mergeCsTimerSessions direct avec clé brute session3
    const directMerge = mergeCsTimerSessions(existing, {
      session3: [{ id: 'x1', time: 13000, penalty: null, scramble: 'R2', timestamp: 1700001000000 }]
    });
    expect(directMerge.addedCount).toBe(1);
    expect(directMerge.sessions['3x3x3_s3']).toHaveLength(1);
  });

  it('rejette les exports JSON invalides ou sans session', () => {
    expect(() => parseCsTimerExport('')).toThrow();
    expect(() => parseCsTimerExport('{not json')).toThrow();
    expect(() => parseCsTimerExport('[]')).toThrow();
    expect(() => parseCsTimerExport({ properties: {} })).toThrow();
  });
});
