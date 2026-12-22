// src/utils/solver/cubeValidator.js
// Validation mathématique multi-tailles (2x2 à 5x5) et extraction de coordonnées pièces.

import {
  FACES,
  FACE_TO_INDEX,
  OPPOSITE_FACE,
  createSolvedStickers,
  stickerIndex,
  applyMoveToStickers,
  getMovePermutation
} from './cubeStateNxN.js';

// Ordre canonique exact aligné sur cubing/puzzles (cube2x2x2 & cube3x3x3).
// Pour chaque coin : [U/D sticker, CW1, CW2] en regardant le coin depuis l'extérieur.
export function getCornerDefs(size) {
  const m = size - 1;
  return [
    { name: 'URF', stickers: [[0, m, m], [1, 0, 0], [2, 0, m]] }, // 0
    { name: 'UBR', stickers: [[0, 0, m], [5, 0, 0], [1, 0, m]] }, // 1
    { name: 'ULB', stickers: [[0, 0, 0], [4, 0, 0], [5, 0, m]] }, // 2
    { name: 'UFL', stickers: [[0, m, 0], [2, 0, 0], [4, 0, m]] }, // 3
    { name: 'DFR', stickers: [[3, 0, m], [2, m, m], [1, m, 0]] }, // 4
    { name: 'DLF', stickers: [[3, 0, 0], [4, m, m], [2, m, 0]] }, // 5
    { name: 'DBL', stickers: [[3, m, 0], [5, m, m], [4, m, 0]] }, // 6
    { name: 'DRB', stickers: [[3, m, m], [1, m, m], [5, m, 0]] }  // 7
  ];
}

// Ordre canonique exact aligné sur cubing/puzzles (cube3x3x3).
// Pour chaque arête : [sticker primaire, sticker secondaire].
export function getEdgeDefs(size) {
  const m = size - 1;
  const mid = (size - 1) / 2;
  return [
    { name: 'UF', stickers: [[0, m, mid], [2, 0, mid]] },   // 0
    { name: 'UR', stickers: [[0, mid, m], [1, 0, mid]] },   // 1
    { name: 'UB', stickers: [[0, 0, mid], [5, 0, mid]] },   // 2
    { name: 'UL', stickers: [[0, mid, 0], [4, 0, mid]] },   // 3
    { name: 'DF', stickers: [[3, 0, mid], [2, m, mid]] },   // 4
    { name: 'DR', stickers: [[3, mid, m], [1, m, mid]] },   // 5
    { name: 'DB', stickers: [[3, m, mid], [5, m, mid]] },   // 6
    { name: 'DL', stickers: [[3, mid, 0], [4, m, mid]] },   // 7
    { name: 'FR', stickers: [[2, mid, m], [1, mid, 0]] },   // 8
    { name: 'FL', stickers: [[2, mid, 0], [4, mid, m]] },   // 9
    { name: 'BR', stickers: [[5, mid, 0], [1, mid, m]] },   // 10
    { name: 'BL', stickers: [[5, mid, m], [4, mid, 0]] }    // 11
  ];
}

const CANONICAL_CORNER_COLORS = Object.freeze([
  ['U', 'R', 'F'], // 0: URF
  ['U', 'B', 'R'], // 1: UBR
  ['U', 'L', 'B'], // 2: ULB
  ['U', 'F', 'L'], // 3: UFL
  ['D', 'F', 'R'], // 4: DFR
  ['D', 'L', 'F'], // 5: DLF
  ['D', 'B', 'L'], // 6: DBL
  ['D', 'R', 'B']  // 7: DRB
]);

const CANONICAL_EDGE_COLORS = Object.freeze([
  ['U', 'F'], ['U', 'R'], ['U', 'B'], ['U', 'L'],
  ['D', 'F'], ['D', 'R'], ['D', 'B'], ['D', 'L'],
  ['F', 'R'], ['F', 'L'], ['B', 'R'], ['B', 'L']
]);

