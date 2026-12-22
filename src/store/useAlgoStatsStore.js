// src/store/useAlgoStatsStore.js
// Store Zustand pour l'historique des performances OLL/PLL (3x3 CFOP uniquement).
import { create } from 'zustand';
import {
  loadAlgoStatsAsync,
  saveAlgoStatsAsync,
  normalizeAlgoAttempt,
  mergeAlgoStats
} from '../utils/storage/algoStatsStorage.js';

let inFlightAlgoStatsHydrate = null;

export const useAlgoStatsStore = create((set, get) => ({
  statsByCase: {},
  isHydrated: typeof indexedDB === 'undefined',

  hydrate: async (customStore = null) => {
    if (!customStore && inFlightAlgoStatsHydrate) {
      return inFlightAlgoStatsHydrate;
    }
    const run = async () => {
      const loaded = await loadAlgoStatsAsync(customStore);
      const localStats = get().statsByCase;
      const { statsByCase } = mergeAlgoStats(loaded, localStats);
      if (Object.keys(localStats).length > 0) {
        await saveAlgoStatsAsync(statsByCase, customStore);
      }
      set({ statsByCase, isHydrated: true });
      return statsByCase;
    };
    const promise = run();
    if (!customStore) {
      inFlightAlgoStatsHydrate = promise.finally(() => {
        inFlightAlgoStatsHydrate = null;
      });
      return inFlightAlgoStatsHydrate;
    }
    return promise;
  },

  recordAttempt: (rawAttempt, customStore = null) => {
    const normalized = normalizeAlgoAttempt(rawAttempt);
    if (!normalized) return null;

    const shouldDeferPersist = !get().isHydrated && !customStore && typeof indexedDB !== 'undefined';

    set((state) => {
      const current = state.statsByCase[normalized.caseId] || [];
      const nextMap = {
        ...state.statsByCase,
        [normalized.caseId]: [...current, normalized].sort((a, b) => a.timestamp - b.timestamp)
      };
      if (!shouldDeferPersist) {
        void saveAlgoStatsAsync(nextMap, customStore);
      }
      return { statsByCase: nextMap };
    });

    if (shouldDeferPersist) {
      void get().hydrate();
    }

    return normalized;
  },

  mergeImported: async (incomingMap, customStore = null) => {
    const { statsByCase, addedCount } = mergeAlgoStats(get().statsByCase, incomingMap);
    await saveAlgoStatsAsync(statsByCase, customStore);
    set({ statsByCase, isHydrated: true });
    return addedCount;
  }
}));

if (typeof indexedDB !== 'undefined') {
  void useAlgoStatsStore.getState().hydrate();
}
