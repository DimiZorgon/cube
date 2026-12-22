// src/components/Daily/DailySmartCubeScene.jsx
// Scène 3D Smart-Cube mutualisée pour Daily Scramble et Daily Cross (zéro allocation par frame).
import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { RubiksCube } from '../RubiksCube';
import { useSmartCubeStore } from '../../store/useSmartCubeStore';
import {
  createGyroScratchQuaternions,
  applyGanGyroToGroup
} from '../../utils/smartCube/quaternionMath';

export function DailySmartCubeScene({ controlsRef }) {
  const gyroGroupRef = useRef(null);
  const gyroScratchRef = useRef(null);
  const isGyroActive = useSmartCubeStore(state => state.isGyroActive);
  const gyroQuaternion = useSmartCubeStore(state => state.gyroQuaternion);
  const gyroZeroQuaternion = useSmartCubeStore(state => state.gyroZeroQuaternion);

  useFrame(() => {
    if (!gyroGroupRef.current) return;
    if (isGyroActive && gyroQuaternion) {
      if (controlsRef?.current) controlsRef.current.enabled = false;
      if (!gyroScratchRef.current) {
        gyroScratchRef.current = createGyroScratchQuaternions();
      }
      applyGanGyroToGroup(
        gyroGroupRef.current,
        gyroQuaternion,
        gyroZeroQuaternion,
        gyroScratchRef.current,
        0.3
      );
    } else if (controlsRef?.current) {
      controlsRef.current.enabled = true;
    }
  });

  return (
    <group ref={gyroGroupRef}>
      <RubiksCube enableSwipe={false} controlsRef={controlsRef} adaptiveSpeed={true} />
    </group>
  );
}