// 24 paires d'indices d'ailes (wings) dirigées et chirales pour 4x4 et 5x5.
// Générées par orbite exacte sous les mouvements de base afin de garantir une chiralité cohérente.
const WING_PAIRS_CACHE = new Map();

export function getWingPairIndices(size) {
  if (WING_PAIRS_CACHE.has(size)) return WING_PAIRS_CACHE.get(size);
  const m = size - 1;
  const fwd = ['U', 'D', 'R', 'L', 'F', 'B'].map((mv) => {
    const p = getMovePermutation(size, mv);
    const inv = new Int16Array(p.length);
    for (let dst = 0; dst < p.length; dst++) inv[p[dst]] = dst;
    return inv;
  });

  const startA = stickerIndex(size, 0, m, 1); // U (m, 1)
  const startB = stickerIndex(size, 2, 0, 1); // F (0, 1)
  const seen = new Set([`${startA}:${startB}`]);
  const pairs = [[startA, startB]];

  for (let i = 0; i < pairs.length; i++) {
    const [a, b] = pairs[i];
    for (const f of fwd) {
      const na = f[a];
      const nb = f[b];
      const key = `${na}:${nb}`;
      if (!seen.has(key)) {
        seen.add(key);
        pairs.push([na, nb]);
      }
    }
  }

  WING_PAIRS_CACHE.set(size, pairs);
  return pairs;
}

export function permutationParity(perm) {
  let inv = 0;
  for (let i = 0; i < perm.length; i++) {
    for (let j = i + 1; j < perm.length; j++) {
      if (perm[i] > perm[j]) inv++;
    }
  }
  return inv % 2;
}

const FACE_VEC = Object.freeze({
  U: [0, 1, 0],
  D: [0, -1, 0],
  R: [1, 0, 0],
  L: [-1, 0, 0],
  F: [0, 0, 1],
  B: [0, 0, -1]
});

function cross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0]
  ];
}

function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function isValidChiralOrientation(u, r, f, d, l, b) {
  const set = new Set([u, r, f, d, l, b]);
  if (set.size !== 6) return false;
  if (OPPOSITE_FACE[u] !== d || OPPOSITE_FACE[r] !== l || OPPOSITE_FACE[f] !== b) return false;
  // Dans WCA résolu : U × F = R ((0,1,0) × (0,0,1) = (1,0,0))
  const c = cross(FACE_VEC[u], FACE_VEC[f]);
  return dot(c, FACE_VEC[r]) === 1;
}

export function getChiralOrientations() {
  const out = [];
  for (const u of FACES) {
    const d = OPPOSITE_FACE[u];
    for (const f of FACES) {
      if (f === u || f === d) continue;
      const b = OPPOSITE_FACE[f];
      for (const r of FACES) {
        if (r === u || r === d || r === f || r === b) continue;
        const l = OPPOSITE_FACE[r];
        if (isValidChiralOrientation(u, r, f, d, l, b)) {
          out.push({ U: u, R: r, F: f, D: d, L: l, B: b });
        }
      }
    }
  }
  return out;
}

function matchCorner(colors) {
  for (let p = 0; p < 8; p++) {
    const target = CANONICAL_CORNER_COLORS[p];
    for (let ori = 0; ori < 3; ori++) {
      if (
        colors[ori] === target[0] &&
        colors[(ori + 1) % 3] === target[1] &&
        colors[(ori + 2) % 3] === target[2]
      ) {
        return { piece: p, ori };
      }
    }
  }
  return null;
}

function matchEdge(colors) {
  for (let p = 0; p < 12; p++) {
    const target = CANONICAL_EDGE_COLORS[p];
    if (colors[0] === target[0] && colors[1] === target[1]) {
      return { piece: p, ori: 0 };
    }
    if (colors[0] === target[1] && colors[1] === target[0]) {
      return { piece: p, ori: 1 };
    }
  }
  return null;
}

function getFixedCenterColors(stickers, size) {
  const mid = (size - 1) / 2;
  return FACES.map((_, f) => stickers[stickerIndex(size, f, mid, mid)]);
}

