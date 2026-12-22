// src/components/Solver/SolverCube3D.jsx
// Cube 3D interactif (2x2 à 5x5) avec raycasting pour peindre les stickers au clic/tap
// tout en laissant TrackballControls tourner librement la caméra.
import React, { useMemo, useRef, useEffect } from 'react';
import * as THREE from 'three';
import { Canvas, useThree } from '@react-three/fiber';
import { TrackballControls } from '@react-three/drei';
import { Cubie } from '../Cubie';
import { CubeLighting } from '../CubeLighting';
import { useSettingsStore } from '../../store/useSettingsStore';
import { computeCubeBoxHit } from '../../utils/cubeMath';
import {
  stickersToCubies,
  cubieNormalToStickerIndex,
  isFixedCenterIndex
} from '../../utils/solver/cubeStateNxN';

const CLICK_DRAG_THRESHOLD_PX = 8;

function getCameraDistanceForSize(size) {
  if (size === 2) return [3.2, 2.8, 3.5];
  if (size === 4) return [5.2, 4.6, 5.6];
  if (size === 5) return [6.3, 5.6, 6.8];
  return [4.1, 3.7, 4.5];
}

function PaintableCubeScene({ size, stickers, onPaintSticker, controlsRef }) {
  const customColors = useSettingsStore(state => state.colors);
  const cubeScale = useSettingsStore(state => state.cubeScale);
  const cameraSpeed = useSettingsStore(state => state.cameraSpeed);
  const { camera, gl } = useThree();

  const groupRef = useRef(null);
  const pointerDownRef = useRef(null);
  const onPaintRef = useRef(onPaintSticker);

  useEffect(() => {
    onPaintRef.current = onPaintSticker;
  }, [onPaintSticker]);

  const cubies = useMemo(
    () => stickersToCubies(size, stickers, customColors),
    [size, stickers, customColors]
  );

  useEffect(() => {
    const dom = gl.domElement;
    const raycaster = new THREE.Raycaster();

    const getNdc = (clientX, clientY) => {
      const rect = dom.getBoundingClientRect();
      return new THREE.Vector2(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1
      );
    };

    const handlePointerDown = (e) => {
      if (!e.isPrimary) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      pointerDownRef.current = {
        pointerId: e.pointerId,
        x: e.clientX,
        y: e.clientY
      };
    };

    const handlePointerUp = (e) => {
      const down = pointerDownRef.current;
      if (!down || down.pointerId !== e.pointerId) return;
      pointerDownRef.current = null;

      const dist = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      if (dist > CLICK_DRAG_THRESHOLD_PX || !groupRef.current) return;

      const ndc = getNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(ndc, camera);
      groupRef.current.updateMatrixWorld(true);
      const invMatrix = groupRef.current.matrixWorld.clone().invert();
      const localRay = raycaster.ray.clone().applyMatrix4(invMatrix);
      const hit = computeCubeBoxHit(localRay, size);
      if (!hit) return;

      const idx = cubieNormalToStickerIndex(
        size,
        hit.cubiePos,
        [hit.localNormal.x, hit.localNormal.y, hit.localNormal.z]
      );
      if (isFixedCenterIndex(size, idx)) return;
      onPaintRef.current?.(idx);
    };

    const handlePointerCancel = () => {
      pointerDownRef.current = null;
    };

    dom.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerCancel);

    return () => {
      dom.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerCancel);
    };
  }, [camera, gl, size]);

  useEffect(() => {
    const pos = getCameraDistanceForSize(size);
    camera.position.set(pos[0], pos[1], pos[2]);
    camera.lookAt(0, 0, 0);
    if (controlsRef?.current) {
      controlsRef.current.target.set(0, 0, 0);
      controlsRef.current.update();
    }
  }, [camera, controlsRef, size]);

  const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;

  return (
    <>
      <CubeLighting />
      <group ref={groupRef} scale={cubeScale}>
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
      <TrackballControls
        ref={controlsRef}
        noPan
        noZoom
        rotateSpeed={(isMobile ? 2.5 : 6) * cameraSpeed}
      />
    </>
  );
}

export function SolverCube3D({ size, stickers, onPaintSticker }) {
  const controlsRef = useRef(null);
  const camPos = getCameraDistanceForSize(size);

  return (
    <div
      className="relative w-full h-[300px] sm:h-[380px] lg:h-[440px] rounded-xl bg-[#161a1d] border border-[#394144] overflow-hidden touch-none"
      role="region"
      aria-label={`${size}×${size}`}
    >
      <Canvas camera={{ position: camPos, fov: 46 }}>
        <PaintableCubeScene
          size={size}
          stickers={stickers}
          onPaintSticker={onPaintSticker}
          controlsRef={controlsRef}
        />
      </Canvas>
    </div>
  );
}

export default SolverCube3D;
