// src/utils/solver/cubeStateNxN.js
// Socle mathématique pur JS pour cubes NxN (2x2 à 5x5), utilisable en Web Worker et Node/Vitest.

import { generateInitialCubies } from '../cubeMath.js';
import { getMoveParams, STANDARD_COLORS } from '../algoParser.js';

export const FACES = Object.freeze(['U', 'R', 'F', 'D', 'L', 'B']);
export const FACE_TO_INDEX = Object.freeze({ U: 0, R: 1, F: 2, D: 3, L: 4, B: 5 });
export const OPPOSITE_FACE = Object.freeze({ U: 'D', D: 'U', R: 'L', L: 'R', F: 'B', B: 'F' });

// NE JAMAIS utiliser '#1C1C1C' car Cubie.jsx masque CORE_COLOR en modes stickered/hollow.
export const UNPAINTED_COLOR = '#181c20';

const AXIS_INDEX = Object.freeze({ x: 0, y: 1, z: 2 });

// Ordre faceColors de Cubie.jsx : [+X, -X, +Y, -Y, +Z, -Z]
const NORMAL_TO_CUBIE_FACE_INDEX = (nx, ny, nz) => {
  if (nx > 0.5) return 0;
  if (nx < -0.5) return 1;
  if (ny > 0.5) return 2;
  if (ny < -0.5) return 3;
  if (nz > 0.5) return 4;
  return 5;
};

export function stickerIndex(size, faceIdx, row, col) {
  return faceIdx * size * size + row * size + col;
}

export function stickerIndexToCubieNormal(size, index) {
  const n2 = size * size;
  const faceIdx = Math.floor(index / n2);
  const rem = index - faceIdx * n2;
  const row = Math.floor(rem / size);
  const col = rem - row * size;
  const outer = (size - 1) / 2;

  switch (faceIdx) {
    case 0: // U (+Y)
      return { cubiePos: [col - outer, outer, row - outer], normal: [0, 1, 0], face: 'U', row, col };
    case 1: // R (+X)
      return { cubiePos: [outer, outer - row, outer - col], normal: [1, 0, 0], face: 'R', row, col };
    case 2: // F (+Z)
      return { cubiePos: [col - outer, outer - row, outer], normal: [0, 0, 1], face: 'F', row, col };
    case 3: // D (-Y)
      return { cubiePos: [col - outer, -outer, outer - row], normal: [0, -1, 0], face: 'D', row, col };
    case 4: // L (-X)
      return { cubiePos: [-outer, outer - row, col - outer], normal: [-1, 0, 0], face: 'L', row, col };
    case 5: // B (-Z)
      return { cubiePos: [outer - col, outer - row, -outer], normal: [0, 0, -1], face: 'B', row, col };
    default:
      return null;
  }
}

export function cubieNormalToStickerIndex(size, cubiePos, normal) {
  const [x, y, z] = cubiePos;
  const [nx, ny, nz] = normal;
  const outer = (size - 1) / 2;
  const roundIdx = (v) => Math.max(0, Math.min(size - 1, Math.round(v)));

  let faceIdx = 0;
  let row = 0;
  let col = 0;

  if (Math.abs(ny) >= Math.abs(nx) && Math.abs(ny) >= Math.abs(nz)) {
    if (ny > 0) {
      faceIdx = 0; // U
      col = roundIdx(x + outer);
      row = roundIdx(z + outer);
    } else {
      faceIdx = 3; // D
      col = roundIdx(x + outer);
      row = roundIdx(outer - z);
    }
  } else if (Math.abs(nx) >= Math.abs(nz)) {
    if (nx > 0) {
      faceIdx = 1; // R
      row = roundIdx(outer - y);
      col = roundIdx(outer - z);
    } else {
      faceIdx = 4; // L
      row = roundIdx(outer - y);
      col = roundIdx(z + outer);
    }
  } else if (nz > 0) {
    faceIdx = 2; // F
    row = roundIdx(outer - y);
    col = roundIdx(x + outer);
  } else {
    faceIdx = 5; // B
    row = roundIdx(outer - y);
    col = roundIdx(outer - x);
  }

  return stickerIndex(size, faceIdx, row, col);
}

export function isFixedCenterIndex(size, index) {
  if (size !== 3 && size !== 5) return false;
  const n2 = size * size;
  const rem = index % n2;
  const row = Math.floor(rem / size);
  const col = rem - row * size;
  const mid = (size - 1) / 2;
  return row === mid && col === mid;
}

export function createSolvedStickers(size) {
  const n2 = size * size;
  const out = new Array(6 * n2);
  for (let f = 0; f < 6; f++) {
    const faceChar = FACES[f];
    const start = f * n2;
    for (let i = 0; i < n2; i++) {
      out[start + i] = faceChar;
    }
  }
  return out;
}

export function createBlankStickers(size) {
  const n2 = size * size;
  const out = new Array(6 * n2).fill(null);
  if (size === 3 || size === 5) {
    const mid = (size - 1) / 2;
    for (let f = 0; f < 6; f++) {
      out[stickerIndex(size, f, mid, mid)] = FACES[f];
    }
  }
  return out;
}