function mapByCenters(stickers, size) {
  if (size !== 3 && size !== 5) {
    return { mapped: stickers.slice(), colorToCanonical: null };
  }
  const centers = getFixedCenterColors(stickers, size);
  const colorToCanonical = {};
  for (let f = 0; f < 6; f++) {
    colorToCanonical[centers[f]] = FACES[f];
  }
  return {
    mapped: stickers.map((ch) => (ch ? colorToCanonical[ch] || ch : null)),
    colorToCanonical
  };
}

function checkCentersOrbitCount(stickers, size, coords) {
  const counts = { U: 0, R: 0, F: 0, D: 0, L: 0, B: 0 };
  for (let f = 0; f < 6; f++) {
    for (const [r, c] of coords) {
      const ch = stickers[stickerIndex(size, f, r, c)];
      if (counts[ch] !== undefined) counts[ch] += 1;
      else return false;
    }
  }
  return FACES.every((f) => counts[f] === coords.length);
}

const WING_CANONICAL_CACHE = new Map();

function getCanonicalWingKeySet(size) {
  if (WING_CANONICAL_CACHE.has(size)) return WING_CANONICAL_CACHE.get(size);
  const solved = createSolvedStickers(size);
  const pairs = getWingPairIndices(size);
  const keys = pairs.map(([a, b]) => `${solved[a]}${solved[b]}`);
  const set = new Set(keys);
  WING_CANONICAL_CACHE.set(size, set);
  return set;
}

export function extractCornersData(stickers, size) {
  const defs = getCornerDefs(size);
  const pieces = [];
  const orientation = [];
  const seen = new Set();

  for (let i = 0; i < 8; i++) {
    const colors = defs[i].stickers.map(([f, r, c]) => stickers[stickerIndex(size, f, r, c)]);
    const match = matchCorner(colors);
    if (!match) {
      return { error: 'INVALID_CORNER', slot: defs[i].name, colors };
    }
    if (seen.has(match.piece)) {
      return { error: 'DUPLICATE_CORNER', slot: defs[i].name, piece: match.piece };
    }
    seen.add(match.piece);
    pieces.push(match.piece);
    orientation.push(match.ori);
  }

  const oriSum = orientation.reduce((a, b) => a + b, 0);
  const parity = permutationParity(pieces);
  return { pieces, orientation, oriSum, parity };
}

export function extractEdgesData(stickers, size) {
  const defs = getEdgeDefs(size);
  const pieces = [];
  const orientation = [];
  const seen = new Set();

  for (let i = 0; i < 12; i++) {
    const colors = defs[i].stickers.map(([f, r, c]) => stickers[stickerIndex(size, f, r, c)]);
    const match = matchEdge(colors);
    if (!match) {
      return { error: 'INVALID_EDGE', slot: defs[i].name, colors };
    }
    if (seen.has(match.piece)) {
      return { error: 'DUPLICATE_EDGE', slot: defs[i].name, piece: match.piece };
    }
    seen.add(match.piece);
    pieces.push(match.piece);
    orientation.push(match.ori);
  }

  const oriSum = orientation.reduce((a, b) => a + b, 0);
  const parity = permutationParity(pieces);
  return { pieces, orientation, oriSum, parity };
}

export function extract3x3Data(facelets54) {
  const arr = Array.isArray(facelets54) ? facelets54 : String(facelets54).split('');
  const { mapped, colorToCanonical } = mapByCenters(arr, 3);
  const corners = extractCornersData(mapped, 3);
  const edges = extractEdgesData(mapped, 3);
  if (corners.error || edges.error) {
    return { error: corners.error || edges.error, corners, edges };
  }
  return {
    cornersPerm: corners.pieces,
    cornersOri: corners.orientation,
    cornerOriSum: corners.oriSum,
    cornerParity: corners.parity,
    edgesPerm: edges.pieces,
    edgesOri: edges.orientation,
    edgeOriSum: edges.oriSum,
    edgeParity: edges.parity,
    colorToCanonical
  };
}

