// src/workers/dailyChallengeWorker.js
// Web Worker dédié à la génération déterministe des défis Daily hors du thread UI.

import {
  generateDailyChallenges,
  generateDailyScramble,
  generateDailyCross,
  generateDailyFewest
} from '../utils/daily/dailyGenerator.js';

self.onmessage = (event) => {
  const { id, type, dateKey, mode } = event.data || {};
  try {
    let result;
    if (type === 'generateAll') {
      result = generateDailyChallenges(dateKey);
    } else if (type === 'generateMode') {
      if (mode === 'scramble') {
        result = generateDailyScramble(dateKey);
      } else if (mode === 'cross') {
        result = generateDailyCross(dateKey);
      } else if (mode === 'fewest') {
        result = generateDailyFewest(dateKey);
      } else {
        throw new Error(`Mode Daily inconnu : ${String(mode)}`);
      }
    } else {
      throw new Error(`Type de message Worker inconnu : ${String(type)}`);
    }
    self.postMessage({ id, result });
  } catch (err) {
    self.postMessage({
      id,
      error: err?.message || 'Erreur lors de la génération des défis Daily.'
    });
  }
};
