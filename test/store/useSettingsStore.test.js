import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  COLOR_PRESETS,
  DEFAULT_SETTINGS,
  useSettingsStore,
} from '../../src/store/useSettingsStore.js';

describe('useSettingsStore', () => {
  beforeEach(() => {
    const store = {};
    vi.stubGlobal('localStorage', {
      getItem: vi.fn((k) => store[k] ?? null),
      setItem: vi.fn((k, v) => { store[k] = String(v); }),
      removeItem: vi.fn((k) => { delete store[k]; }),
    });
    useSettingsStore.getState().resetSettings();
  });

  it('contient les réglages par défaut et les presets de couleurs', () => {
    expect(DEFAULT_SETTINGS.cubeStyle).toBe('stickerless');
    expect(DEFAULT_SETTINGS.colors).toEqual(COLOR_PRESETS.wca);
    expect(useSettingsStore.getState().cubeStyle).toBe('stickerless');
    expect(useSettingsStore.getState().turnSpeed).toBe(5.5);
    expect(useSettingsStore.getState().soundEnabled).toBe(true);
  });

  it('gère le sélecteur cubeStyle (stickerless / stickered / hollow) et la compatibilité hollowCube', () => {
    const { setCubeStyle, setHollowCube } = useSettingsStore.getState();

    setCubeStyle('stickered');
    expect(useSettingsStore.getState().cubeStyle).toBe('stickered');
    expect(useSettingsStore.getState().hollowCube).toBe(false);

    setCubeStyle('hollow');
    expect(useSettingsStore.getState().cubeStyle).toBe('hollow');
    expect(useSettingsStore.getState().hollowCube).toBe(true);

    setHollowCube(false);
    expect(useSettingsStore.getState().cubeStyle).toBe('stickerless');
    expect(useSettingsStore.getState().hollowCube).toBe(false);

    setCubeStyle('invalid-style');
    expect(useSettingsStore.getState().cubeStyle).toBe('stickerless');
  });

  it('met à jour les réglages et persiste dans localStorage', () => {
    const { setHollowCube, setFaceColor, applyColorPreset, setCubeScale, setSoundEnabled, setSoundVolume } =
      useSettingsStore.getState();

    setHollowCube(true);
    setFaceColor('up', '#123456');
    setCubeScale(1.2);
    setSoundEnabled(false);
    setSoundVolume(0.3);

    let state = useSettingsStore.getState();
    expect(state.hollowCube).toBe(true);
    expect(state.colors.up).toBe('#123456');
    expect(state.cubeScale).toBe(1.2);
    expect(state.soundEnabled).toBe(false);
    expect(state.soundVolume).toBe(0.3);
    expect(localStorage.setItem).toHaveBeenCalled();

    applyColorPreset('neon');
    state = useSettingsStore.getState();
    expect(state.colors).toEqual(COLOR_PRESETS.neon);

    state.resetSettings();
    expect(useSettingsStore.getState().hollowCube).toBe(false);
    expect(useSettingsStore.getState().colors).toEqual(COLOR_PRESETS.wca);
  });
});
