import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useSettingsStore } from '../../src/store/useSettingsStore.js';
import {
  playCubeTurnSound,
  playTimerBeep,
  playSolveVictorySound,
} from '../../src/utils/audioSystem.js';

function createMockAudioContext() {
  const osc = {
    type: 'sine',
    frequency: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
    connect: vi.fn(),
    start: vi.fn(),
    stop: vi.fn(),
  };
  const gain = {
    gain: {
      setValueAtTime: vi.fn(),
      linearRampToValueAtTime: vi.fn(),
      exponentialRampToValueAtTime: vi.fn(),
    },
    connect: vi.fn(),
  };
  const ctx = {
    currentTime: 10,
    sampleRate: 44100,
    state: 'running',
    destination: {},
    resume: vi.fn(() => Promise.resolve()),
    createOscillator: vi.fn(() => osc),
    createGain: vi.fn(() => gain),
    createBuffer: vi.fn((_, len) => ({ getChannelData: () => new Float32Array(len) })),
    createBufferSource: vi.fn(() => ({ buffer: null, connect: vi.fn(), start: vi.fn(), stop: vi.fn() })),
    createBiquadFilter: vi.fn(() => ({ type: 'bandpass', frequency: { setValueAtTime: vi.fn() }, Q: { setValueAtTime: vi.fn() }, connect: vi.fn() })),
  };
  return { ctx, osc };
}

const mockSetup = createMockAudioContext();

describe('audioSystem', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('window', { AudioContext: vi.fn(function () { return mockSetup.ctx; }) });
    useSettingsStore.setState({ soundEnabled: true, soundVolume: 0.8 });
  });

  it('ne joue aucun son si soundEnabled est false ou volume <= 0', () => {
    useSettingsStore.setState({ soundEnabled: false });
    playCubeTurnSound();
    playTimerBeep('start');
    playSolveVictorySound();
    expect(mockSetup.ctx.createOscillator).not.toHaveBeenCalled();

    useSettingsStore.setState({ soundEnabled: true, soundVolume: 0 });
    playTimerBeep('stop');
    expect(mockSetup.ctx.createOscillator).not.toHaveBeenCalled();
  });

  it('joue le son de rotation, les bips du timer et le carillon de victoire', () => {
    playCubeTurnSound();
    expect(mockSetup.ctx.createOscillator).toHaveBeenCalledTimes(1);
    expect(mockSetup.ctx.createBufferSource).toHaveBeenCalledTimes(1);

    playTimerBeep('start', 0.05);
    expect(mockSetup.osc.frequency.setValueAtTime).toHaveBeenLastCalledWith(980, 10);

    playTimerBeep('stop', 0.05);
    expect(mockSetup.osc.frequency.setValueAtTime).toHaveBeenLastCalledWith(660, 10);

    playSolveVictorySound();
    expect(mockSetup.ctx.createOscillator).toHaveBeenCalledTimes(7);
  });
});
