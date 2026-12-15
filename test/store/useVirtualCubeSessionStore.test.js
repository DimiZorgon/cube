import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  VIRTUAL_SESSIONS_STORAGE_KEY,
  buildVirtualJsonExport,
  buildVirtualCsvExport,
  useVirtualCubeSessionStore,
} from '../../src/store/useVirtualCubeSessionStore.js';

describe('useVirtualCubeSessionStore', () => {
  beforeEach(() => {
    const store = {};
    vi.stubGlobal('localStorage', {
      getItem: vi.fn((k) => store[k] ?? null),
      setItem: vi.fn((k, v) => { store[k] = String(v); }),
      removeItem: vi.fn((k) => { delete store[k]; }),
    });
    useVirtualCubeSessionStore.setState({
      sessions: { '2x2': [], '3x3': [], '4x4': [], '5x5': [] },
    });
  });

  it('enregistre, met à jour les pénalités, supprime et vide les sessions', () => {
    const store = useVirtualCubeSessionStore.getState();
    const entry = store.recordSolve(3, {
      id: 'v1',
      timeMs: 10000,
      scramble: 'R U',
      moves: "U' R'",
      htm: 2,
      stm: 2,
    });

    expect(entry.puzzleKey).toBe('3x3');
    expect(entry.tpsHtm).toBe(0.2);
    expect(useVirtualCubeSessionStore.getState().sessions['3x3']).toHaveLength(1);
    expect(localStorage.setItem).toHaveBeenCalledWith(
      VIRTUAL_SESSIONS_STORAGE_KEY,
      expect.any(String)
    );

    store.updatePenalty(3, 'v1', '+2');
    expect(useVirtualCubeSessionStore.getState().sessions['3x3'][0].penalty).toBe('+2');

    store.updatePenalty(3, 'v1', 'dnf');
    expect(useVirtualCubeSessionStore.getState().sessions['3x3'][0].isDnf).toBe(true);

    store.deleteSolve(3, 'v1');
    expect(useVirtualCubeSessionStore.getState().sessions['3x3']).toHaveLength(0);

    store.recordSolve(2, { id: 'v2', timeMs: 3000 });
    store.clearSession(2);
    expect(useVirtualCubeSessionStore.getState().sessions['2x2']).toHaveLength(0);
  });

  it('exporte les résolutions en JSON et CSV', () => {
    const solves = [
      {
        puzzleKey: '3x3',
        timestamp: 1700000000000,
        timeMs: 10000,
        penalty: '+2',
        htm: 20,
        stm: 18,
        scramble: 'R U',
        moves: "U' R'",
      },
    ];

    const json = JSON.parse(buildVirtualJsonExport(solves, '3x3'));
    expect(json.puzzle).toBe('3x3');
    expect(json.count).toBe(1);

    const csv = buildVirtualCsvExport(solves, '3x3');
    expect(csv).toContain('index,puzzle,timestamp,timeMs,effectiveTimeMs');
    expect(csv).toContain('1,3x3,');
    expect(csv).toContain(',10000,12000,+2,');
  });
});
