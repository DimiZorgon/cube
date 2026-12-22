// src/utils/smartCube/formatters.js
// Formatage canonique des temps Smart-Cube et styles de phases CFOP (source unique).
import { formatTimerValue } from '../timerUtils.js';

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
