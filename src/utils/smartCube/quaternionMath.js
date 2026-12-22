// src/utils/smartCube/quaternionMath.js
// Conversion et normalisation des quaternions gyroscopiques GAN vers Three.js sans allocation par frame.
import * as THREE from 'three';

export function safeNormalizeQuaternion(raw) {
  if (!Array.isArray(raw) || raw.length < 4) return [0, 0, 0, 1];
  const [x, y, z, w] = raw;
  if (![x, y, z, w].every(v => typeof v === 'number' && !Number.isNaN(v))) {
    return [0, 0, 0, 1];
  }
  const lenSq = x * x + y * y + z * z + w * w;
  if (lenSq < 1e-6) return [0, 0, 0, 1];
  const inv = 1 / Math.sqrt(lenSq);
  return [x * inv, y * inv, z * inv, w * inv];
}

export function mapGanToThreeQuaternion(raw) {
  if (!Array.isArray(raw) || raw.length < 4) return [0, 0, 0, 1];
  return safeNormalizeQuaternion([raw[0], raw[2], -raw[1], raw[3]]);
}

/**
 * Crée un jeu de quaternions Three.js réutilisables (zéro allocation dans useFrame).
 */
export function createGyroScratchQuaternions() {
  return {
    live: new THREE.Quaternion(),
    zero: new THREE.Quaternion(),
    target: new THREE.Quaternion()
  };
}

/**
 * Met à jour `group.quaternion` par slerp vers la pose gyro relative à `gyroZeroQuaternion`.
 */
export function applyGanGyroToGroup(group, gyroQuaternion, gyroZeroQuaternion, scratch, slerpFactor = 0.3) {
  if (!group || !gyroQuaternion) return;

  const isResetIdentity =
    Array.isArray(gyroQuaternion) &&
    gyroQuaternion[0] === 0 &&
    gyroQuaternion[1] === 0 &&
    gyroQuaternion[2] === 0 &&
    gyroQuaternion[3] === 1;

  if (isResetIdentity && gyroZeroQuaternion) {
    scratch.target.set(0, 0, 0, 1);
  } else {
    const [lx, ly, lz, lw] = mapGanToThreeQuaternion(gyroQuaternion);
    scratch.live.set(lx, ly, lz, lw);
    if (gyroZeroQuaternion) {
      const [zx, zy, zz, zw] = mapGanToThreeQuaternion(gyroZeroQuaternion);
      scratch.zero.set(zx, zy, zz, zw).invert();
      scratch.target.copy(scratch.zero).multiply(scratch.live);
    } else {
      scratch.target.copy(scratch.live);
    }
  }

  group.quaternion.slerp(scratch.target, slerpFactor);
}
