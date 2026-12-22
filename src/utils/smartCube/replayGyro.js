// src/utils/smartCube/replayGyro.js
// Stockage compact et interpolation 3D (gyroscope réel ou fallback rotations x/y/z) pour le Replay 3D.
import * as THREE from 'three';
import { mapGanToThreeQuaternion, safeNormalizeQuaternion } from './quaternionMath.js';

const MAX_GYRO_SAMPLES = 600;
const FALLBACK_ROTATION_TRANSITION_MS = 260;

const AXIS_VECTORS = Object.freeze({
  x: new THREE.Vector3(1, 0, 0),
  y: new THREE.Vector3(0, 1, 0),
  z: new THREE.Vector3(0, 0, 1)
});

function round3(n) {
  return Math.round(n * 1000) / 1000;
}

/**
 * Compacte les échantillons gyroscopiques en tuples `[relMs, qx, qy, qz, qw]` quantifiés à 3 décimales
 * afin de réduire l'empreinte IndexedDB (~3–6 Ko par solve).
 */
export function compactGyroSamples(raw) {
  if (!Array.isArray(raw) || raw.length === 0) return [];
  const parsed = [];

  for (const item of raw) {
    let relMs = NaN;
    let q = null;

    if (Array.isArray(item) && item.length >= 5) {
      relMs = Number(item[0]);
      q = [Number(item[1]), Number(item[2]), Number(item[3]), Number(item[4])];
    } else if (item && typeof item === 'object' && Array.isArray(item.q) && item.q.length >= 4) {
      relMs = Number(item.relMs);
      q = [Number(item.q[0]), Number(item.q[1]), Number(item.q[2]), Number(item.q[3])];
    }

    if (!Number.isFinite(relMs) || relMs < 0 || !q) continue;
    if (!q.every(v => Number.isFinite(v))) continue;
    const norm = safeNormalizeQuaternion(q);
    parsed.push([
      Math.round(relMs),
      round3(norm[0]),
      round3(norm[1]),
      round3(norm[2]),
      round3(norm[3])
    ]);
  }

  parsed.sort((a, b) => a[0] - b[0]);

  // Déduplique les timestamps identiques (garde le dernier) et borne à MAX_GYRO_SAMPLES
  const deduped = [];
  for (const tuple of parsed) {
    if (deduped.length > 0 && deduped[deduped.length - 1][0] === tuple[0]) {
      deduped[deduped.length - 1] = tuple;
    } else {
      deduped.push(tuple);
    }
    if (deduped.length >= MAX_GYRO_SAMPLES) break;
  }

  return deduped;
}

/**
 * Déplie des tuples compacts `[relMs, qx, qy, qz, qw]` ou objets `{ relMs, q }` en objets normalisés.
 */
export function expandGyroSamples(raw) {
  return compactGyroSamples(raw).map(([relMs, qx, qy, qz, qw]) => ({
    relMs,
    q: [qx, qy, qz, qw]
  }));
}

/**
 * Construit des keyframes cumulatives Three.js à partir de `solve.analysis.rotations.items`
 * (`[{ atMs, axis, angleDeg }]`) pour les solves sans trames gyroscopiques persistées.
 */
export function buildRotationFallbackKeyframes(rotationItems = []) {
  if (!Array.isArray(rotationItems) || rotationItems.length === 0) return [];

  const valid = rotationItems
    .filter(item => item && typeof item === 'object' && AXIS_VECTORS[item.axis])
    .map(item => ({
      atMs: Math.max(0, Math.round(Number(item.atMs) || 0)),
      axis: item.axis,
      angleDeg: Number.isFinite(Number(item.angleDeg)) ? Number(item.angleDeg) : 90
    }))
    .sort((a, b) => a.atMs - b.atMs);

  if (valid.length === 0) return [];

  const cumulative = new THREE.Quaternion();
  const step = new THREE.Quaternion();
  const keyframes = [{ relMs: 0, q: [0, 0, 0, 1] }];

  for (const rot of valid) {
    const rad = (rot.angleDeg * Math.PI) / 180;
    step.setFromAxisAngle(AXIS_VECTORS[rot.axis], rad);
    cumulative.premultiply(step).normalize();
    keyframes.push({
      relMs: rot.atMs,
      q: [cumulative.x, cumulative.y, cumulative.z, cumulative.w]
    });
  }

  return keyframes;
}

/**
 * Indique la source d'orientation disponible pour le replay (`'gyro' | 'rotations' | null`).
 */
export function hasReplayGyroData(solve) {
  if (!solve || typeof solve !== 'object') return null;
  if (Array.isArray(solve.gyroSamples) && solve.gyroSamples.length >= 2) {
    return 'gyro';
  }
  const rotItems = solve.analysis?.rotations?.items;
  if (Array.isArray(rotItems) && rotItems.length >= 1) {
    return 'rotations';
  }
  return null;
}

