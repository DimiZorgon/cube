// src/store/useLearnedAlgosStore.js
// Store centralisé pour le statut « maîtrisé » des algorithmes (localStorage + IndexedDB).
import { create } from 'zustand';
import { get as idbGet, set as idbSet } from 'idb-keyval';
import { getDefaultIdbStore, IDB_LEARNED_ALGOS_KEY } from '../utils/smartCube/sessionStorage.js';

export const LEARNED_STORAGE_KEY = 'rubiks_learned_algos';

function normalizeIds(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const out = [];
  for (const id of raw) {
    if (typeof id !== 'string') continue;
    const clean = id.trim();
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
  }
  return out;
}

function readLocalLearnedIds() {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(LEARNED_STORAGE_KEY);
    if (!raw) return [];
    return normalizeIds(JSON.parse(raw));
  } catch {
    return [];
  }
}

function writeLocalLearnedIds(ids) {
  if (typeof localStorage === 'undefined') return { ok: true };
  try {
    localStorage.setItem(LEARNED_STORAGE_KEY, JSON.stringify(ids));
    return { ok: true };
  } catch (error) {
    return { ok: false, error };
  }
}

async function writeIdbLearnedIds(ids, customStore = null) {
  const store = customStore || getDefaultIdbStore();
  if (!store) return;
  try {
    await idbSet(IDB_LEARNED_ALGOS_KEY, ids, store);
  } catch {
    // Ignore IDB errors
  }
}

let inFlightLearnedHydrate = null;
const removedBeforeHydrate = new Set();

export const useLearnedAlgosStore = create((set, get) => ({
  learnedIds: readLocalLearnedIds(),
  isHydrated: typeof indexedDB === 'undefined',

  toggleLearned: (id) => {
    if (typeof id !== 'string' || !id.trim()) return;
    const clean = id.trim();
    set((state) => {
      const exists = state.learnedIds.includes(clean);
      if (exists) removedBeforeHydrate.add(clean);
      else removedBeforeHydrate.delete(clean);
      const next = exists
        ? state.learnedIds.filter(x => x !== clean)
        : [...state.learnedIds, clean];
      writeLocalLearnedIds(next);
      void writeIdbLearnedIds(next);
      return { learnedIds: next };
    });
  },

  setLearned: (id, learned) => {
    if (typeof id !== 'string' || !id.trim()) return;
    const clean = id.trim();
    set((state) => {
      const exists = state.learnedIds.includes(clean);
      let next = state.learnedIds;
      if (learned && !exists) {
        removedBeforeHydrate.delete(clean);
        next = [...state.learnedIds, clean];
      } else if (!learned && exists) {
        removedBeforeHydrate.add(clean);
        next = state.learnedIds.filter(x => x !== clean);
      } else {
        return state;
      }
      writeLocalLearnedIds(next);
      void writeIdbLearnedIds(next);
      return { learnedIds: next };
    });
  },

  mergeLearnedIds: (incomingIds, customStore = null) => {
    const incoming = normalizeIds(incomingIds);
    const current = get().learnedIds;
    const existingSet = new Set(current);
    const added = [];
    for (const id of incoming) {
      if (!existingSet.has(id)) {
        existingSet.add(id);
        added.push(id);
      }
    }
    if (added.length > 0) {
      const next = [...current, ...added];
      writeLocalLearnedIds(next);
      void writeIdbLearnedIds(next, customStore);
      set({ learnedIds: next });
    }
    return added.length;
  },

  mergeLearnedIdsAsync: async (incomingIds, customStore = null) => {
    await get().hydrate(customStore);
    const incoming = normalizeIds(incomingIds);
    const current = get().learnedIds;
    const existingSet = new Set(current);
    const added = [];
    for (const id of incoming) {
      if (!existingSet.has(id)) {
        existingSet.add(id);
        added.push(id);
      }
    }
    const next = added.length > 0 ? [...current, ...added] : current;
    writeLocalLearnedIds(next);
    await writeIdbLearnedIds(next, customStore);
    set({ learnedIds: next, isHydrated: true });
    return added.length;
  },

  hydrate: async (customStore = null) => {
    if (!customStore && inFlightLearnedHydrate) {
      return inFlightLearnedHydrate;
    }
    const run = async () => {
      const store = customStore || getDefaultIdbStore();
      if (!store) {
        set({ isHydrated: true });
        return get().learnedIds;
      }
      try {
        const idbRaw = await idbGet(IDB_LEARNED_ALGOS_KEY, store);
        const idbIds = normalizeIds(idbRaw);
        const localIds = readLocalLearnedIds();
        const merged = normalizeIds([...get().learnedIds, ...localIds, ...idbIds])
          .filter(id => !removedBeforeHydrate.has(id));
        removedBeforeHydrate.clear();
        writeLocalLearnedIds(merged);
        await writeIdbLearnedIds(merged, store);
        set({ learnedIds: merged, isHydrated: true });
        return merged;
      } catch {
        set({ isHydrated: true });
        return get().learnedIds;
      }
    };
    const promise = run();
    if (!customStore) {
      inFlightLearnedHydrate = promise.finally(() => {
        inFlightLearnedHydrate = null;
      });
      return inFlightLearnedHydrate;
    }
    return promise;
  }
}));

if (typeof indexedDB !== 'undefined') {
  void useLearnedAlgosStore.getState().hydrate();
}
