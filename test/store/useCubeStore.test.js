import { describe, it, expect, beforeEach } from 'vitest';
import {
  useCubeStore,
  generateInitialCubies,
} from '../../src/store/useCubeStore.js';

describe('useCubeStore', () => {
  beforeEach(() => {
    useCubeStore.getState().initCube(3);
  });

  it('initialise le cube à la taille demandée et remet la file à zéro', () => {
    useCubeStore.getState().initCube(2);
    const state = useCubeStore.getState();
    expect(state.size).toBe(2);
    expect(state.cubies).toHaveLength(8);
    expect(state.isSolved).toBe(true);
    expect(state.activeRotation).toBeNull();
    expect(state.rotationFile).toEqual([]);
    expect(state.cameraMapping.Right.value).toBe(0.5);
  });

  it('enfile les rotations avec startRotation puis les valide via commitRotation et snapQueue', () => {
    useCubeStore.getState().startRotation('x', 1, 1);
    expect(useCubeStore.getState().isSolved).toBe(false);
    expect(useCubeStore.getState().activeRotation).not.toBeNull();

    useCubeStore.getState().startRotation('y', 1, 1);
    expect(useCubeStore.getState().rotationFile).toHaveLength(1);

    useCubeStore.getState().commitRotation('x', [1], 1);
    expect(useCubeStore.getState().rotationFile).toHaveLength(0);
    expect(useCubeStore.getState().activeRotation?.axis).toBe('y');

    useCubeStore.getState().snapQueue(0);
    expect(useCubeStore.getState().activeRotation).toBeNull();
  });

  it('charge des cubies personnalisés avec setCustomCubies', () => {
    const custom = generateInitialCubies(2);
    useCubeStore.getState().setCustomCubies(2, custom);
    expect(useCubeStore.getState().size).toBe(2);
    expect(useCubeStore.getState().isSolved).toBe(false);
  });
});
