// src/components/MiniCube.jsx
import React, { useMemo } from 'react';
import { Canvas } from '@react-three/fiber';
import { generateInitialCubies } from '../utils/cubeMath';
import { useSettingsStore } from '../store/useSettingsStore';
import { Cubie } from './Cubie';
import { CubeLighting } from './CubeLighting';

export function MiniCube({ size }) {
  const cubies = useMemo(() => generateInitialCubies(size), [size]);
  const cubeScale = useSettingsStore(state => state.cubeScale);
  const camPos = size === 2 ? [3.5, 3.5, 3.5] : size === 4 ? [5.8, 5.8, 5.8] : size === 5 ? [7.2, 7.2, 7.2] : [4.5, 4.5, 4.5];
  return (
    <div className="mini-cube-container">
      <Canvas frameloop="demand" dpr={[1, 1.5]} camera={{ position: camPos, fov: 50 }}>
        <CubeLighting env={false} />
        <group scale={cubeScale}>
          {cubies.map(data => (
            <Cubie
              key={data.id}
              position={data.position}
              initialPosition={data.initialPosition}
              rotation={data.rotation}
            />
          ))}
        </group>
      </Canvas>
    </div>
  );
}
