import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import {
  compactGyroSamples,
  expandGyroSamples,
  buildRotationFallbackKeyframes,
  hasReplayGyroData,
  createReplayGyroTrack,
  createReplayGyroScratch,
  sampleReplayTrackAtMs
} from '../../../src/utils/smartCube/replayGyro.js';
import { normalizeSolveToV3 } from '../../../src/utils/smartCube/sessionStorage.js';

describe('replayGyro', () => {
  it('compacte, trie, déduplique et déplie les trames gyroscopiques', () => {
    const compacted = compactGyroSamples([
      { relMs: 250.4, q: [0, 0, Math.SQRT1_2, Math.SQRT1_2] },
      { relMs: 0, q: [0, 0, 0, 1] },
      { relMs: 250.2, q: [0, 0, 1, 0] }, // même ms arrondi (250) -> remplace le précédent
      { relMs: -5, q: [0, 0, 0, 1] } // ignoré
    ]);

    expect(compacted).toHaveLength(2);
    expect(compacted[0]).toEqual([0, 0, 0, 0, 1]);
    expect(compacted[1]).toEqual([250, 0, 0, 1, 0]);

    const expanded = expandGyroSamples(compacted);
    expect(expanded[1]).toEqual({ relMs: 250, q: [0, 0, 1, 0] });
  });

  it('conserve exactement l orientation initiale de la premiere frame du gyro et interpole par slerp', () => {
    const s = Math.SQRT1_2;
    const solve = {
      gyroSamples: [
        // Frame 0 démarre déjà orientée à 90° autour de Z dans GAN (= +90° Y dans Three.js)
        [0, 0, 0, s, s],
        // Frame 1 à 180° autour de Z dans GAN (= +180° Y dans Three.js)
        [1000, 0, 0, 1, 0]
      ]
    };

    expect(hasReplayGyroData(solve)).toBe('gyro');
    const track = createReplayGyroTrack(solve);
    const scratch = createReplayGyroScratch();
    const out = new THREE.Quaternion();

    // À t=0 -> conserve l'orientation de la 1re frame (+90° autour de Y), PAS identité
    sampleReplayTrackAtMs(track, 0, out, scratch);
    const expectedStart = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
    expect(out.angleTo(expectedStart)).toBeLessThan(0.02);

    // À t=500 -> mi-chemin (~135° autour de Y)
    sampleReplayTrackAtMs(track, 500, out, scratch);
    const expectedMid = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (3 * Math.PI) / 4);
    expect(out.angleTo(expectedMid)).toBeLessThan(0.02);

    // À t=1500 (au-delà de la fin) -> +180° autour de Y
    sampleReplayTrackAtMs(track, 1500, out, scratch);
    const expectedEnd = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
    expect(out.angleTo(expectedEnd)).toBeLessThan(0.02);

    // Si gyroZeroQuaternion est fourni (recentrage live), applique qZero^-1 * qLive
    const calibratedTrack = createReplayGyroTrack({
      ...solve,
      gyroZeroQuaternion: [0, 0, s, s]
    });
    sampleReplayTrackAtMs(calibratedTrack, 0, out, scratch);
    expect(out.angleTo(new THREE.Quaternion())).toBeLessThan(0.02);
  });

  it('bascule en fallback fluide sur analysis.rotations.items (x/y/z) si gyroSamples est absent', () => {
    const solve = {
      analysis: {
        rotations: {
          count: 2,
          f2lCount: 1,
          items: [
            { atMs: 1000, axis: 'y', angleDeg: 90, phase: 'f2l', source: 'heuristic' },
            { atMs: 2000, axis: 'x', angleDeg: 90, phase: 'oll', source: 'heuristic' }
          ]
        }
      }
    };

    expect(hasReplayGyroData(solve)).toBe('rotations');
    const keyframes = buildRotationFallbackKeyframes(solve.analysis.rotations.items);
    expect(keyframes).toHaveLength(3);

    const track = createReplayGyroTrack(solve);
    const scratch = createReplayGyroScratch();
    const out = new THREE.Quaternion();

    // Avant la fenêtre de transition (t=500) -> identité
    sampleReplayTrackAtMs(track, 500, out, scratch);
    expect(out.angleTo(new THREE.Quaternion())).toBeLessThan(1e-3);

    // À t=1000 -> 90° autour de Y
    sampleReplayTrackAtMs(track, 1000, out, scratch);
    const expectedY = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
    expect(out.angleTo(expectedY)).toBeLessThan(0.01);

    // À t=2500 -> Y(90°) puis X(90°)
    sampleReplayTrackAtMs(track, 2500, out, scratch);
    const expectedYX = new THREE.Quaternion()
      .setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2)
      .multiply(expectedY);
    expect(out.angleTo(expectedYX)).toBeLessThan(0.01);
  });

  it('préserve gyroSamples dans normalizeSolveToV3 sans polluer les solves sans gyro', () => {
    const withoutGyro = normalizeSolveToV3({
      id: 's1',
      timestamp: 1710000000000,
      elapsedMs: 10000,
      scramble: 'R U'
    });
    expect(withoutGyro).not.toHaveProperty('gyroSamples');

    const withGyro = normalizeSolveToV3({
      id: 's2',
      timestamp: 1710000000000,
      elapsedMs: 10000,
      scramble: 'R U',
      gyroSamples: [
        { relMs: 0, q: [0, 0, 0, 1] },
        { relMs: 500, q: [0, 0, Math.SQRT1_2, Math.SQRT1_2] }
      ]
    });
    expect(withGyro.gyroSamples).toHaveLength(2);
    expect(withGyro.gyroSamples[0]).toEqual([0, 0, 0, 0, 1]);
  });
});
