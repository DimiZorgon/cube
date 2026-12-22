// src/components/SmartCube/AnimatedCube3D.jsx
// Composant 3D mutualisé d'animation de tranches (partagé entre SolveReplayPlayer et OptimalCrossPlayer).
import React, { useRef, useLayoutEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import { Cubie } from '../Cubie';

const AXIS_INDEX = { x: 0, y: 1, z: 2 };

export function AnimatedCube3D({ cubies, activeAnim, onFinishAnim }) {
  const pivotRefs = useRef({});
  const currentAngle = useRef(0);
  const finishedRef = useRef(false);

  // Réinitialise l'angle et les rotations des pivots à chaque nouveau cubie/mouvement
  useLayoutEffect(() => {
    currentAngle.current = 0;
    finishedRef.current = false;
    Object.values(pivotRefs.current).forEach((grp) => {
      if (grp) grp.rotation.set(0, 0, 0);
    });
  }, [cubies, activeAnim]);

  useFrame((_, delta) => {
    if (!activeAnim || finishedRef.current) return;

    const targetAngle = (Math.PI / 2) * activeAnim.quarterTurns;
    const durationSec = Math.max(0.04, (activeAnim.durationMs || 180) / 1000);
    const angularSpeed = targetAngle / durationSec;

    currentAngle.current += angularSpeed * Math.min(delta, 0.1);
    const clampedAngle = Math.min(currentAngle.current, targetAngle);
    const rotValue = clampedAngle * -activeAnim.direction;

    const axisIdx = AXIS_INDEX[activeAnim.axis];
    for (const c of cubies) {
      const grp = pivotRefs.current[c.id];
      if (!grp) continue;
      const isMoving = activeAnim.value.some(
        (v) => Math.abs(c.position[axisIdx] - v) < 0.1
      );
      if (isMoving) {
        grp.rotation[activeAnim.axis] = rotValue;
      } else {
        grp.rotation.set(0, 0, 0);
      }
    }

    if (currentAngle.current >= targetAngle) {
      finishedRef.current = true;
      onFinishAnim();
    }
  });

  return (
    <group>
      {cubies.map((data) => (
        <group
          key={data.id}
          ref={(el) => {
            pivotRefs.current[data.id] = el;
          }}
        >
          <Cubie
            position={data.position}
            initialPosition={data.initialPosition}
            rotation={data.rotation}
            faceColors={data.faceColors}
          />
        </group>
      ))}
    </group>
  );
}