/**
 * Pré-compile une piste d'orientation Three.js réutilisable à 60 FPS sans allocation.
 * Pour le gyro réel, chaque quaternion conserve l'orientation exacte de la frame (frame 0 incluse),
 * calibrée sur `solve.gyroZeroQuaternion` si le cube a été recentré en live.
 */
export function createReplayGyroTrack(solve) {
  const source = hasReplayGyroData(solve);
  if (!source) {
    return { source: null, keyframes: [] };
  }

  if (source === 'gyro') {
    const expanded = expandGyroSamples(solve.gyroSamples);
    if (expanded.length < 2) {
      return { source: null, keyframes: [] };
    }

    let zeroInv = null;
    if (Array.isArray(solve.gyroZeroQuaternion) && solve.gyroZeroQuaternion.length >= 4) {
      const [z0, z1, z2, z3] = mapGanToThreeQuaternion(solve.gyroZeroQuaternion);
      zeroInv = new THREE.Quaternion(z0, z1, z2, z3).invert();
    }

    const cur = new THREE.Quaternion();
    const keyframes = expanded.map((sample) => {
      const [lx, ly, lz, lw] = mapGanToThreeQuaternion(sample.q);
      cur.set(lx, ly, lz, lw);
      const oriented = zeroInv ? zeroInv.clone().multiply(cur).normalize() : cur.clone().normalize();
      return {
        relMs: sample.relMs,
        q: [oriented.x, oriented.y, oriented.z, oriented.w]
      };
    });

    return { source: 'gyro', keyframes };
  }

  const keyframes = buildRotationFallbackKeyframes(solve.analysis?.rotations?.items);
  return keyframes.length >= 2
    ? { source: 'rotations', keyframes }
    : { source: null, keyframes: [] };
}

export function createReplayGyroScratch() {
  return {
    qA: new THREE.Quaternion(),
    qB: new THREE.Quaternion(),
    target: new THREE.Quaternion()
  };
}

/**
 * Échantillonne la piste d'orientation à `relMs` par recherche binaire + slerp dans `outQuat`.
 */
export function sampleReplayTrackAtMs(track, relMs, outQuat, scratch) {
  const keyframes = track?.keyframes;
  if (!keyframes || keyframes.length === 0) {
    outQuat.set(0, 0, 0, 1);
    return outQuat;
  }

  const tMs = Math.max(0, Number(relMs) || 0);
  const first = keyframes[0];
  const last = keyframes[keyframes.length - 1];

  if (tMs <= first.relMs) {
    outQuat.set(first.q[0], first.q[1], first.q[2], first.q[3]);
    return outQuat;
  }
  if (tMs >= last.relMs) {
    outQuat.set(last.q[0], last.q[1], last.q[2], last.q[3]);
    return outQuat;
  }

  // Recherche binaire du segment [lo, lo + 1] encadrant tMs
  let lo = 0;
  let hi = keyframes.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (keyframes[mid].relMs <= tMs) lo = mid;
    else hi = mid;
  }

  const kfA = keyframes[lo];
  const kfB = keyframes[lo + 1];

  if (track.source === 'rotations') {
    // En mode fallback rotations discrètes, transition fluide sur 260 ms avant atMs
    const transitionStart = Math.max(kfA.relMs, kfB.relMs - FALLBACK_ROTATION_TRANSITION_MS);
    if (tMs <= transitionStart) {
      outQuat.set(kfA.q[0], kfA.q[1], kfA.q[2], kfA.q[3]);
      return outQuat;
    }
    const span = Math.max(1, kfB.relMs - transitionStart);
    const alpha = Math.min(1, Math.max(0, (tMs - transitionStart) / span));
    scratch.qA.set(kfA.q[0], kfA.q[1], kfA.q[2], kfA.q[3]);
    scratch.qB.set(kfB.q[0], kfB.q[1], kfB.q[2], kfB.q[3]);
    outQuat.copy(scratch.qA).slerp(scratch.qB, alpha);
    return outQuat;
  }

  const span = Math.max(1, kfB.relMs - kfA.relMs);
  const alpha = Math.min(1, Math.max(0, (tMs - kfA.relMs) / span));
  scratch.qA.set(kfA.q[0], kfA.q[1], kfA.q[2], kfA.q[3]);
  scratch.qB.set(kfB.q[0], kfB.q[1], kfB.q[2], kfB.q[3]);
  outQuat.copy(scratch.qA).slerp(scratch.qB, alpha);
  return outQuat;
}
