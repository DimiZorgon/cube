import { describe, it, expect } from 'vitest';
import {
  buildFullJsonExport,
  buildCsvExport,
  buildCsTimerExport,
  downloadBlobFile,
  parseImportedSolvesJson,
} from '../../../src/utils/smartCube/solveExport.js';

describe('solveExport', () => {
  const sampleSolves = [
    {
      id: 's1',
      elapsedMs: 12340,
      penalty: 'none',
      moveCount: 48,
      tps: 3.89,
      scramble: "R U R' U'",
      moves: ['R', 'U', "R'", "U'"],
      timestamp: 1700000000000,
    },
    {
      id: 's2',
      elapsedMs: 10000,
      penalty: '+2',
      scramble: 'F2 L2',
      timestamp: 1700000010000,
    },
    {
      id: 's3',
      elapsedMs: 9000,
      isDnf: true,
      scramble: 'D2',
      timestamp: 1700000020000,
    },
  ];

  it('construit un export JSON complet v3 et le ré-importe', () => {
    const exported = buildFullJsonExport(sampleSolves);
    expect(exported.version).toBe(3);
    expect(exported.source).toBe('cube-smartcube');
    expect(exported.count).toBe(3);
    expect(exported.solves[0].id).toBe('s1');
    expect(exported.solves[0].elapsedMs).toBe(12340);
    expect(exported.solves[0].moves).toBe("R U R' U'");

    const parsed = parseImportedSolvesJson(JSON.stringify(exported));
    expect(parsed).toHaveLength(3);
  });

  it('construit un export CSV avec BOM et gestion des pénalités', () => {
    const csv = buildCsvExport(sampleSolves);
    expect(csv.startsWith('\uFEFFid,date_iso,time_ms')).toBe(true);
    const lines = csv.split('\r\n');
    expect(lines).toHaveLength(4);
    expect(lines[1]).toContain('12340,none,12340');
    expect(lines[2]).toContain('10000,+2,12000');
    expect(lines[3]).toContain('9000,dnf,DNF');
  });

  it('construit un export au format csTimer et gère downloadBlobFile sans DOM', () => {
    const cs = buildCsTimerExport(sampleSolves, 'Ma Session');
    expect(cs.session1).toHaveLength(3);
    expect(cs.session1[0][0]).toEqual([0, 12340]);
    expect(cs.session1[1][0]).toEqual([2000, 10000]);
    expect(cs.session1[2][0]).toEqual([-1, 9000]);
    expect(cs.properties.sessionData).toContain('Ma Session');

    expect(downloadBlobFile('test', 'out.txt')).toBe(false);
  });
});
