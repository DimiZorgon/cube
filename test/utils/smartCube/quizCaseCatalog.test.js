import { describe, it, expect } from 'vitest';
import {
  TWO_LOOK_OLL_CANONICAL_IDS,
  TWO_LOOK_PLL_IDS,
  getAllQuizCases,
  getQuizFamilies,
  isCaseMastered,
  filterQuizCases
} from '../../../src/utils/smartCube/quizCaseCatalog.js';

describe('quizCaseCatalog', () => {
  it('contient exactement 57 OLL et 21 PLL et expose leurs familles', () => {
    const all = getAllQuizCases();
    expect(all.filter(c => c.category === 'OLL')).toHaveLength(57);
    expect(all.filter(c => c.category === 'PLL')).toHaveLength(21);
    expect(getQuizFamilies('OLL').length).toBeGreaterThan(5);
    expect(getQuizFamilies('PLL').length).toBe(5);
  });

  it('gère les alias 2-Look OLL dans le filtre de maîtrise', () => {
    expect(isCaseMastered('foll_21', ['oll_21'])).toBe(true);
    expect(isCaseMastered('foll_27', ['oll_27'])).toBe(true);
    expect(isCaseMastered('foll_45', ['2oll_line'])).toBe(true);
    expect(isCaseMastered('foll_44', ['2oll_l'])).toBe(true);
    expect(isCaseMastered('foll_2', ['2oll_dot'])).toBe(true);
    expect(isCaseMastered('foll_45', ['pll_t'])).toBe(false);

    const masteredOll = filterQuizCases({
      categoryMode: 'OLL',
      masteryFilter: 'mastered',
      learnedIds: ['oll_21', '2oll_line']
    });
    expect(masteredOll.map(c => c.id).sort()).toEqual(['foll_21', 'foll_45']);
  });

  it('applique les présets 2-Look OLL et 2-Look PLL', () => {
    const twoLookOll = filterQuizCases({ preset: '2look-oll' });
    expect(twoLookOll).toHaveLength(TWO_LOOK_OLL_CANONICAL_IDS.length);
    const twoLookPll = filterQuizCases({ preset: '2look-pll' });
    expect(twoLookPll).toHaveLength(TWO_LOOK_PLL_IDS.length);
  });
});
