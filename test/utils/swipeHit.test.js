import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { computeCubeBoxHit } from '../../src/utils/cubeMath.js';

describe('computeCubeBoxHit', () => {
  it('détecte la face avant (+Z) et la bonne tranche sur un 3x3', () => {
    const ray = new THREE.Ray(
      new THREE.Vector3(1.1, -0.9, 5),
      new THREE.Vector3(0, 0, -1)
    );
    const hit = computeCubeBoxHit(ray, 3);
    expect(hit).not.toBeNull();
    expect(hit.localNormal.toArray()).toEqual([0, 0, 1]);
    expect(hit.cubiePos).toEqual([1, -1, 1]);
  });

  it('calcule correctement les tranches demi-entières sur un 4x4', () => {
    const ray = new THREE.Ray(
      new THREE.Vector3(5, 0.3, -1.7),
      new THREE.Vector3(-1, 0, 0)
    );
    const hit = computeCubeBoxHit(ray, 4);
    expect(hit).not.toBeNull();
    expect(hit.localNormal.toArray()).toEqual([1, 0, 0]);
    expect(hit.cubiePos).toEqual([1.5, 0.5, -1.5]);
  });

  it('retourne null si le rayon rate la boîte du cube', () => {
    const ray = new THREE.Ray(
      new THREE.Vector3(4, 4, 5),
      new THREE.Vector3(0, 0, -1)
    );
    expect(computeCubeBoxHit(ray, 3)).toBeNull();
  });
});
