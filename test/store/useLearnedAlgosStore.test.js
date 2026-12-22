import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useLearnedAlgosStore, LEARNED_STORAGE_KEY } from '../../src/store/useLearnedAlgosStore.js';

describe('useLearnedAlgosStore', () => {
  beforeEach(() => {
    const mem = {};
    vi.stubGlobal('localStorage', {
      getItem: vi.fn((k) => mem[k] ?? null),
      setItem: vi.fn((k, v) => { mem[k] = String(v); }),
      removeItem: vi.fn((k) => { delete mem[k]; })
    });
    useLearnedAlgosStore.setState({ learnedIds: [] });
  });

  it('bascule, définit et fusionne sans doublons', () => {
    const store = useLearnedAlgosStore.getState();
    store.toggleLearned('pll_t');
    expect(useLearnedAlgosStore.getState().learnedIds).toEqual(['pll_t']);
    expect(JSON.parse(localStorage.getItem(LEARNED_STORAGE_KEY))).toEqual(['pll_t']);

    store.setLearned('oll_21', true);
    store.setLearned('oll_21', true);
    expect(useLearnedAlgosStore.getState().learnedIds).toEqual(['pll_t', 'oll_21']);

    const added = store.mergeLearnedIds(['pll_t', 'pll_ua', 'pll_ub']);
    expect(added).toBe(2);
    expect(useLearnedAlgosStore.getState().learnedIds).toEqual(['pll_t', 'oll_21', 'pll_ua', 'pll_ub']);

    store.toggleLearned('pll_t');
    expect(useLearnedAlgosStore.getState().learnedIds).toEqual(['oll_21', 'pll_ua', 'pll_ub']);
  });
});
