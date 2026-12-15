import { describe, it, expect } from 'vitest';
import {
  safeTps,
  getEffectiveTime,
  calculateWcaAo5,
  calculateWcaAo12,
  calculateWcaMo3,
  calculateSessionStats,
} from '../../../src/utils/smartCube/wcaStats.js';

describe('safeTps', () => {
  it('retourne la valeur TPS arrondie à 2 décimales et 0 pour les cas invalides', () => {
    expect(safeTps(10, 1000)).toBe(10);
    expect(safeTps(20, 2000)).toBe(10);
    expect(safeTps(15, 4000)).toBe(3.75);
    expect(safeTps(0, 1000)).toBe(0);
    expect(safeTps(10, 0)).toBe(0);
    expect(safeTps(-5, 1000)).toBe(0);
    expect(safeTps(NaN, 1000)).toBe(0);
  });
});

describe('getEffectiveTime', () => {
  it('retourne le temps effectif avec pénalité +2, DNF ou brut', () => {
    expect(getEffectiveTime(5000)).toBe(5000);
    expect(getEffectiveTime({ elapsedMs: 10000 })).toBe(10000);
    expect(getEffectiveTime({ timeMs: 8500, penalty: '+2' })).toBe(10500);
    expect(getEffectiveTime('DNF')).toBe(Infinity);
    expect(getEffectiveTime({ elapsedMs: 9000, penalty: 'dnf' })).toBe(Infinity);
    expect(getEffectiveTime({ elapsedMs: 9000, isDnf: true })).toBe(Infinity);
  });
});

describe('calculateWcaAo5', () => {
  it('calcule la moyenne élaguée de 5 résolutions', () => {
    expect(calculateWcaAo5([10, 12, 11, 13, 14])).toBe(12);
    expect(calculateWcaAo5([1000, 1200, 1100, 1300, 'DNF'])).toBe(1200);
    expect(calculateWcaAo5([1000, 1200, 'DNF', 1300, 'DNF'])).toBe('DNF');
    expect(calculateWcaAo5([1000, 1200, 1100, 1300])).toBeNull();
  });
});

describe('calculateWcaAo12', () => {
  it('calcule la moyenne élaguée de 12 résolutions', () => {
    const solves = [10, 12, 11, 13, 14, 15, 16, 17, 18, 19, 20, 21];
    expect(calculateWcaAo12(solves)).toBe(16);
    expect(calculateWcaAo12(solves.slice(0, 11))).toBeNull();
  });
});

describe('calculateWcaMo3', () => {
  it('calcule la moyenne arithmétique de 3 résolutions et gère les DNF', () => {
    expect(calculateWcaMo3([1000, 2000])).toBeNull();
    expect(calculateWcaMo3([1000, 2000, 3000])).toBe(2000);
    expect(calculateWcaMo3([1000, 2000, 'DNF'])).toBe('DNF');
  });
});

describe('calculateSessionStats', () => {
  it('retourne des statistiques vides si aucun solve', () => {
    expect(calculateSessionStats([])).toEqual({
      count: 0,
      best: null,
      worst: null,
      mo3: null,
      ao5: null,
      ao12: null,
      ao50: null,
      ao100: null,
      avgTps: null,
    });
  });

  it('calcule best, worst, mo3, ao5 et avgTps sur une session', () => {
    const solves = [
      { elapsedMs: 10000, tps: 4.0 },
      { elapsedMs: 12000, tps: 5.0 },
      { elapsedMs: 11000, tps: 6.0 },
      { elapsedMs: 13000, penalty: '+2', tps: 3.0 }, // 15000
      { elapsedMs: 9000, isDnf: true },
    ];
    const stats = calculateSessionStats(solves);
    expect(stats.count).toBe(5);
    expect(stats.best).toBe(10000);
    expect(stats.worst).toBe(15000);
    expect(stats.mo3).toBe('DNF');
    expect(stats.ao5).toBe(12667);
    expect(stats.avgTps).toBe(4.5);
  });
});


describe('calculateWcaMo3', () => {
  it('calcule la moyenne arithmétique de 3 résolutions et gère les DNF', () => {
    expect(calculateWcaMo3([1000, 2000])).toBeNull();
    expect(calculateWcaMo3([1000, 2000, 3000])).toBe(2000);
    expect(calculateWcaMo3([1000, 2000, 'DNF'])).toBe('DNF');
  });
});

describe('calculateSessionStats', () => {
  it('retourne des statistiques vides si aucun solve', () => {
    expect(calculateSessionStats([])).toEqual({
      count: 0,
      best: null,
      worst: null,
      mo3: null,
      ao5: null,
      ao12: null,
      ao50: null,
      ao100: null,
      avgTps: null,
    });
  });

  it('calcule best, worst, mo3, ao5 et avgTps sur une session', () => {
    const solves = [
      { elapsedMs: 10000, tps: 4.0 },
      { elapsedMs: 12000, tps: 5.0 },
      { elapsedMs: 11000, tps: 6.0 },
      { elapsedMs: 13000, penalty: '+2', tps: 3.0 }, // 15000
      { elapsedMs: 9000, isDnf: true },
    ];
    const stats = calculateSessionStats(solves);
    expect(stats.count).toBe(5);
    expect(stats.best).toBe(10000);
    expect(stats.worst).toBe(15000);
    expect(stats.mo3).toBe('DNF');
    expect(stats.ao5).toBe(12667);
    expect(stats.avgTps).toBe(4.5);
  });
});
