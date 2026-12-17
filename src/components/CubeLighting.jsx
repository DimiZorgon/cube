// src/components/CubeLighting.jsx
import React, { useEffect } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

function setSceneEnvironment(targetScene, texture, intensity) {
  targetScene.environment = texture;
  targetScene.environmentIntensity = intensity;
}

export function CubeLighting({ env = true }) {
  const { gl, scene } = useThree();

  useEffect(() => {
    if (!env) return;

    const pmrem = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const envRT = pmrem.fromScene(room, 0, 0.1, 100, { size: 64 });
    const prevEnv = scene.environment;
    const prevIntensity = scene.environmentIntensity;

    setSceneEnvironment(scene, envRT.texture, 0.30);

    return () => {
      setSceneEnvironment(scene, prevEnv, prevIntensity);
      envRT.dispose();
      room.dispose();
      pmrem.dispose();
    };
  }, [env, gl, scene]);

  return (
    <>
      <hemisphereLight args={['#f8fafc', '#1e293b', env ? 0.55 : 0.95]} position={[0, 12, 0]} />
      <directionalLight position={[8, 14, 10]} intensity={env ? 0.95 : 1.1} />
      <directionalLight position={[-9, -6, -8]} intensity={env ? 0.35 : 0.45} color="#93c5fd" />
    </>
  );
}