/**
 * Pour le 2x2, cherche les rotations entières plaçant le coin {D,B,L} (id 6)
 * au slot DBL (index 6) avec sa facette D vers le bas.
 */
const ROT_X_LIST = ['', 'x', 'x2', "x'"];
const ROT_Y_LIST = ['', 'y', 'y2', "y'"];
const ROT_Z_LIST = ['', 'z', 'z2', "z'"];

let cached2x2Orientations = null;
function get2x2AllOrientations() {
  if (cached2x2Orientations) return cached2x2Orientations;
  const seen = new Set();
  const list = [];
  const base = createSolvedStickers(2);
  for (const rx of ROT_X_LIST) {
    for (const ry of ROT_Y_LIST) {
      for (const rz of ROT_Z_LIST) {
        const seq = [rx, ry, rz].filter(Boolean);
        let st = base;
        for (const m of seq) st = applyMoveToStickers(st, 2, m);
        const key = st.join('');
        if (!seen.has(key)) {
          seen.add(key);
          list.push(seq);
        }
      }
    }
  }
  cached2x2Orientations = list;
  return list;
}

export function extract2x2Data(stickers24) {
  const orientations = get2x2AllOrientations();
  for (const rotSeq of orientations) {
    let oriented = stickers24;
    for (const r of rotSeq) oriented = applyMoveToStickers(oriented, 2, r);
    const corners = extractCornersData(oriented, 2);
    if (!corners.error && corners.pieces[6] === 6 && corners.orientation[6] === 0) {
      return {
        cornersPerm: corners.pieces,
        cornersOri: corners.orientation,
        oriSum: corners.oriSum,
        parity: corners.parity,
        appliedRotations: rotSeq
      };
    }
  }
  return null;
}

