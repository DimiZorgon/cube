import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SOLVED_FACELETS } from '../../src/utils/cubeMath.js';
import useSmartCubeStore, {
  CFOP_PHASE_ORDER,
  CFOP_PHASE_NAMES,
  PAUSE_THRESHOLD_MS,
  parseScramble,
  buildScrambleTracking,
  inverseMove,
  processScrambleTurn,
  advanceSolvePhases,
  analyzeSolvePauses,
  FIXED_SMART_CUBE_MAPPING,
  SESSIONS_STORAGE_KEY,
  POST_CONNECT_GAP_MS,
  loadSessionSolves,
  saveSessionSolves,
  generateRandomScramble,
  applyMoveTo3D,
  SmartCubeStore,
} from '../../src/store/useSmartCubeStore.js';

describe('useSmartCubeStore', () => {
  beforeEach(() => {
    const store = {};
    vi.stubGlobal('localStorage', {
      getItem: vi.fn((k) => store[k] ?? null),
      setItem: vi.fn((k, v) => { store[k] = String(v); }),
      removeItem: vi.fn((k) => { delete store[k]; }),
    });
  });

  it('expose les constantes CFOP et les helpers de scramble', () => {
    expect(CFOP_PHASE_ORDER).toEqual(['cross', 'f2l', 'oll', 'pll']);
    expect(CFOP_PHASE_NAMES.cross).toBe('Cross');
    expect(PAUSE_THRESHOLD_MS).toBe(450);
    expect(FIXED_SMART_CUBE_MAPPING.U).toBeDefined();
    expect(POST_CONNECT_GAP_MS).toBe(120);

    expect(parseScramble("R  U2\nF'")).toEqual(['R', 'U2', "F'"]);
    expect(parseScramble('')).toEqual([]);
    expect(inverseMove('R')).toBe("R'");
    expect(inverseMove("U'")).toBe('U');
    expect(inverseMove('F2')).toBe('F2');

    const tracking = buildScrambleTracking(['R', 'U'], 2);
    expect(tracking.isComplete).toBe(true);

    const rnd = generateRandomScramble();
    expect(rnd.split(' ')).toHaveLength(20);
  });

  it('suit l avancement et les erreurs du scramble via processScrambleTurn', () => {
    const step1 = processScrambleTurn({
      scrambleMoves: ['R', 'U2'],
      scrambleIndex: 0,
      scrambleSubStep: 0,
      subStepDir: null,
      moveNotation: 'R',
    });
    expect(step1.scrambleIndex).toBe(1);
    expect(step1.scrambleError).toBeNull();
    expect(step1.isCompleted).toBe(false);

    // Mouvement double en 2 quarts de tour (U puis U)
    const half = processScrambleTurn({
      scrambleMoves: ['R', 'U2'],
      scrambleIndex: 1,
      scrambleSubStep: 0,
      subStepDir: null,
      moveNotation: 'U',
    });
    expect(half.scrambleSubStep).toBe(1);

    const done = processScrambleTurn({
      scrambleMoves: half.scrambleMoves,
      scrambleIndex: half.scrambleIndex,
      scrambleSubStep: half.scrambleSubStep,
      subStepDir: half.subStepDir,
      moveNotation: 'U',
    });
    expect(done.isCompleted).toBe(true);

    // Erreur de mouvement : préfixe par l'inverse pour corriger
    const err = processScrambleTurn({
      scrambleMoves: ['R', 'U'],
      scrambleIndex: 0,
      scrambleSubStep: 0,
      subStepDir: null,
      moveNotation: 'F',
    });
    expect(err.scrambleError).toBe("F'");
    expect(err.scrambleMoves[0]).toBe("F'");
  });

  it('analyse les pauses et fait avancer les phases CFOP', () => {
    const pauses = analyzeSolvePauses(
      [
        { move: 'R', relMs: 100, stepTime: 100 },
        { move: 'U', relMs: 700, stepTime: 600 },
      ],
      { cross: { splitMs: 100 }, f2l: { splitMs: 700 } },
      450
    );
    expect(pauses.count).toBe(1);
    expect(pauses.totalPauseMs).toBe(600);

    const advanced = advanceSolvePhases({
      currentPhase: 'cross',
      facelets: SOLVED_FACELETS,
      elapsedMs: 1500,
      moveCount: 10,
      forceComplete: true,
    });
    expect(advanced.currentPhase).toBe('complete');
    expect(advanced.phaseSplits.cross).toBeDefined();
    expect(advanced.phaseSplits.pll).toBeDefined();
  });

  it('persiste les solves en localStorage et instancie SmartCubeStore', () => {
    saveSessionSolves([{ id: 's1', elapsedMs: 5000, timestamp: 1700000000000 }]);
    expect(localStorage.setItem).toHaveBeenCalledWith(SESSIONS_STORAGE_KEY, expect.any(String));
    expect(loadSessionSolves()).toHaveLength(1);

    const store = new SmartCubeStore();
    expect(store).toBeInstanceOf(SmartCubeStore);
    expect(useSmartCubeStore).toBeTypeOf('function');
    expect(applyMoveTo3D('invalid_move')).toBeUndefined();
  });
});
