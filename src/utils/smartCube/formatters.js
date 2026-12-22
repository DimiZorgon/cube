// src/utils/smartCube/formatters.js
// Formatage canonique des temps Smart-Cube, noms CFOP et styles de phases CFOP (source unique).
import { formatTimerValue } from '../timerUtils.js';
import { CFOP_DATA } from '../../data/cfopData.js';

const CFOP_CASE_BY_ID = new Map();
for (const section of ['OLL', '2-LOOK OLL', 'PLL']) {
  for (const group of CFOP_DATA[section] || []) {
    for (const item of group.cases || []) {
      if (item?.id && !CFOP_CASE_BY_ID.has(item.id)) {
        CFOP_CASE_BY_ID.set(item.id, item);
      }
    }
  }
}

/**
 * Retourne le nom lisible (et localisé si `t` est fourni) d'un cas OLL/PLL (ex. "Sune", "Wario", "T")
 * à partir de son identifiant (`foll_27`, `oll_27`, `pll_t`, etc.).
 */
export function getCfopCaseDisplayName(caseId, t = null) {
  if (!caseId || typeof caseId !== 'string') return '';
  const direct = CFOP_CASE_BY_ID.get(caseId);
  const altId = caseId.startsWith('oll_')
    ? `f${caseId}`
    : caseId.startsWith('foll_')
    ? caseId.slice(1)
    : null;
  const item = direct || (altId ? CFOP_CASE_BY_ID.get(altId) : null);
  if (item) {
    if (typeof t === 'function') {
      const translated = t(`data.case.${item.id}.name`, { defaultValue: item.name });
      if (translated && translated !== `data.case.${item.id}.name`) {
        return translated;
      }
    }
    return item.name;
  }
  return caseId.replace(/^f?oll_/, '#').replace(/^pll_/, '');
}

export const PHASE_BAR_COLORS = Object.freeze({
  cross: 'bg-sky-600',
  f2l: 'bg-[#385a49]',
  oll: 'bg-amber-600',
  pll: 'bg-violet-600'
});

export const PHASE_BADGE_STYLES = Object.freeze({
  cross: 'border-[#41494c] bg-[#252b2e] text-sky-300',
  f2l: 'border-[#41494c] bg-[#252b2e] text-[#9eb5aa]',
  oll: 'border-[#41494c] bg-[#252b2e] text-amber-300',
  pll: 'border-[#41494c] bg-[#252b2e] text-violet-300'
});

export function formatSolveTime(ms, penalty = 'none') {
  if (penalty === 'dnf' || penalty === 'DNF') return 'DNF';
  if (typeof ms !== 'number' || Number.isNaN(ms) || ms < 0) return '--';
  return formatTimerValue(ms, penalty === '+2' ? '+2' : null);
}

export function formatSplitSeconds(ms) {
  if (typeof ms !== 'number' || Number.isNaN(ms) || ms < 0) return '--';
  return `${(ms / 1000).toFixed(2)}s`;
}

export function formatLiveTimer(ms) {
  if (typeof ms !== 'number' || Number.isNaN(ms) || ms <= 0) return '0.00';
  return formatTimerValue(ms, null);
}
