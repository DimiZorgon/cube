// src/components/algos/TwoSidedPllCube3D.jsx
// Vue 3D caméra verrouillée montrant UNIQUEMENT deux faces latérales adjacentes (F + R) + la face U.
// Aucun OrbitControls / TrackballControls : impossible de tourner le cube pour voir l'arrière.
import React, { useEffect, useMemo } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { Cubie } from '../Cubie';
import { CubeLighting } from '../CubeLighting';
import { createCaseCubies, invertAlgo } from '../../utils/algoParser';
import { expandAlgoToOuterMoves } from '../../utils/cubeMath';

function LockedCameraLookAt({ renderKey }) {
  const { camera, invalidate } = useThree();
  useEffect(() => {
    camera.position.set(3.85, 3.65, 3.85);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    invalidate();
  }, [camera, invalidate, renderKey]);
  return null;
}

export function TwoSidedPllCube3D({ pllCase, preAuf = '', postAuf = '', yRot = '' }) {
  const cubies = useMemo(() => {
    if (!pllCase?.alg) return [];
    const outerAlg = expandAlgoToOuterMoves(pllCase.alg, true);
    const invAlg = invertAlgo(outerAlg.join(' '), true);
    const setupParts = [preAuf, invAlg, postAuf, yRot].filter(Boolean);
    return createCaseCubies({
      size: 3,
      alg: pllCase.alg,
      setup: setupParts.join(' '),
      yellowTop: true,
      maskMode: 'full',
      applySetup: true
    });
  }, [pllCase, preAuf, postAuf, yRot]);

  const renderKey = `${pllCase?.id || ''}|${preAuf}|${postAuf}|${yRot}`;

  return (
    <div
      className="w-full h-64 sm:h-72 rounded-xl bg-[#1b2023] border border-[#394144] overflow-hidden select-none pointer-events-none"
      aria-label={pllCase ? '2-Sided PLL 3D view' : '3D view'}
    >
      <Canvas frameloop="demand" dpr={[1, 2]} camera={{ position: [3.85, 3.65, 3.85], fov: 38 }}>
        <LockedCameraLookAt renderKey={renderKey} />
        <CubeLighting />
        <group>
          {cubies.map(data => (
            <Cubie
              key={data.id}
              position={data.position}
              initialPosition={data.initialPosition}
              rotation={data.rotation}
              faceColors={data.faceColors}
            />
          ))}
        </group>
      </Canvas>
    </div>
  );
}

export default TwoSidedPllCube3D;