export function validateCubeStickers(size, stickers) {
  const errors = [];
  const expectedPerColor = size * size;
  const total = 6 * expectedPerColor;

  if (!Array.isArray(stickers) || stickers.length !== total) {
    return {
      valid: false,
      errors: [{ code: 'INCOMPLETE', params: { missing: total } }],
      details: { missingCount: total, counts: {} }
    };
  }

  let missingCount = 0;
  const counts = { U: 0, R: 0, F: 0, D: 0, L: 0, B: 0 };
  for (const ch of stickers) {
    if (!ch) missingCount += 1;
    else if (counts[ch] !== undefined) counts[ch] += 1;
    else missingCount += 1;
  }

  if (missingCount > 0) {
    errors.push({ code: 'INCOMPLETE', params: { missing: missingCount } });
    return { valid: false, errors, details: { missingCount, counts } };
  }

  const wrongColors = FACES.filter((f) => counts[f] !== expectedPerColor).map((f) => ({
    face: f,
    count: counts[f],
    expected: expectedPerColor
  }));
  if (wrongColors.length > 0) {
    errors.push({
      code: 'COLOR_COUNT',
      params: { expected: expectedPerColor, counts, wrongColors }
    });
    return { valid: false, errors, details: { missingCount: 0, counts } };
  }

  // Centres fixes sur 3x3 et 5x5
  let workingStickers = stickers;
  if (size === 3 || size === 5) {
    const [u, r, f, d, l, b] = getFixedCenterColors(stickers, size);
    if (!isValidChiralOrientation(u, r, f, d, l, b)) {
      errors.push({ code: 'INVALID_FIXED_CENTERS', params: {} });
      return { valid: false, errors, details: { missingCount: 0, counts } };
    }
    workingStickers = mapByCenters(stickers, size).mapped;
  }

  // Pour 2x2, orienter le coin {D,B,L} en DBL avant de vérifier l'identité des 8 coins.
  let cornerCheckStickers = workingStickers;
  if (size === 2) {
    const defs2 = getCornerDefs(2);
    let foundDbl = false;
    for (const rotSeq of get2x2AllOrientations()) {
      let st = workingStickers;
      for (const mv of rotSeq) st = applyMoveToStickers(st, 2, mv);
      const c6 = defs2[6].stickers.map(([fa, ra, ca]) => st[stickerIndex(2, fa, ra, ca)]);
      if (c6[0] === 'D' && c6[1] === 'B' && c6[2] === 'L') {
        cornerCheckStickers = st;
        foundDbl = true;
        break;
      }
    }
    if (!foundDbl) {
      errors.push({ code: 'INVALID_CORNER', params: { slot: 'DBL' } });
      return { valid: false, errors, details: { missingCount: 0, counts } };
    }
  }

  // Vérification des 8 coins (toutes tailles)
  const corners = extractCornersData(cornerCheckStickers, size);
  if (corners.error) {
    errors.push({ code: corners.error, params: { slot: corners.slot } });
  } else if (corners.oriSum % 3 !== 0) {
    errors.push({ code: 'CORNER_TWIST', params: {} });
  }

  // Vérifications spécifiques 3x3
  if (size === 3) {
    const edges = extractEdgesData(workingStickers, 3);
    if (edges.error) {
      errors.push({ code: edges.error, params: { slot: edges.slot } });
    } else {
      if (edges.oriSum % 2 !== 0) {
        errors.push({ code: 'EDGE_FLIP', params: {} });
      }
      if (!corners.error && corners.parity !== edges.parity) {
        errors.push({ code: 'PERM_PARITY', params: {} });
      }
    }
  }

  // Vérifications spécifiques 4x4
  if (size === 4) {
    if (!checkCentersOrbitCount(workingStickers, 4, [[1, 1], [1, 2], [2, 1], [2, 2]])) {
      errors.push({ code: 'INVALID_CENTERS', params: {} });
    }
    const wingPairs = getWingPairIndices(4);
    const canonicalSet = getCanonicalWingKeySet(4);
    const seenWings = new Set();
    let wingValid = true;
    for (const [a, b] of wingPairs) {
      const k = `${workingStickers[a]}${workingStickers[b]}`;
      if (!canonicalSet.has(k) || seenWings.has(k)) {
        wingValid = false;
        break;
      }
      seenWings.add(k);
    }
    if (!wingValid) {
      errors.push({ code: 'INVALID_WINGS', params: {} });
    }
  }

  // Vérifications spécifiques 5x5
  if (size === 5) {
    if (!checkCentersOrbitCount(workingStickers, 5, [[1, 1], [1, 3], [3, 1], [3, 3]])) {
      errors.push({ code: 'INVALID_X_CENTERS', params: {} });
    }
    if (!checkCentersOrbitCount(workingStickers, 5, [[1, 2], [2, 1], [2, 3], [3, 2]])) {
      errors.push({ code: 'INVALID_T_CENTERS', params: {} });
    }

    const midges = extractEdgesData(workingStickers, 5);
    if (midges.error) {
      errors.push({ code: midges.error, params: { slot: midges.slot } });
    } else {
      if (midges.oriSum % 2 !== 0) {
        errors.push({ code: 'EDGE_FLIP', params: {} });
      }
      if (!corners.error && corners.parity !== midges.parity) {
        errors.push({ code: 'PERM_PARITY', params: {} });
      }
    }

    const wingPairs = getWingPairIndices(5);
    const canonicalSet = getCanonicalWingKeySet(5);
    const seenWings = new Set();
    let wingValid = true;
    for (const [a, b] of wingPairs) {
      const k = `${workingStickers[a]}${workingStickers[b]}`;
      if (!canonicalSet.has(k) || seenWings.has(k)) {
        wingValid = false;
        break;
      }
      seenWings.add(k);
    }
    if (!wingValid) {
      errors.push({ code: 'INVALID_WINGS', params: {} });
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    details: {
      missingCount: 0,
      counts,
      cornerParity: corners.error ? null : corners.parity
    }
  };
}

export function getFaceCodeAt(stickers, size, face, row, col) {
  return stickers[stickerIndex(size, FACE_TO_INDEX[face], row, col)];
}
