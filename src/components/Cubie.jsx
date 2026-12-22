// src/components/Cubie.jsx
import React from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { useSettingsStore } from '../store/useSettingsStore';

const CORE_COLOR = '#1C1C1C';
const BODY_COLOR = '#111827';

function createRoundedSquareGeometry(size, radius) {
    const half = size / 2;
    const r = Math.min(radius, half);
    const shape = new THREE.Shape();
    shape.moveTo(-half + r, half);
    shape.lineTo(half - r, half);
    shape.quadraticCurveTo(half, half, half, half - r);
    shape.lineTo(half, -half + r);
    shape.quadraticCurveTo(half, -half, half - r, -half);
    shape.lineTo(-half + r, -half);
    shape.quadraticCurveTo(-half, -half, -half, -half + r);
    shape.lineTo(-half, half - r);
    shape.quadraticCurveTo(-half, half, -half + r, half);
    return new THREE.ShapeGeometry(shape, 8);
}

// Géométries partagées au niveau module (1 seule allocation GPU pour 2x2..5x5)
const STICKERLESS_GEO = new RoundedBoxGeometry(0.97, 0.97, 0.97, 1, 0.08);
const STICKERED_BODY_GEO = new RoundedBoxGeometry(0.95, 0.95, 0.95, 1, 0.08);
const STICKER_GEO = new RoundedBoxGeometry(0.81, 0.81, 0.04, 1, 0.04);
const HOLLOW_HITBOX_GEO = new THREE.BoxGeometry(0.96, 0.96, 0.96);
const HOLLOW_FACE_GEO = createRoundedSquareGeometry(0.82, 0.11);

// Cache de matériaux partagés (7 instances max au lieu de 162..588)
const materialCache = new Map();

function getCachedMaterial(key, factory) {
    let mat = materialCache.get(key);
    if (!mat) {
        mat = factory();
        materialCache.set(key, mat);
    }
    return mat;
}

const STICKERED_BODY_MAT = new THREE.MeshStandardMaterial({
    color: BODY_COLOR,
    roughness: 0.32,
    metalness: 0.1
});

const HOLLOW_HITBOX_MAT = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false
});

function getStickerlessMaterial(color) {
    const isInternal = color === CORE_COLOR;
    return getCachedMaterial(`sl:${color}`, () =>
        new THREE.MeshStandardMaterial({
            color,
            roughness: isInternal ? 0.55 : 0.18,
            metalness: isInternal ? 0.05 : 0.04
        })
    );
}

function getStickerMaterial(color) {
    return getCachedMaterial(`st:${color}`, () =>
        new THREE.MeshStandardMaterial({
            color,
            roughness: 0.18,
            metalness: 0.04
        })
    );
}

function getHollowMaterial(color) {
    return getCachedMaterial(`hl:${color}`, () =>
        new THREE.MeshStandardMaterial({
            color,
            side: THREE.DoubleSide,
            roughness: 0.22,
            metalness: 0.04
        })
    );
}

const FACE_DIRS = [
    { axis: [1, 0, 0], rot: [0, Math.PI / 2, 0] },   // 0: right (+X)
    { axis: [-1, 0, 0], rot: [0, -Math.PI / 2, 0] }, // 1: left (-X)
    { axis: [0, 1, 0], rot: [-Math.PI / 2, 0, 0] },  // 2: up (+Y)
    { axis: [0, -1, 0], rot: [Math.PI / 2, 0, 0] },  // 3: down (-Y)
    { axis: [0, 0, 1], rot: [0, 0, 0] },             // 4: front (+Z)
    { axis: [0, 0, -1], rot: [0, Math.PI, 0] }       // 5: back (-Z)
];

const getFaceTransform = (index, offset) => {
    const dir = FACE_DIRS[index];
    return {
        pos: [dir.axis[0] * offset, dir.axis[1] * offset, dir.axis[2] * offset],
        rot: dir.rot
    };
};

function shallowArrEqual(a, b) {
    if (a === b) return true;
    if (!a || !b || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
        if (a[i] !== b[i]) return false;
    }
    return true;
}

function CubieInner({ position, initialPosition, rotation, faceColors, forceHollow }) {
    const customColors = useSettingsStore(state => state.colors);
    const storeStyle = useSettingsStore(state => state.cubeStyle);
    const style = forceHollow !== undefined ? (forceHollow ? 'hollow' : 'stickerless') : storeStyle;

    const [ix, iy, iz] = initialPosition;
    const outer = Math.max(Math.abs(ix), Math.abs(iy), Math.abs(iz), 0.5);
    const threshold = outer - 0.1;

    const colors = (faceColors && faceColors.length === 6)
        ? faceColors
        : [
            ix > threshold ? customColors.right : CORE_COLOR,
            ix < -threshold ? customColors.left : CORE_COLOR,
            iy > threshold ? customColors.up : CORE_COLOR,
            iy < -threshold ? customColors.down : CORE_COLOR,
            iz > threshold ? customColors.front : CORE_COLOR,
            iz < -threshold ? customColors.back : CORE_COLOR
        ];

    if (style === 'hollow') {
        return (
            <group position={position} rotation={rotation}>
                {/* Hitbox invisible pour que le raycast tactile détecte toujours la pièce */}
                <mesh geometry={HOLLOW_HITBOX_GEO} material={HOLLOW_HITBOX_MAT} userData={{ cubiePosition: position }} />
                {colors.map((color, index) => {
                    if (color === CORE_COLOR) return null;
                    const tf = getFaceTransform(index, 0.475);
                    return (
                        <mesh
                            key={index}
                            geometry={HOLLOW_FACE_GEO}
                            material={getHollowMaterial(color)}
                            position={tf.pos}
                            rotation={tf.rot}
                            userData={{ cubiePosition: position }}
                        />
                    );
                })}
            </group>
        );
    }

    if (style === 'stickered') {
        return (
            <group position={position} rotation={rotation}>
                <mesh
                    geometry={STICKERED_BODY_GEO}
                    material={STICKERED_BODY_MAT}
                    userData={{ cubiePosition: position }}
                />
                {colors.map((color, index) => {
                    if (color === CORE_COLOR) return null;
                    const tf = getFaceTransform(index, 0.468);
                    return (
                        <mesh
                            key={index}
                            geometry={STICKER_GEO}
                            material={getStickerMaterial(color)}
                            position={tf.pos}
                            rotation={tf.rot}
                            userData={{ cubiePosition: position }}
                        />
                    );
                })}
            </group>
        );
    }

    // Défaut : Stickerless moderne (pièces pleines arrondies, finition UV-coated)
    const stickerlessMaterials = colors.map(getStickerlessMaterial);

    return (
        <mesh
            geometry={STICKERLESS_GEO}
            material={stickerlessMaterials}
            position={position}
            rotation={rotation}
            userData={{ cubiePosition: position }}
        />
    );
}

export const Cubie = React.memo(CubieInner, (prev, next) => (
    prev.forceHollow === next.forceHollow &&
    shallowArrEqual(prev.position, next.position) &&
    shallowArrEqual(prev.initialPosition, next.initialPosition) &&
    shallowArrEqual(prev.rotation, next.rotation) &&
    shallowArrEqual(prev.faceColors, next.faceColors)
));
