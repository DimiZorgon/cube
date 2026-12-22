// src/utils/smartCube/quizCaseCatalog.js
// Catalogue et filtres unifiés pour les quiz OLL/PLL (Smart-Cube & 2-Sided PLL).

import { CFOP_DATA } from '../../data/cfopData.js';
import { resolveCanonicalCfopCaseId } from './cfopCaseIdentifier.js';

export const TWO_LOOK_OLL_CANONICAL_IDS = Object.freeze([
  'foll_45', // T (Line)
  'foll_44', // P (L-Shape)
  'foll_2',  // Zamboni (Dot)
  'foll_26', // Antisune
  'foll_27', // Sune
  'foll_21', // H
  'foll_22', // Pi
  'foll_24', // T
  'foll_25', // L
  'foll_23'  // U
]);

export const TWO_LOOK_PLL_IDS = Object.freeze([
  'pll_t',
  'pll_y',
  'pll_ua',
  'pll_ub',
  'pll_z',
  'pll_h'
]);

const TWO_LOOK_OLL_SET = new Set(TWO_LOOK_OLL_CANONICAL_IDS);
const TWO_LOOK_PLL_SET = new Set(TWO_LOOK_PLL_IDS);

let cachedCases = null;

export function getAllQuizCases() {
  if (cachedCases) return cachedCases;
  const list = [];

  (CFOP_DATA.OLL || []).forEach((group, groupIndex) => {
    const groupKey = `data.group.cfop.OLL.${groupIndex}`;
    for (const c of group.cases || []) {
      list.push({
        id: c.id,
        name: c.name,
        category: 'OLL',
        group: group.group,
        groupKey,
        alg: c.alg,
        twoLook: TWO_LOOK_OLL_SET.has(c.id)
      });
    }
  });

  (CFOP_DATA.PLL || []).forEach((group, groupIndex) => {
    const groupKey = `data.group.cfop.PLL.${groupIndex}`;
    for (const c of group.cases || []) {
      list.push({
        id: c.id,
        name: c.name,
        category: 'PLL',
        group: group.group,
        groupKey,
        alg: c.alg,
        twoLook: TWO_LOOK_PLL_SET.has(c.id)
      });
    }
  });

  cachedCases = list;
  return list;
}

export function getQuizFamilies(category = 'BOTH') {
  const families = [];
  const seen = new Set();

  if (category === 'OLL' || category === 'BOTH') {
    (CFOP_DATA.OLL || []).forEach((g, groupIndex) => {
      if (!seen.has(g.group)) {
        seen.add(g.group);
        families.push({ category: 'OLL', group: g.group, groupKey: `data.group.cfop.OLL.${groupIndex}` });
      }
    });
  }

  if (category === 'PLL' || category === 'BOTH') {
    (CFOP_DATA.PLL || []).forEach((g, groupIndex) => {
      if (!seen.has(g.group)) {
        seen.add(g.group);
        families.push({ category: 'PLL', group: g.group, groupKey: `data.group.cfop.PLL.${groupIndex}` });
      }
    });
  }

  return families;
}

/**
 * Vérifie si un cas canonique (`foll_21` / `pll_t`) est marqué comme maîtrisé,
 * en tenant compte des alias 2-Look (`oll_21` ↔ `foll_21`).
 */
export function isCaseMastered(caseId, learnedIds = []) {
  if (!caseId || !Array.isArray(learnedIds) || learnedIds.length === 0) return false;
  const canonical = resolveCanonicalCfopCaseId(caseId);
  for (const id of learnedIds) {
    if (resolveCanonicalCfopCaseId(id) === canonical) return true;
  }
  return false;
}

export function filterQuizCases({
  categoryMode = 'BOTH',
  masteryFilter = 'all',
  selectedFamilies = [],
  preset = null,
  learnedIds = []
} = {}) {
  const all = getAllQuizCases();
  let pool = all;

  if (preset === '2look-oll') {
    pool = all.filter(c => c.category === 'OLL' && c.twoLook);
  } else if (preset === '2look-pll') {
    pool = all.filter(c => c.category === 'PLL' && c.twoLook);
  } else {
    if (categoryMode === 'OLL' || categoryMode === 'PLL') {
      pool = pool.filter(c => c.category === categoryMode);
    }
    if (Array.isArray(selectedFamilies) && selectedFamilies.length > 0) {
      const famSet = new Set(selectedFamilies);
      pool = pool.filter(c => famSet.has(c.group));
    }
  }

  if (masteryFilter === 'mastered') {
    pool = pool.filter(c => isCaseMastered(c.id, learnedIds));
  } else if (masteryFilter === 'unmastered') {
    pool = pool.filter(c => !isCaseMastered(c.id, learnedIds));
  }

  return pool;
}