export function isNxNSolved(stickers, size) {
  if (!Array.isArray(stickers) || stickers.length !== 6 * size * size) return false;
  const n2 = size * size;
  const seen = new Set();
  for (let f = 0; f < 6; f++) {
    const start = f * n2;
    const ref = stickers[start];
    if (!ref || seen.has(ref)) return false;
    seen.add(ref);
    for (let i = 1; i < n2; i++) {
      if (stickers[start + i] !== ref) return false;
    }
  }
  return seen.size === 6;
}

export function faceCodeToHex(code, palette = null) {
  if (!code) return UNPAINTED_COLOR;
  const colors = palette || {};
  switch (code) {
    case 'U': return colors.up || STANDARD_COLORS.up;
    case 'R': return colors.right || STANDARD_COLORS.right;
    case 'F': return colors.front || STANDARD_COLORS.front;
    case 'D': return colors.down || STANDARD_COLORS.down;
    case 'L': return colors.left || STANDARD_COLORS.left;
    case 'B': return colors.back || STANDARD_COLORS.back;
    default: return UNPAINTED_COLOR;
  }
}

export function stickersToCubies(size, stickers, palette = null) {
  const baseCubies = generateInitialCubies(size);
  const outer = (size - 1) / 2;
  const threshold = outer - 0.1;

  return baseCubies.map((c) => {
    const [ix, iy, iz] = c.initialPosition;
    const faceColors = [
      STANDARD_COLORS.core,
      STANDARD_COLORS.core,
      STANDARD_COLORS.core,
      STANDARD_COLORS.core,
      STANDARD_COLORS.core,
      STANDARD_COLORS.core
    ];

    const checks = [
      [ix > threshold, [1, 0, 0]],
      [ix < -threshold, [-1, 0, 0]],
      [iy > threshold, [0, 1, 0]],
      [iy < -threshold, [0, -1, 0]],
      [iz > threshold, [0, 0, 1]],
      [iz < -threshold, [0, 0, -1]]
    ];

    for (const [isOuter, normal] of checks) {
      if (!isOuter) continue;
      const idx = cubieNormalToStickerIndex(size, c.initialPosition, normal);
      const cfIdx = NORMAL_TO_CUBIE_FACE_INDEX(normal[0], normal[1], normal[2]);
      faceColors[cfIdx] = faceCodeToHex(stickers[idx], palette);
    }

    return {
      ...c,
      faceColors
    };
  });
}

function rotateVecQuarterTurn(vec, axis, direction) {
  const [x, y, z] = vec;
  // angle = -direction * PI/2 (aligné sur algoParser.js applyQuarterTurn)
  if (axis === 'x') {
    return direction === 1 ? [x, z, -y] : [x, -z, y];
  }
  if (axis === 'y') {
    return direction === 1 ? [-z, y, x] : [z, y, -x];
  }
  // axis === 'z'
  return direction === 1 ? [y, -x, z] : [-y, x, z];
}

const permCache = new Map();

/**
 * Table de permutation dstIdx <- srcIdx (arr[i] = srcIndex dont la couleur va en i).
 */
export function getMovePermutation(size, move) {
  const key = `${size}:${move}`;
  const cached = permCache.get(key);
  if (cached) return cached;

  const params = getMoveParams(move, size);
  const total = 6 * size * size;
  if (!params) {
    const identity = new Int16Array(total);
    for (let i = 0; i < total; i++) identity[i] = i;
    return identity;
  }

  const perm = new Int16Array(total);
  const axisIdx = AXIS_INDEX[params.axis];

  for (let srcIdx = 0; srcIdx < total; srcIdx++) {
    const info = stickerIndexToCubieNormal(size, srcIdx);
    let pos = info.cubiePos;
    let normal = info.normal;
    const isMoving = params.value.some((v) => Math.abs(pos[axisIdx] - v) < 0.1);
    if (isMoving) {
      for (let t = 0; t < params.quarterTurns; t++) {
        pos = rotateVecQuarterTurn(pos, params.axis, params.direction);
        normal = rotateVecQuarterTurn(normal, params.axis, params.direction);
      }
      pos = pos.map((v) => Math.round(v * 2) / 2);
      normal = normal.map((v) => Math.round(v));
    }
    const dstIdx = cubieNormalToStickerIndex(size, pos, normal);
    perm[dstIdx] = srcIdx;
  }

  permCache.set(key, perm);
  return perm;
}

export function applyMoveToStickers(stickers, size, move) {
  const clean = typeof move === 'string' ? move.trim() : '';
  if (!clean) return stickers.slice();
  const perm = getMovePermutation(size, clean);
  const total = perm.length;
  const next = new Array(total);
  for (let i = 0; i < total; i++) {
    next[i] = stickers[perm[i]];
  }
  return next;
}

