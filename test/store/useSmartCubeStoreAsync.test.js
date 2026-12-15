import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockGenerateRandomStateScramble = vi.fn();
const mockSaveSmartCubeSolvesAsync = vi.fn();
const mockLoadSmartCubeSolvesAsync = vi.fn();

vi.mock('../../src/utils/scrambleGenerator.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    generateRandomStateScramble: (...args) => mockGenerateRandomStateScramble(...args),
  };
});

vi.mock('../../src/utils/smartCube/sessionStorage.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    saveSmartCubeSolvesAsync: (...args) => mockSaveSmartCubeSolvesAsync(...args),
    loadSmartCubeSolvesAsync: (...args) => mockLoadSmartCubeSolvesAsync(...args),
  };
});

import useSmartCubeStore, { SmartCubeStore } from '../../src/store/useSmartCubeStore.js';

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('useSmartCubeStore — persistance & courses async', () => {
  beforeEach(() => {
    const store = {};
    vi.stubGlobal('localStorage', {
      getItem: vi.fn((k) => store[k] ?? null),
      setItem: vi.fn((k, v) => {
        store[k] = String(v);
      }),
      removeItem: vi.fn((k) => {
        delete store[k];
      }),
    });

    mockGenerateRandomStateScramble.mockReset();
    mockSaveSmartCubeSolvesAsync.mockReset().mockResolvedValue({ ok: true, compacted: false });
    mockLoadSmartCubeSolvesAsync.mockReset().mockResolvedValue({
      solves: [],
      nextSolveNumber: 1,
      storageError: false,
    });

    useSmartCubeStore.setState({
      sessionSolves: [],
      nextSolveNumber: 1,
      persistenceError: false,
      scramble: '',
      scrambleMoves: [],
      scrambleIndex: 0,
      scrambleSubStep: 0,
      scrambleError: null,
      scrambleGenerationStatus: 'idle',
      scrambleGenerationError: false,
      timerStatus: 'idle',
      moveHistory: [],
      moveCount: 0,
    });
  });

  it('signale persistenceError lorsque la sauvegarde échoue dans handleIncomingMove (résolution complète)', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    mockSaveSmartCubeSolvesAsync.mockResolvedValueOnce({
      ok: false,
      compacted: false,
      error: new Error('IDB write failed'),
    });

    useSmartCubeStore.getState().newScramble('R', { autoInspect: false });
    expect(useSmartCubeStore.getState().timerStatus).toBe('scrambled');

    // Mouvement inverse résout le cube immédiatement
    useSmartCubeStore.getState().handleIncomingMove("R'", 1000);
    expect(useSmartCubeStore.getState().timerStatus).toBe('solved');

    await vi.waitFor(() => {
      expect(mockSaveSmartCubeSolvesAsync).toHaveBeenCalledTimes(1);
      expect(useSmartCubeStore.getState().persistenceError).toBe(true);
    });

    errSpy.mockRestore();
  });

  it('signale persistenceError lorsque la sauvegarde échoue dans _stopTimer', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    mockSaveSmartCubeSolvesAsync.mockRejectedValueOnce(new Error('QuotaExceededError'));

    useSmartCubeStore.getState().newScramble('R U', { autoInspect: false });
    useSmartCubeStore.getState().handleIncomingMove('F', 1000);
    expect(useSmartCubeStore.getState().timerStatus).toBe('solving');

    useSmartCubeStore.getState()._stopTimer(2500);
    expect(useSmartCubeStore.getState().timerStatus).toBe('solved');

    await vi.waitFor(() => {
      expect(mockSaveSmartCubeSolvesAsync).toHaveBeenCalledTimes(1);
      expect(useSmartCubeStore.getState().persistenceError).toBe(true);
    });

    errSpy.mockRestore();
  });

  it('ignore une résolution asynchrone obsolète de startScrambleTracking ou newScramble', async () => {
    const staleReq = deferred();
    mockGenerateRandomStateScramble.mockReturnValueOnce(staleReq.promise);

    // 1) startScrambleTracking async remplacé par un appel synchrone explicite
    const pendingPromise = useSmartCubeStore.getState().startScrambleTracking();
    expect(useSmartCubeStore.getState().scrambleGenerationStatus).toBe('loading');

    useSmartCubeStore.getState().newScramble("F R U R' U' F'", { autoInspect: false });
    expect(useSmartCubeStore.getState().scramble).toBe("F R U R' U' F'");
    expect(useSmartCubeStore.getState().timerStatus).toBe('scrambled');

    staleReq.resolve("R U R' U'");
    await pendingPromise;

    // Le mélange explicite plus récent ne doit pas être écrasé
    expect(useSmartCubeStore.getState().scramble).toBe("F R U R' U' F'");
    expect(useSmartCubeStore.getState().timerStatus).toBe('scrambled');
    expect(useSmartCubeStore.getState().scrambleGenerationStatus).toBe('idle');

    // 2) newScramble async annulé par disconnect()
    const staleNewReq = deferred();
    mockGenerateRandomStateScramble.mockReturnValueOnce(staleNewReq.promise);
    const pendingNew = useSmartCubeStore.getState().newScramble();
    useSmartCubeStore.getState().disconnect();
    staleNewReq.resolve('L D R2');
    await pendingNew;
    expect(useSmartCubeStore.getState().scramble).toBe("F R U R' U' F'");

    // 3) Même garde sur la classe SmartCubeStore autonome
    const clsStore = new SmartCubeStore();
    const staleClsReq = deferred();
    mockGenerateRandomStateScramble.mockReturnValueOnce(staleClsReq.promise);
    const clsPromise = clsStore.startScrambleTracking();
    clsStore.newScramble('U2 D2');
    staleClsReq.resolve("R' F' U");
    await clsPromise;
    expect(clsStore.state.scramble).toBe('U2 D2');
    expect(clsStore.state.timerStatus).toBe('scrambled');
  });

  it('déclenche la génération d un mélange dans resetSolve quand scramble est vide', async () => {
    const nextScramble = deferred();
    mockGenerateRandomStateScramble.mockReturnValueOnce(nextScramble.promise);

    useSmartCubeStore.setState({ scramble: '', timerStatus: 'idle' });
    useSmartCubeStore.getState().resetSolve();

    expect(mockGenerateRandomStateScramble).toHaveBeenCalledWith('3x3x3');
    expect(useSmartCubeStore.getState().scrambleGenerationStatus).toBe('loading');

    nextScramble.resolve("R U R' U'");
    await vi.waitFor(() => {
      expect(useSmartCubeStore.getState().scramble).toBe("R U R' U'");
      expect(useSmartCubeStore.getState().scrambleGenerationStatus).toBe('idle');
      expect(useSmartCubeStore.getState().timerStatus).toBe('scrambling');
    });

    // Même comportement sur la classe SmartCubeStore autonome
    const clsNext = deferred();
    mockGenerateRandomStateScramble.mockReturnValueOnce(clsNext.promise);
    const clsStore = new SmartCubeStore();
    clsStore.state.scramble = '';
    clsStore.state.timerStatus = 'idle';
    clsStore.resetSolve();

    expect(clsStore.state.scrambleGenerationStatus).toBe('loading');
    clsNext.resolve('F R U');
    await vi.waitFor(() => {
      expect(clsStore.state.scramble).toBe('F R U');
      expect(clsStore.state.scrambleGenerationStatus).toBe('idle');
      expect(clsStore.state.timerStatus).toBe('scrambling');
    });
  });

  it('ne laisse pas scrambleGenerationStatus bloqué sur loading si startScrambleTracking ou newScramble est ignoré en solving/inspecting', async () => {
    const req1 = deferred();
    const req2 = deferred();
    mockGenerateRandomStateScramble
      .mockReturnValueOnce(req1.promise)
      .mockReturnValueOnce(req2.promise);

    // Zustand store en cours de résolution ('solving')
    useSmartCubeStore.setState({ timerStatus: 'solving', scramble: 'R U' });
    const p1 = useSmartCubeStore.getState().startScrambleTracking();
    expect(useSmartCubeStore.getState().scrambleGenerationStatus).toBe('loading');

    req1.resolve("F U R");
    await p1;
    expect(useSmartCubeStore.getState().scrambleGenerationStatus).toBe('idle');
    expect(useSmartCubeStore.getState().timerStatus).toBe('solving');

    // Zustand store en inspection ('inspecting')
    useSmartCubeStore.setState({ timerStatus: 'inspecting', scramble: 'R U' });
    const p2 = useSmartCubeStore.getState().newScramble();
    req2.resolve("L D B");
    await p2;
    expect(useSmartCubeStore.getState().scrambleGenerationStatus).toBe('idle');
    expect(useSmartCubeStore.getState().timerStatus).toBe('inspecting');

    // SmartCubeStore class en 'solving' et 'inspecting'
    const clsReq1 = deferred();
    const clsReq2 = deferred();
    mockGenerateRandomStateScramble
      .mockReturnValueOnce(clsReq1.promise)
      .mockReturnValueOnce(clsReq2.promise);

    const clsStore = new SmartCubeStore();
    clsStore.state.timerStatus = 'solving';
    clsStore.state.scramble = 'R U';
    const cp1 = clsStore.startScrambleTracking();
    clsReq1.resolve('U2 R2');
    await cp1;
    expect(clsStore.state.scrambleGenerationStatus).toBe('idle');
    expect(clsStore.state.timerStatus).toBe('solving');

    clsStore.state.timerStatus = 'inspecting';
    const cp2 = clsStore.newScramble();
    clsReq2.resolve('D2 L2');
    await cp2;
    expect(clsStore.state.scrambleGenerationStatus).toBe('idle');
    expect(clsStore.state.timerStatus).toBe('inspecting');
  });
});
