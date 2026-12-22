import { describe, it, expect } from 'vitest';
import {
  DEFAULT_DRILL_MIN,
  DEFAULT_DRILL_MAX,
  computeCaseWeaknessMetrics,
  rankWeakCases,
  selectWeakDrillCases,
  pickNextWeightedDrillCase,
  advanceDrillCaseState
} from '../../../src/utils/smartCube/weaknessDrill.js';

function makeAttempt(caseId, durationMs, extra = {}) {
  return {
    id: extra.id || `${caseId}_${durationMs}_${Math.random().toString(36).slice(2, 7)}`,
    caseId,
    category: caseId.startsWith('pll') ? 'PLL' : 'OLL',
    origin: extra.origin || 'quiz',
    timestamp: extra.timestamp || 1700000000000,
    durationMs,
    recognitionMs: extra.recognitionMs ?? Math.round(durationMs * 0.25),
    executionMs: extra.executionMs ?? Math.round(durationMs * 0.75),
    moves: extra.moves ?? 10,
    tps: extra.tps
  };
}

describe('weaknessDrill engine (R2)', () => {
  it('calcule le score composite et classe plus haut les cas plus lents, irréguliers, longs à reconnaître et à faible TPS', () => {
    const fastConsistent = computeCaseWeaknessMetrics([
      makeAttempt('pll_t', 1200, { recognitionMs: 200, executionMs: 1000, tps: 10 }),
      makeAttempt('pll_t', 1250, { recognitionMs: 200, executionMs: 1050, tps: 9.5 })
    ]);
    const slowIrregularLowTps = computeCaseWeaknessMetrics([
      makeAttempt('pll_nb', 1600, { recognitionMs: 700, executionMs: 900, tps: 4.5 }),
      makeAttempt('pll_nb', 4200, { recognitionMs: 1500, executionMs: 2700, tps: 2.2 })
    ]);
    const sameMeanMoreIrregular = computeCaseWeaknessMetrics([
      makeAttempt('pll_ga', 1000, { recognitionMs: 250, executionMs: 750, tps: 6 }),
      makeAttempt('pll_ga', 3000, { recognitionMs: 250, executionMs: 2750, tps: 6 })
    ]);
    const sameMeanSteady = computeCaseWeaknessMetrics([
      makeAttempt('pll_gb', 2000, { recognitionMs: 250, executionMs: 1750, tps: 6 }),
      makeAttempt('pll_gb', 2000, { recognitionMs: 250, executionMs: 1750, tps: 6 })
    ]);

    expect(fastConsistent).not.toBeNull();
    expect(slowIrregularLowTps.weaknessScore).toBeGreaterThan(fastConsistent.weaknessScore);
    expect(sameMeanMoreIrregular.stdDevMs).toBeGreaterThan(0);
    expect(sameMeanSteady.stdDevMs).toBe(0);
    expect(sameMeanMoreIrregular.weaknessScore).toBeGreaterThan(sameMeanSteady.weaknessScore);
    expect(computeCaseWeaknessMetrics([])).toBeNull();

    const fallbackFromNullTps = computeCaseWeaknessMetrics([
      { caseId: 'pll_t', durationMs: 2500, recognitionMs: 500, executionMs: 2000, moves: 10, tps: null },
      { caseId: 'pll_t', durationMs: 2500, recognitionMs: 500, executionMs: null, moves: 10, tps: '' }
    ]);
    expect(fallbackFromNullTps.avgTps).toBe(5);
    expect(fallbackFromNullTps.avgExecutionMs).toBe(2000);
  });

  it('fusionne les alias canoniques OLL (oll_21 -> foll_21, 2oll_line -> foll_45) et filtre par catégorie / origine', () => {
    const statsByCase = {
      oll_21: [
        makeAttempt('oll_21', 3000, { id: 'a1', origin: 'quiz', timestamp: 1000 })
      ],
      foll_21: [
        makeAttempt('foll_21', 3000, { id: 'a1', origin: 'quiz', timestamp: 1000 }), // doublon d'id ignoré
        makeAttempt('foll_21', 4000, { id: 'a2', origin: 'full_solve', timestamp: 2000 })
      ],
      '2oll_line': [
        makeAttempt('2oll_line', 1800, { id: 'b1', origin: 'quiz', timestamp: 1500 })
      ],
      pll_t: [
        makeAttempt('pll_t', 5000, { id: 'c1', origin: 'full_solve', timestamp: 2500 })
      ]
    };

    const rankedAll = rankWeakCases(statsByCase);
    expect(rankedAll.map(c => c.caseId)).toEqual(['pll_t', 'foll_21', 'foll_45']);
    const foll21 = rankedAll.find(c => c.caseId === 'foll_21');
    expect(foll21.count).toBe(2);
    expect(foll21.avgDurationMs).toBe(3500);

    const rankedOllOnly = rankWeakCases(statsByCase, { categoryMode: 'OLL' });
    expect(rankedOllOnly.every(c => c.category === 'OLL')).toBe(true);
    expect(rankedOllOnly.map(c => c.caseId)).toEqual(['foll_21', 'foll_45']);

    const rankedQuizOnly = rankWeakCases(statsByCase, { originFilter: 'quiz' });
    expect(rankedQuizOnly.find(c => c.caseId === 'pll_t')).toBeUndefined();
    expect(rankedQuizOnly.find(c => c.caseId === 'foll_21').count).toBe(1);
  });

  it('sélectionne 5 à 10 cas quand assez de stats existent, 1..4 si moins, et [] si 0', () => {
    const empty = selectWeakDrillCases({});
    expect(empty).toEqual({ cases: [], totalRanked: 0, hasEnoughStats: false });

    const fewStats = {
      pll_t: [makeAttempt('pll_t', 2200)],
      pll_y: [makeAttempt('pll_y', 2800)],
      foll_27: [makeAttempt('foll_27', 1900)]
    };
    const fewSelection = selectWeakDrillCases(fewStats);
    expect(fewSelection.hasEnoughStats).toBe(true);
    expect(fewSelection.totalRanked).toBe(3);
    expect(fewSelection.cases).toHaveLength(3);
    expect(fewSelection.cases[0].caseId).toBe('pll_y');

    const twelveIds = [
      'pll_t', 'pll_y', 'pll_ua', 'pll_ub', 'pll_z', 'pll_h',
      'foll_21', 'foll_22', 'foll_23', 'foll_24', 'foll_25', 'foll_26'
    ];
    const richStats = {};
    twelveIds.forEach((id, idx) => {
      richStats[id] = [makeAttempt(id, 1500 + idx * 300)];
    });

    const defaultSel = selectWeakDrillCases(richStats);
    expect(defaultSel.totalRanked).toBe(12);
    expect(defaultSel.cases.length).toBeGreaterThanOrEqual(DEFAULT_DRILL_MIN);
    expect(defaultSel.cases.length).toBeLessThanOrEqual(DEFAULT_DRILL_MAX);
    expect(defaultSel.cases).toHaveLength(8);
    expect(defaultSel.cases[0].caseId).toBe('foll_26');

    const min5Sel = selectWeakDrillCases(richStats, { targetCount: 3 });
    expect(min5Sel.cases).toHaveLength(5);

    const max10Sel = selectWeakDrillCases(richStats, { targetCount: 15 });
    expect(max10Sel.cases).toHaveLength(10);
  });

  it('applique la répétition espacée (cooldown, exclusion du dernier cas, décroissance de maîtrise)', () => {
    const weakCases = [
      { id: 'pll_y', caseId: 'pll_y', weaknessScore: 5.0 },
      { id: 'pll_t', caseId: 'pll_t', weaknessScore: 5.0 }
    ];

    // Exclut toujours lastCaseId quand plusieurs cas sont présents
    for (let i = 0; i < 5; i++) {
      const picked = pickNextWeightedDrillCase(weakCases, {}, 'pll_y', () => i / 5);
      expect(picked.id).toBe('pll_t');
    }

    // Avec 3 cas : un cas vu récemment avec fastStreak élevé reçoit un poids beaucoup plus faible
    const threeCases = [
      { id: 'case_a', caseId: 'case_a', weaknessScore: 4.0 },
      { id: 'case_b', caseId: 'case_b', weaknessScore: 4.0 },
      { id: 'case_c', caseId: 'case_c', weaknessScore: 4.0 }
    ];

    let state = { turnCount: 5, cases: {} };
    state = advanceDrillCaseState(state, 'case_a', 1000, 2000); // fast -> streak 1, turn 6
    state = advanceDrillCaseState(state, 'case_a', 1000, 2000); // fast -> streak 2, turn 7
    expect(state.cases.case_a.recentFastStreak).toBe(2);

    state = {
      turnCount: 8,
      cases: {
        ...state.cases,
        case_b: { lastSeenTurn: 1, recentFastStreak: 0, lastWasSlow: true }
      }
    };

    // case_c exclu car lastCaseId, tirage à 0.15 -> case_b (boosté) plutôt que case_a (cooldown + decay)
    const chosen = pickNextWeightedDrillCase(threeCases, state, 'case_c', () => 0.15);
    expect(chosen.id).toBe('case_b');

    expect(pickNextWeightedDrillCase([], state)).toBeNull();
    expect(pickNextWeightedDrillCase([threeCases[0]], state, 'case_a')).toEqual(threeCases[0]);
  });
});