export function parseMoveList(input) {
  if (!input) return [];
  if (Array.isArray(input)) {
    return input.map((m) => String(m || '').replace(/[’‘`]/g, "'").trim()).filter(Boolean);
  }
  return String(input)
    .replace(/[’‘`]/g, "'")
    .replace(/[()[\]]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

export function applyMovesToStickers(stickers, size, movesInput) {
  const moves = parseMoveList(movesInput);
  let state = stickers.slice();
  for (const mv of moves) {
    state = applyMoveToStickers(state, size, mv);
  }
  return state;
}

function parseTokenBaseAndTurns(move) {
  const clean = String(move || '').trim().replace(/2'/g, '2');
  if (!clean) return null;
  const isDouble = clean.endsWith('2');
  const isPrime = clean.endsWith("'");
  const base = clean.replace(/[2']$/, '');
  const turns = isDouble ? 2 : isPrime ? 3 : 1;
  return { base, turns };
}

function formatBaseAndTurns(base, turns) {
  const t = ((turns % 4) + 4) % 4;
  if (t === 0) return null;
  if (t === 1) return base;
  if (t === 2) return `${base}2`;
  return `${base}'`;
}

export function simplifyMoves(movesInput) {
  const moves = parseMoveList(movesInput);
  const stack = [];
  for (const mv of moves) {
    const parsed = parseTokenBaseAndTurns(mv);
    if (!parsed) continue;
    const last = stack[stack.length - 1];
    if (last && last.base === parsed.base) {
      const combined = (last.turns + parsed.turns) % 4;
      if (combined === 0) {
        stack.pop();
      } else {
        last.turns = combined;
      }
    } else {
      stack.push(parsed);
    }
  }
  return stack.map((item) => formatBaseAndTurns(item.base, item.turns)).filter(Boolean);
}

/**
 * Ré-étiquette un état 3x3 (string ou array de 54) selon ses 6 centres actuels.
 */
export function relabelByCurrentCenters(facelets54) {
  const arr = Array.isArray(facelets54) ? facelets54 : String(facelets54).split('');
  const centerIndices = [4, 13, 22, 31, 40, 49]; // U, R, F, D, L, B
  const colorToCanonical = {};
  for (let f = 0; f < 6; f++) {
    colorToCanonical[arr[centerIndices[f]]] = FACES[f];
  }
  const canonical = arr.map((ch) => colorToCanonical[ch] || ch).join('');
  return { canonical, colorToCanonical };
}

/**
 * Extrait le cube 3x3 réduit depuis un état 4x4 ou 5x5 réduit (centres et arêtes appariées).
 */
export function extractReduced3x3Facelets(stickers, size, colorToCanonical = null) {
  if (size === 3) {
    return Array.isArray(stickers) ? stickers.join('') : String(stickers);
  }
  const n = size;
  const last = n - 1;
  const mid = 1; // pour 4x4 (0,1,2,3) -> 1; pour 5x5 -> 2 via Math.floor(n/2)
  const edgeMid = Math.floor(n / 2);
  const out = [];

  for (let f = 0; f < 6; f++) {
    const rowIdx = [0, edgeMid, last];
    const colIdx = [0, edgeMid, last];
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const rr = r === 1 && c === 1 ? (n === 4 ? mid : edgeMid) : rowIdx[r];
        const cc = r === 1 && c === 1 ? (n === 4 ? mid : edgeMid) : colIdx[c];
        const ch = stickers[stickerIndex(n, f, rr, cc)];
        out.push(colorToCanonical ? (colorToCanonical[ch] || ch) : ch);
      }
    }
  }
  return out.join('');
}

export function generateRandomScrambleForSize(size, rng = Math.random) {
  const mods = ['', "'", '2'];
  let faces;
  let length;

  if (size === 2) {
    faces = ['U', 'R', 'F'];
    length = 11;
  } else if (size === 3) {
    faces = ['U', 'D', 'R', 'L', 'F', 'B'];
    length = 20;
  } else if (size === 4) {
    faces = ['U', 'D', 'R', 'L', 'F', 'B', 'Rw', 'Uw', 'Fw'];
    length = 34;
  } else {
    faces = ['U', 'D', 'R', 'L', 'F', 'B', 'Rw', 'Lw', 'Uw', 'Dw', 'Fw', 'Bw'];
    length = 46;
  }

  const out = [];
  let lastAxis = '';
  let lastFace = '';
  const axisOf = (f) => {
    const c = f[0];
    if (c === 'U' || c === 'D') return 'y';
    if (c === 'R' || c === 'L') return 'x';
    return 'z';
  };

  for (let i = 0; i < length; i++) {
    const candidates = faces.filter((f) => f !== lastFace && axisOf(f) !== lastAxis);
    const pool = candidates.length > 0 ? candidates : faces.filter((f) => f !== lastFace);
    const face = pool[Math.floor(rng() * pool.length)];
    const mod = mods[Math.floor(rng() * mods.length)];
    out.push(`${face}${mod}`);
    lastFace = face;
    lastAxis = axisOf(face);
  }
  return out;
}
