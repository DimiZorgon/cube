// src/utils/blind/speffzEngine.js
// Moteur Speffz (A-X) & Old Pochmann 3BLD (24 orientations, buffers configurables,
// cycles d'arêtes/coins, cycle breaks, flips/twists, parité Ra-Perm).

import { CubeStateSimulator, SOLVED_FACELETS } from '../cubeMath.js';
import { BLD_ALGOS, EDGE_SETUPS, CORNER_SETUPS } from '../../data/blind3x3Data.js';
import { invertAlgo } from '../algoParser.js';

export const VALID_FACES = Object.freeze(['U', 'R', 'F', 'D', 'L', 'B']);

export const SPEFFZ_LETTERS = Object.freeze([
  'A', 'B', 'C', 'D',
  'E', 'F', 'G', 'H',
  'I', 'J', 'K', 'L',
  'M', 'N', 'O', 'P',
  'Q', 'R', 'S', 'T',
  'U', 'V', 'W', 'X'
]);

const FACE_CENTER_INDEX = Object.freeze({
  U: 4,
  R: 13,
  F: 22,
  D: 31,
  L: 40,
  B: 49
});

const OPPOSITE_FACE = Object.freeze({
  U: 'D',
  D: 'U',
  F: 'B',
  B: 'F',
  R: 'L',
  L: 'R'
});

const FACE_NORMAL = Object.freeze({
  U: [0, 1, 0],
  D: [0, -1, 0],
  F: [0, 0, 1],
  B: [0, 0, -1],
  R: [1, 0, 0],
  L: [-1, 0, 0]
});

function posToCubieCoords(pos) {
  let x = 0;
  let y = 0;
  let z = 0;
  for (const ch of pos) {
    if (ch === 'R') x = 1;
    else if (ch === 'L') x = -1;
    else if (ch === 'U') y = 1;
    else if (ch === 'D') y = -1;
    else if (ch === 'F') z = 1;
    else if (ch === 'B') z = -1;
  }
  return [x, y, z];
}

function cross3(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0]
  ];
}

function dot3(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

// ---------------------------------------------------------------------------
// Tables Speffz exactes (alignées sur CubeStateSimulator & blind3x3Data.js)
// ---------------------------------------------------------------------------

const RAW_SPEFFZ_EDGES = [
  // U (0..8)
  { letter: 'A', face: 'U', pos: 'UB', index: 1, partnerIndex: 46, partnerLetter: 'Q' },
  { letter: 'B', face: 'U', pos: 'UR', index: 5, partnerIndex: 10, partnerLetter: 'M' },
  { letter: 'C', face: 'U', pos: 'UF', index: 7, partnerIndex: 19, partnerLetter: 'I' },
  { letter: 'D', face: 'U', pos: 'UL', index: 3, partnerIndex: 37, partnerLetter: 'E' },
  // L (36..44)
  { letter: 'E', face: 'L', pos: 'LU', index: 37, partnerIndex: 3, partnerLetter: 'D' },
  { letter: 'F', face: 'L', pos: 'LF', index: 41, partnerIndex: 21, partnerLetter: 'L' },
  { letter: 'G', face: 'L', pos: 'LD', index: 43, partnerIndex: 30, partnerLetter: 'X' },
  { letter: 'H', face: 'L', pos: 'LB', index: 39, partnerIndex: 50, partnerLetter: 'R' },
  // F (18..26)
  { letter: 'I', face: 'F', pos: 'FU', index: 19, partnerIndex: 7, partnerLetter: 'C' },
  { letter: 'J', face: 'F', pos: 'FR', index: 23, partnerIndex: 12, partnerLetter: 'P' },
  { letter: 'K', face: 'F', pos: 'FD', index: 25, partnerIndex: 28, partnerLetter: 'U' },
  { letter: 'L', face: 'F', pos: 'FL', index: 21, partnerIndex: 41, partnerLetter: 'F' },
  // R (9..17)
  { letter: 'M', face: 'R', pos: 'RU', index: 10, partnerIndex: 5, partnerLetter: 'B' },
  { letter: 'N', face: 'R', pos: 'RB', index: 14, partnerIndex: 48, partnerLetter: 'T' },
  { letter: 'O', face: 'R', pos: 'RD', index: 16, partnerIndex: 32, partnerLetter: 'V' },
  { letter: 'P', face: 'R', pos: 'RF', index: 12, partnerIndex: 23, partnerLetter: 'J' },
  // B (45..53)
  { letter: 'Q', face: 'B', pos: 'BU', index: 46, partnerIndex: 1, partnerLetter: 'A' },
  { letter: 'R', face: 'B', pos: 'BL', index: 50, partnerIndex: 39, partnerLetter: 'H' },
  { letter: 'S', face: 'B', pos: 'BD', index: 52, partnerIndex: 34, partnerLetter: 'W' },
  { letter: 'T', face: 'B', pos: 'BR', index: 48, partnerIndex: 14, partnerLetter: 'N' },
  // D (27..35)
  { letter: 'U', face: 'D', pos: 'DF', index: 28, partnerIndex: 25, partnerLetter: 'K' },
  { letter: 'V', face: 'D', pos: 'DR', index: 32, partnerIndex: 16, partnerLetter: 'O' },
  { letter: 'W', face: 'D', pos: 'DB', index: 34, partnerIndex: 52, partnerLetter: 'S' },
  { letter: 'X', face: 'D', pos: 'DL', index: 30, partnerIndex: 43, partnerLetter: 'G' }
];

const RAW_SPEFFZ_CORNERS = [
  // U (0..8)
  { letter: 'A', face: 'U', pos: 'UBL', index: 0 },
  { letter: 'B', face: 'U', pos: 'UBR', index: 2 },
  { letter: 'C', face: 'U', pos: 'UFR', index: 8 },
  { letter: 'D', face: 'U', pos: 'UFL', index: 6 },
  // L (36..44)
  { letter: 'E', face: 'L', pos: 'LUB', index: 36 },
  { letter: 'F', face: 'L', pos: 'LUF', index: 38 },
  { letter: 'G', face: 'L', pos: 'LDF', index: 44 },
  { letter: 'H', face: 'L', pos: 'LDB', index: 42 },
  // F (18..26)
  { letter: 'I', face: 'F', pos: 'FUL', index: 18 },
  { letter: 'J', face: 'F', pos: 'FUR', index: 20 },
  { letter: 'K', face: 'F', pos: 'FDR', index: 26 },
  { letter: 'L', face: 'F', pos: 'FDL', index: 24 },
  // R (9..17)
  { letter: 'M', face: 'R', pos: 'RFU', index: 9 },
  { letter: 'N', face: 'R', pos: 'RUB', index: 11 },
  { letter: 'O', face: 'R', pos: 'RBD', index: 17 },
  { letter: 'P', face: 'R', pos: 'RDF', index: 15 },
  // B (45..53)
  { letter: 'Q', face: 'B', pos: 'BUR', index: 45 },
  { letter: 'R', face: 'B', pos: 'BUL', index: 47 },
  { letter: 'S', face: 'B', pos: 'BDL', index: 53 },
  { letter: 'T', face: 'B', pos: 'BDR', index: 51 },
  // D (27..35)
  { letter: 'U', face: 'D', pos: 'DFL', index: 27 },
  { letter: 'V', face: 'D', pos: 'DFR', index: 29 },
  { letter: 'W', face: 'D', pos: 'DBR', index: 35 },
  { letter: 'X', face: 'D', pos: 'DBL', index: 33 }
];

function buildEdgeStructures() {
  const stickers = {};
  const pieces = [];
  const pieceByKey = new Map();
  const lookupByColors = new Map();

  for (const raw of RAW_SPEFFZ_EDGES) {
    const cubiePosition = posToCubieCoords(raw.pos);
    const normal = FACE_NORMAL[raw.face];
    const key = cubiePosition.join(',');

    let piece = pieceByKey.get(key);
    if (!piece) {
      piece = {
        pieceId: pieces.length,
        key,
        cubiePosition,
        letters: [],
        indices: [],
        primaryLetter: raw.letter,
        primaryPos: raw.pos
      };
      pieceByKey.set(key, piece);
      pieces.push(piece);
    }
    piece.letters.push(raw.letter);
    piece.indices.push(raw.index);

    const sticker = {
      ...raw,
      pieceId: piece.pieceId,
      cubiePosition,
      normal,
      solvedColors: `${raw.face}${raw.pos[1]}`
    };
    stickers[raw.letter] = sticker;
    lookupByColors.set(sticker.solvedColors, raw.letter);
  }

  return {
    stickers: Object.freeze(stickers),
    pieces: Object.freeze(pieces),
    lookupByColors
  };
}

function buildCornerStructures() {
  const stickers = {};
  const pieces = [];
  const pieceByKey = new Map();
  const lookupByColorAndSet = new Map();

  for (const raw of RAW_SPEFFZ_CORNERS) {
    const cubiePosition = posToCubieCoords(raw.pos);
    const normal = FACE_NORMAL[raw.face];
    const key = cubiePosition.join(',');

    let piece = pieceByKey.get(key);
    if (!piece) {
      piece = {
        pieceId: pieces.length,
        key,
        cubiePosition,
        letters: [],
        indices: [],
        primaryLetter: raw.letter,
        primaryPos: raw.pos,
        colorSetKey: raw.pos.split('').sort().join('')
      };
      pieceByKey.set(key, piece);
      pieces.push(piece);
    }
    piece.letters.push(raw.letter);
    piece.indices.push(raw.index);

    stickers[raw.letter] = {
      ...raw,
      pieceId: piece.pieceId,
      cubiePosition,
      normal,
      colorSetKey: piece.colorSetKey
    };
  }

  // Calcul des voisins CW / CCW exacts via produit vectoriel 3D (n1 x n2) . cubiePos < 0 => n2 est CW de n1
  for (const piece of pieces) {
    const [l0, l1, l2] = piece.letters;
    const s0 = stickers[l0];
    const s1 = stickers[l1];
    const isL1Cw = dot3(cross3(s0.normal, s1.normal), piece.cubiePosition) < 0;
    const cwOrder = isL1Cw ? [l0, l1, l2] : [l0, l2, l1];
    piece.cwLetters = Object.freeze(cwOrder);

    for (let i = 0; i < 3; i++) {
      const cur = stickers[cwOrder[i]];
      const cw = stickers[cwOrder[(i + 1) % 3]];
      const ccw = stickers[cwOrder[(i + 2) % 3]];
      cur.cwLetter = cw.letter;
      cur.ccwLetter = ccw.letter;
      cur.cwIndex = cw.index;
      cur.ccwIndex = ccw.index;
      cur.otherIndices = [cw.index, ccw.index];
      cur.otherLetters = [cw.letter, ccw.letter];
      lookupByColorAndSet.set(`${cur.face}:${piece.colorSetKey}`, cur.letter);
    }
  }

  return {
    stickers: Object.freeze(stickers),
    pieces: Object.freeze(pieces),
    lookupByColorAndSet
  };
}

const EDGE_STRUCT = buildEdgeStructures();
const CORNER_STRUCT = buildCornerStructures();

export const SPEFFZ_EDGE_STICKERS = EDGE_STRUCT.stickers;
export const SPEFFZ_EDGE_PIECES = EDGE_STRUCT.pieces;
export const SPEFFZ_CORNER_STICKERS = CORNER_STRUCT.stickers;
export const SPEFFZ_CORNER_PIECES = CORNER_STRUCT.pieces;

const EDGE_BY_COLOR_PAIR = EDGE_STRUCT.lookupByColors;
const CORNER_BY_COLOR_SET = CORNER_STRUCT.lookupByColorAndSet;

// ---------------------------------------------------------------------------
// Buffers configurables
// ---------------------------------------------------------------------------

export const EDGE_BUFFERS = Object.freeze([
  { id: 'UR', letter: 'B', pos: 'UR', label: 'UR (B)' },
  { id: 'UF', letter: 'C', pos: 'UF', label: 'UF (C)' },
  { id: 'DF', letter: 'U', pos: 'DF', label: 'DF (U)' },
  { id: 'UB', letter: 'A', pos: 'UB', label: 'UB (A)' },
  { id: 'UL', letter: 'D', pos: 'UL', label: 'UL (D)' }
]);

export const CORNER_BUFFERS = Object.freeze([
  { id: 'UBL', letter: 'A', pos: 'UBL', label: 'UBL (A)' },
  { id: 'UFR', letter: 'C', pos: 'UFR', label: 'UFR (C)' },
  { id: 'UFL', letter: 'D', pos: 'UFL', label: 'UFL (D)' },
  { id: 'UBR', letter: 'B', pos: 'UBR', label: 'UBR (B)' },
  { id: 'DFR', letter: 'V', pos: 'DFR', label: 'DFR (V)' }
]);

export const DEFAULT_BLD_OPTIONS = Object.freeze({
  topFace: 'U',
  frontFace: 'F',
  edgeBuffer: 'UR',
  cornerBuffer: 'UBL'
});

export function resolveEdgeBuffer(edgeBuffer = 'UR') {
  const raw = String(edgeBuffer || 'UR').trim().toUpperCase();
  const preset = EDGE_BUFFERS.find(b => b.id === raw || b.letter === raw);
  if (preset) {
    const sticker = SPEFFZ_EDGE_STICKERS[preset.letter];
    const piece = SPEFFZ_EDGE_PIECES[sticker.pieceId];
    return { ...preset, pieceId: piece.pieceId, pieceLetters: piece.letters };
  }

  if (SPEFFZ_EDGE_STICKERS[raw]) {
    const sticker = SPEFFZ_EDGE_STICKERS[raw];
    const piece = SPEFFZ_EDGE_PIECES[sticker.pieceId];
    return {
      id: sticker.pos,
      letter: sticker.letter,
      pos: sticker.pos,
      label: `${sticker.pos} (${sticker.letter})`,
      pieceId: piece.pieceId,
      pieceLetters: piece.letters
    };
  }

  const byPos = Object.values(SPEFFZ_EDGE_STICKERS).find(s => s.pos === raw);
  if (byPos) {
    const piece = SPEFFZ_EDGE_PIECES[byPos.pieceId];
    return {
      id: byPos.pos,
      letter: byPos.letter,
      pos: byPos.pos,
      label: `${byPos.pos} (${byPos.letter})`,
      pieceId: piece.pieceId,
      pieceLetters: piece.letters
    };
  }

  throw new Error(`Invalid edge buffer: "${edgeBuffer}"`);
}

export function resolveCornerBuffer(cornerBuffer = 'UBL') {
  const raw = String(cornerBuffer || 'UBL').trim().toUpperCase();
  const preset = CORNER_BUFFERS.find(b => b.id === raw || b.letter === raw);
  if (preset) {
    const sticker = SPEFFZ_CORNER_STICKERS[preset.letter];
    const piece = SPEFFZ_CORNER_PIECES[sticker.pieceId];
    return { ...preset, pieceId: piece.pieceId, pieceLetters: piece.letters };
  }

  if (SPEFFZ_CORNER_STICKERS[raw]) {
    const sticker = SPEFFZ_CORNER_STICKERS[raw];
    const piece = SPEFFZ_CORNER_PIECES[sticker.pieceId];
    return {
      id: sticker.pos,
      letter: sticker.letter,
      pos: sticker.pos,
      label: `${sticker.pos} (${sticker.letter})`,
      pieceId: piece.pieceId,
      pieceLetters: piece.letters
    };
  }

  const byPos = Object.values(SPEFFZ_CORNER_STICKERS).find(s => s.pos === raw);
  if (byPos) {
    const piece = SPEFFZ_CORNER_PIECES[byPos.pieceId];
    return {
      id: byPos.pos,
      letter: byPos.letter,
      pos: byPos.pos,
      label: `${byPos.pos} (${byPos.letter})`,
      pieceId: piece.pieceId,
      pieceLetters: piece.letters
    };
  }

  throw new Error(`Invalid corner buffer: "${cornerBuffer}"`);
}

// ---------------------------------------------------------------------------
// 24 orientations valides (topFace, frontFace)
// ---------------------------------------------------------------------------

const FRONT_CANDIDATE_ORDER = Object.freeze(['F', 'R', 'B', 'L', 'U', 'D']);

export function getValidFrontFaces(topFace = 'U') {
  const top = String(topFace || 'U').trim().toUpperCase();
  if (!VALID_FACES.includes(top)) {
    throw new Error(`Invalid topFace: "${topFace}"`);
  }
  const opp = OPPOSITE_FACE[top];
  return FRONT_CANDIDATE_ORDER.filter(f => f !== top && f !== opp);
}

export function isValidOrientation(topFace, frontFace) {
  const top = String(topFace || '').trim().toUpperCase();
  const front = String(frontFace || '').trim().toUpperCase();
  if (!VALID_FACES.includes(top) || !VALID_FACES.includes(front)) return false;
  return front !== top && front !== OPPOSITE_FACE[top];
}

function buildOrientationTable() {
  const rotMoves = ['x', "x'", 'x2', 'y', "y'", 'y2', 'z', "z'", 'z2'];
  const map = new Map();
  const startKey = 'U:F';
  map.set(startKey, []);

  const queue = [{ top: 'U', front: 'F', facelets: SOLVED_FACELETS, moves: [] }];
  let head = 0;

  while (head < queue.length && map.size < 24) {
    const cur = queue[head++];
    for (const m of rotMoves) {
      const sim = new CubeStateSimulator(cur.facelets);
      sim.applyMove(m);
      const nextFacelets = sim.getFaceletString();
      const nextTop = nextFacelets[FACE_CENTER_INDEX.U];
      const nextFront = nextFacelets[FACE_CENTER_INDEX.F];
      const key = `${nextTop}:${nextFront}`;
      if (!map.has(key)) {
        const nextMoves = cur.moves.concat(m);
        map.set(key, Object.freeze(nextMoves));
        queue.push({ top: nextTop, front: nextFront, facelets: nextFacelets, moves: nextMoves });
      }
    }
  }

  const orientations = [];
  for (const topFace of VALID_FACES) {
    for (const frontFace of getValidFrontFaces(topFace)) {
      const key = `${topFace}:${frontFace}`;
      orientations.push(Object.freeze({
        topFace,
        frontFace,
        rotationMoves: map.get(key) || []
      }));
    }
  }

  return { map, orientations: Object.freeze(orientations) };
}

const ORIENTATION_DATA = buildOrientationTable();

export const VALID_ORIENTATIONS = ORIENTATION_DATA.orientations;

export function getOrientationRotationMoves(topFace = 'U', frontFace = 'F') {
  const top = String(topFace || 'U').trim().toUpperCase();
  const front = String(frontFace || 'F').trim().toUpperCase();
  if (!isValidOrientation(top, front)) {
    throw new Error(`Invalid cube orientation: topFace="${topFace}", frontFace="${frontFace}"`);
  }
  return [...(ORIENTATION_DATA.map.get(`${top}:${front}`) || [])];
}

export function orientCubeToTopFront(facelets, topFace = 'U', frontFace = 'F') {
  if (typeof facelets !== 'string' || facelets.length !== 54) {
    throw new Error('orientCubeToTopFront expects a 54-character facelet string.');
  }
  const moves = getOrientationRotationMoves(topFace, frontFace);
  if (moves.length === 0) return facelets;
  const sim = new CubeStateSimulator(facelets);
  sim.applyMoves(moves);
  return sim.getFaceletString();
}

export function getOrientationFaceColors(topFace = 'U', frontFace = 'F') {
  const oriented = orientCubeToTopFront(SOLVED_FACELETS, topFace, frontFace);
  return {
    U: oriented[FACE_CENTER_INDEX.U],
    R: oriented[FACE_CENTER_INDEX.R],
    F: oriented[FACE_CENTER_INDEX.F],
    D: oriented[FACE_CENTER_INDEX.D],
    L: oriented[FACE_CENTER_INDEX.L],
    B: oriented[FACE_CENTER_INDEX.B]
  };
}

function canonicalizeOrientedFacelets(orientedFacelets) {
  const charToFace = {
    [orientedFacelets[FACE_CENTER_INDEX.U]]: 'U',
    [orientedFacelets[FACE_CENTER_INDEX.R]]: 'R',
    [orientedFacelets[FACE_CENTER_INDEX.F]]: 'F',
    [orientedFacelets[FACE_CENTER_INDEX.D]]: 'D',
    [orientedFacelets[FACE_CENTER_INDEX.L]]: 'L',
    [orientedFacelets[FACE_CENTER_INDEX.B]]: 'B'
  };
  let out = '';
  for (let i = 0; i < 54; i++) {
    const mapped = charToFace[orientedFacelets[i]];
    if (!mapped) {
      throw new Error(`Invalid facelet character "${orientedFacelets[i]}" at index ${i}`);
    }
    out += mapped;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Utilitaires de mémo & quiz 3D Speffz
// ---------------------------------------------------------------------------

export function toLetterPairs(letters) {
  if (!Array.isArray(letters) || letters.length === 0) return [];
  const pairs = [];
  for (let i = 0; i < letters.length; i += 2) {
    pairs.push(i + 1 < letters.length ? `${letters[i]}${letters[i + 1]}` : letters[i]);
  }
  return pairs;
}

export function getSpeffzQuizPrompt(mode = 'both', options = {}) {
  const normalizedMode = typeof mode === 'string' ? mode.toLowerCase() : 'both';
  const {
    excludeBuffer = false,
    edgeBuffer = DEFAULT_BLD_OPTIONS.edgeBuffer,
    cornerBuffer = DEFAULT_BLD_OPTIONS.cornerBuffer,
    excludeLetter = null,
    rng = Math.random
  } = options || {};

  const edgeBuf = resolveEdgeBuffer(edgeBuffer);
  const cornerBuf = resolveCornerBuffer(cornerBuffer);

  const candidates = [];
  if (normalizedMode === 'edges' || normalizedMode === 'edge' || normalizedMode === 'both') {
    for (const letter of SPEFFZ_LETTERS) {
      const s = SPEFFZ_EDGE_STICKERS[letter];
      if (excludeBuffer && s.pieceId === edgeBuf.pieceId) continue;
      if (excludeLetter && excludeLetter.pieceType === 'edge' && excludeLetter.letter === letter) continue;
      if (typeof excludeLetter === 'string' && normalizedMode !== 'both' && excludeLetter === letter) continue;
      candidates.push({
        letter: s.letter,
        pieceType: 'edge',
        pos: s.pos,
        face: s.face,
        stickerIndex: s.index,
        cubiePosition: [...s.cubiePosition],
        normal: [...s.normal],
        partnerLetter: s.partnerLetter
      });
    }
  }

  if (normalizedMode === 'corners' || normalizedMode === 'corner' || normalizedMode === 'both') {
    for (const letter of SPEFFZ_LETTERS) {
      const s = SPEFFZ_CORNER_STICKERS[letter];
      if (excludeBuffer && s.pieceId === cornerBuf.pieceId) continue;
      if (excludeLetter && excludeLetter.pieceType === 'corner' && excludeLetter.letter === letter) continue;
      if (typeof excludeLetter === 'string' && normalizedMode !== 'both' && excludeLetter === letter) continue;
      candidates.push({
        letter: s.letter,
        pieceType: 'corner',
        pos: s.pos,
        face: s.face,
        stickerIndex: s.index,
        cubiePosition: [...s.cubiePosition],
        normal: [...s.normal],
        otherLetters: [...s.otherLetters]
      });
    }
  }

  if (candidates.length === 0) {
    throw new Error(`No Speffz quiz candidates for mode="${mode}".`);
  }

  const pickIndex = Math.min(
    candidates.length - 1,
    Math.max(0, Math.floor(rng() * candidates.length))
  );
  return candidates[pickIndex];
}

// ---------------------------------------------------------------------------
// Suivi de cycles (Tracing Old Pochmann)
// ---------------------------------------------------------------------------

function readEdgeTarget(canonicalFacelets, letter) {
  const s = SPEFFZ_EDGE_STICKERS[letter];
  const c1 = canonicalFacelets[s.index];
  const c2 = canonicalFacelets[s.partnerIndex];
  const target = EDGE_BY_COLOR_PAIR.get(`${c1}${c2}`);
  if (!target) {
    throw new Error(`Unrecognized edge colors "${c1}${c2}" at Speffz slot ${letter} (${s.pos}).`);
  }
  return target;
}

function readCornerTarget(canonicalFacelets, letter) {
  const s = SPEFFZ_CORNER_STICKERS[letter];
  const cHere = canonicalFacelets[s.index];
  const c1 = canonicalFacelets[s.otherIndices[0]];
  const c2 = canonicalFacelets[s.otherIndices[1]];
  const setKey = [cHere, c1, c2].sort().join('');
  const target = CORNER_BY_COLOR_SET.get(`${cHere}:${setKey}`);
  if (!target) {
    throw new Error(`Unrecognized corner colors "${cHere}:${setKey}" at Speffz slot ${letter} (${s.pos}).`);
  }
  return target;
}

function traceEdges(canonicalFacelets, edgeBuf) {
  const isPieceSolved = (piece) => {
    const first = piece.letters[0];
    return readEdgeTarget(canonicalFacelets, first) === first;
  };

  let solvedCount = 0;
  for (const piece of SPEFFZ_EDGE_PIECES) {
    if (piece.pieceId !== edgeBuf.pieceId && isPieceSolved(piece)) {
      solvedCount += 1;
    }
  }

  const visitedPieces = new Set([edgeBuf.pieceId]);
  const steps = [];
  const cycles = [];

  // 1. Cycle principal depuis le buffer
  {
    const cycleLetters = [];
    let curr = edgeBuf.letter;
    while (true) {
      const target = readEdgeTarget(canonicalFacelets, curr);
      const targetSticker = SPEFFZ_EDGE_STICKERS[target];
      if (targetSticker.pieceId === edgeBuf.pieceId) {
        break;
      }
      cycleLetters.push(target);
      steps.push({
        letter: target,
        pos: targetSticker.pos,
        face: targetSticker.face,
        targetPos: targetSticker.pos,
        cycleIndex: cycles.length,
        isCycleBreak: false,
        isFlip: false,
        isCycleClose: false
      });
      visitedPieces.add(targetSticker.pieceId);
      curr = target;
    }
    if (cycleLetters.length > 0) {
      cycles.push({
        index: cycles.length,
        startLetter: cycleLetters[0],
        letters: cycleLetters,
        isCycleBreak: false,
        isFlip: false
      });
    }
  }

  // 2. Ruptures de cycle & arêtes retournées sur place
  let cycleBreakCount = 0;
  let flippedCount = 0;

  for (const piece of SPEFFZ_EDGE_PIECES) {
    if (visitedPieces.has(piece.pieceId) || isPieceSolved(piece)) {
      continue;
    }

    const startLetter = piece.letters[0];
    const startSticker = SPEFFZ_EDGE_STICKERS[startLetter];
    const cycleIndex = cycles.length;
    const cycleLetters = [startLetter];
    cycleBreakCount += 1;

    const firstStepIdx = steps.length;
    steps.push({
      letter: startLetter,
      pos: startSticker.pos,
      face: startSticker.face,
      targetPos: startSticker.pos,
      cycleIndex,
      isCycleBreak: true,
      isFlip: false,
      isCycleClose: false
    });
    visitedPieces.add(piece.pieceId);

    let curr = startLetter;
    let isFlip = false;

    while (true) {
      const target = readEdgeTarget(canonicalFacelets, curr);
      const targetSticker = SPEFFZ_EDGE_STICKERS[target];
      const closed = targetSticker.pieceId === piece.pieceId;

      cycleLetters.push(target);
      if (closed && cycleLetters.length === 2) {
        isFlip = true;
        flippedCount += 1;
        steps[firstStepIdx].isFlip = true;
      }

      steps.push({
        letter: target,
        pos: targetSticker.pos,
        face: targetSticker.face,
        targetPos: targetSticker.pos,
        cycleIndex,
        isCycleBreak: false,
        isFlip,
        isCycleClose: closed
      });

      visitedPieces.add(targetSticker.pieceId);
      if (closed) {
        break;
      }
      curr = target;
    }

    cycles.push({
      index: cycleIndex,
      startLetter,
      letters: cycleLetters,
      isCycleBreak: true,
      isFlip
    });
  }

  const letters = steps.map(s => s.letter);
  return {
    letters,
    pairs: toLetterPairs(letters),
    steps,
    cycles,
    cycleBreakCount,
    flippedCount,
    solvedCount
  };
}

function getCornerTwistDirection(startLetter, targetLetter) {
  const s = SPEFFZ_CORNER_STICKERS[startLetter];
  if (targetLetter === s.cwLetter) return 'CCW';
  if (targetLetter === s.ccwLetter) return 'CW';
  return null;
}

function traceCorners(canonicalFacelets, cornerBuf) {
  const isPieceSolved = (piece) => {
    const first = piece.letters[0];
    return readCornerTarget(canonicalFacelets, first) === first;
  };

  let solvedCount = 0;
  for (const piece of SPEFFZ_CORNER_PIECES) {
    if (piece.pieceId !== cornerBuf.pieceId && isPieceSolved(piece)) {
      solvedCount += 1;
    }
  }

  const visitedPieces = new Set([cornerBuf.pieceId]);
  const steps = [];
  const cycles = [];

  // 1. Cycle principal depuis le buffer
  {
    const cycleLetters = [];
    let curr = cornerBuf.letter;
    while (true) {
      const target = readCornerTarget(canonicalFacelets, curr);
      const targetSticker = SPEFFZ_CORNER_STICKERS[target];
      if (targetSticker.pieceId === cornerBuf.pieceId) {
        break;
      }
      cycleLetters.push(target);
      steps.push({
        letter: target,
        pos: targetSticker.pos,
        face: targetSticker.face,
        targetPos: targetSticker.pos,
        cycleIndex: cycles.length,
        isCycleBreak: false,
        isTwist: false,
        twistDirection: null,
        isCycleClose: false
      });
      visitedPieces.add(targetSticker.pieceId);
      curr = target;
    }
    if (cycleLetters.length > 0) {
      cycles.push({
        index: cycles.length,
        startLetter: cycleLetters[0],
        letters: cycleLetters,
        isCycleBreak: false,
        isTwist: false,
        twistDirection: null
      });
    }
  }

  // 2. Ruptures de cycle & coins tordus sur place (CW / CCW)
  let cycleBreakCount = 0;
  let twistedCount = 0;

  for (const piece of SPEFFZ_CORNER_PIECES) {
    if (visitedPieces.has(piece.pieceId) || isPieceSolved(piece)) {
      continue;
    }

    const startLetter = piece.letters[0];
    const startSticker = SPEFFZ_CORNER_STICKERS[startLetter];
    const cycleIndex = cycles.length;
    const cycleLetters = [startLetter];
    cycleBreakCount += 1;

    const firstStepIdx = steps.length;
    steps.push({
      letter: startLetter,
      pos: startSticker.pos,
      face: startSticker.face,
      targetPos: startSticker.pos,
      cycleIndex,
      isCycleBreak: true,
      isTwist: false,
      twistDirection: null,
      isCycleClose: false
    });
    visitedPieces.add(piece.pieceId);

    let curr = startLetter;
    let isTwist = false;
    let twistDirection = null;

    while (true) {
      const target = readCornerTarget(canonicalFacelets, curr);
      const targetSticker = SPEFFZ_CORNER_STICKERS[target];
      const closed = targetSticker.pieceId === piece.pieceId;

      cycleLetters.push(target);
      if (closed && cycleLetters.length === 2) {
        isTwist = true;
        twistDirection = getCornerTwistDirection(startLetter, target);
        twistedCount += 1;
        steps[firstStepIdx].isTwist = true;
        steps[firstStepIdx].twistDirection = twistDirection;
      }

      steps.push({
        letter: target,
        pos: targetSticker.pos,
        face: targetSticker.face,
        targetPos: targetSticker.pos,
        cycleIndex,
        isCycleBreak: false,
        isTwist,
        twistDirection,
        isCycleClose: closed
      });

      visitedPieces.add(targetSticker.pieceId);
      if (closed) {
        break;
      }
      curr = target;
    }

    cycles.push({
      index: cycleIndex,
      startLetter,
      letters: cycleLetters,
      isCycleBreak: true,
      isTwist,
      twistDirection
    });
  }

  const letters = steps.map(s => s.letter);
  return {
    letters,
    pairs: toLetterPairs(letters),
    steps,
    cycles,
    cycleBreakCount,
    twistedCount,
    solvedCount
  };
}

function parseScrambleToFacelets(scrambleOrFacelets) {
  if (Array.isArray(scrambleOrFacelets)) {
    const sim = new CubeStateSimulator(SOLVED_FACELETS);
    sim.applyMoves(scrambleOrFacelets);
    return sim.getFaceletString();
  }
  const input = typeof scrambleOrFacelets === 'string' ? scrambleOrFacelets.trim() : '';
  if (input.length === 54 && /^[URFDLB]{54}$/.test(input)) {
    return input;
  }
  const sim = new CubeStateSimulator(SOLVED_FACELETS);
  if (input) {
    sim.applyMoves(input);
  }
  return sim.getFaceletString();
}

export function traceBldMemo(scrambleOrFacelets = '', options = {}) {
  const {
    topFace = DEFAULT_BLD_OPTIONS.topFace,
    frontFace = DEFAULT_BLD_OPTIONS.frontFace,
    edgeBuffer = DEFAULT_BLD_OPTIONS.edgeBuffer,
    cornerBuffer = DEFAULT_BLD_OPTIONS.cornerBuffer
  } = options || {};

  const rotationMoves = getOrientationRotationMoves(topFace, frontFace);
  const edgeBuf = resolveEdgeBuffer(edgeBuffer);
  const cornerBuf = resolveCornerBuffer(cornerBuffer);

  const baseFacelets = parseScrambleToFacelets(scrambleOrFacelets);
  const orientedFacelets = orientCubeToTopFront(baseFacelets, topFace, frontFace);
  const canonicalFacelets = canonicalizeOrientedFacelets(orientedFacelets);

  const edges = traceEdges(canonicalFacelets, edgeBuf);
  const corners = traceCorners(canonicalFacelets, cornerBuf);
  const hasParity = edges.letters.length % 2 === 1;
  const parityAlg = hasParity ? BLD_ALGOS.RA_PERM : null;
  const isSolved = edges.letters.length === 0 && corners.letters.length === 0;

  return {
    orientation: {
      topFace: String(topFace).trim().toUpperCase(),
      frontFace: String(frontFace).trim().toUpperCase(),
      rotationMoves
    },
    buffers: {
      edge: edgeBuf,
      corner: cornerBuf
    },
    edges,
    corners,
    edgeLetters: edges.letters,
    edgePairs: edges.pairs,
    cornerLetters: corners.letters,
    cornerPairs: corners.pairs,
    hasParity,
    parityAlg,
    solvedCount: {
      edges: edges.solvedCount,
      corners: corners.solvedCount,
      total: edges.solvedCount + corners.solvedCount,
      isCubeSolved: isSolved
    },
    isSolved,
    orientedFacelets,
    canonicalFacelets
  };
}

// ---------------------------------------------------------------------------
// Exécution Old Pochmann (y compris buffers personnalisés & parité Ra-Perm)
// ---------------------------------------------------------------------------

const EDGE_ALG_BY_LETTER = Object.freeze(
  Object.fromEntries(EDGE_SETUPS.map(item => [item.letter, item]))
);
const CORNER_ALG_BY_LETTER = Object.freeze(
  Object.fromEntries(CORNER_SETUPS.map(item => [item.letter, item]))
);

// Permutations pures pour conjuguer un buffer personnalisé vers le buffer canonique (B / A)
// sans perturber les paires de parité (UFR<->UBR pour les arêtes, UB<->UL pour les coins).
const PURE_EDGE_B_TO_D = "R U' R U R U R U' R' U' R2"; // Ub-Perm: UR(B) -> UL(D), 0 coin déplacé
const PURE_EDGE_FLIP_UB_UF = "M' U M' U M' U2 M U M U M U2"; // Retourne UB et UF, 0 coin déplacé
const PURE_CORNER_A_TO_P = "F' x R2 D2 R U R' D2 R U' R x' F"; // A-Perm conjuguée: UBL(A) -> RDF(P), 0 arête déplacée
const PURE_CORNER_TWIST_UFR_CCW_UFL_CW = "R' D' R D R' D' R D U' D' R' D R D' R' D R U";
const PURE_CORNER_A_TO_C = "x R2 D2 R U R' D2 R U' R x'"; // Ab-Perm: UBL(A) -> UFR(C), 0 arête déplacée

function tokenizeMoves(algStr) {
  if (!algStr) return [];
  return algStr.replace(/[()[\]]/g, ' ').trim().split(/\s+/).filter(Boolean);
}

function getEdgeBufferConjugation(edgeBuf) {
  const letter = edgeBuf.letter;
  if (letter === 'B') return { toCanonical: '', fromCanonical: '' };

  if (letter === 'M') {
    // Retourne UR (B<->M) avec UB en arête auxiliaire, sans déplacer aucun coin
    // Ub^-1 (Ua) amène B->C, puis flip UB+UF, puis Ub
    const flipUR = `R2 U R U R' U' R' U' R' U R' ${PURE_EDGE_FLIP_UB_UF} ${PURE_EDGE_B_TO_D}`;
    return {
      toCanonical: flipUR,
      fromCanonical: invertAlgo(flipUR, true)
    };
  }

  if (letter === 'D') {
    const toCan = invertAlgo(PURE_EDGE_B_TO_D, true);
    return { toCanonical: toCan, fromCanonical: PURE_EDGE_B_TO_D };
  }

  const setup = EDGE_ALG_BY_LETTER[letter].setupMove;
  const undo = invertAlgo(setup, true);
  // fromCanonical envoie B -> letter : setup(X) + Ub(B->D) + undo(X)
  const fromCan = `${setup} ${PURE_EDGE_B_TO_D} ${undo}`;
  const toCan = invertAlgo(fromCan, true);
  return { toCanonical: toCan, fromCanonical: fromCan };
}

function getCornerBufferConjugation(cornerBuf) {
  const letter = cornerBuf.letter;
  if (letter === 'A') return { toCanonical: '', fromCanonical: '' };

  if (letter === 'E' || letter === 'R') {
    // Twist pur de UBL sans déplacer aucune arête (twistOnce envoie E->A, R->E, A->R)
    const invAtoC = invertAlgo(PURE_CORNER_A_TO_C, true);
    const twistOnce = `${PURE_CORNER_A_TO_C} ${PURE_CORNER_TWIST_UFR_CCW_UFL_CW} ${invAtoC}`;
    const sim = new CubeStateSimulator(SOLVED_FACELETS);
    sim.applyMoves(twistOnce);
    // Vérifie quelle facette arrive sur A (index 0) après twistOnce => toCanonical amène letter -> A
    const targetFace = letter === 'E' ? 'L' : 'B';
    const toCan = sim.getFaceletString()[0] === targetFace
      ? twistOnce
      : `${twistOnce} ${twistOnce}`;
    return {
      toCanonical: toCan,
      fromCanonical: invertAlgo(toCan, true)
    };
  }

  if (letter === 'P') {
    const toCan = invertAlgo(PURE_CORNER_A_TO_P, true);
    return { toCanonical: toCan, fromCanonical: PURE_CORNER_A_TO_P };
  }

  const setup = CORNER_ALG_BY_LETTER[letter].setupMove;
  const undo = invertAlgo(setup, true);
  const fromCan = `${setup} ${PURE_CORNER_A_TO_P} ${undo}`;
  const toCan = invertAlgo(fromCan, true);
  return { toCanonical: toCan, fromCanonical: fromCan };
}

function computeStickerMapping(algStr, type) {
  const idFacelets = Array.from({ length: 54 }, (_, i) => String.fromCharCode(65 + i)).join('');
  const sim = new CubeStateSimulator(idFacelets);
  if (algStr) sim.applyMoves(algStr);
  const after = sim.getFaceletString();

  const stickers = type === 'edge' ? SPEFFZ_EDGE_STICKERS : SPEFFZ_CORNER_STICKERS;
  const indexToLetter = new Map();
  for (const letter of SPEFFZ_LETTERS) {
    indexToLetter.set(stickers[letter].index, letter);
  }

  const mapping = {};
  for (const letter of SPEFFZ_LETTERS) {
    const srcIdx = stickers[letter].index;
    const marker = idFacelets[srcIdx];
    const dstIdx = after.indexOf(marker);
    mapping[letter] = indexToLetter.get(dstIdx);
  }
  return mapping;
}

export function buildBldExecutionMoves(memoOrScramble, options = {}) {
  const memo = (memoOrScramble && typeof memoOrScramble === 'object' && Array.isArray(memoOrScramble.edgeLetters))
    ? memoOrScramble
    : traceBldMemo(memoOrScramble, options);

  const edgeBuf = memo.buffers.edge;
  const cornerBuf = memo.buffers.corner;

  const edgeConj = getEdgeBufferConjugation(edgeBuf);
  const cornerConj = getCornerBufferConjugation(cornerBuf);

  const edgeMoves = [];
  if (memo.edgeLetters.length > 0) {
    const edgeMap = edgeConj.toCanonical ? computeStickerMapping(edgeConj.toCanonical, 'edge') : null;
    if (edgeConj.toCanonical) edgeMoves.push(...tokenizeMoves(edgeConj.toCanonical));
    for (const letter of memo.edgeLetters) {
      const mapped = edgeMap ? edgeMap[letter] : letter;
      const entry = EDGE_ALG_BY_LETTER[mapped];
      if (!entry || entry.role === 'buffer') {
        throw new Error(`Cannot execute edge buffer letter "${mapped}" (from "${letter}").`);
      }
      edgeMoves.push(...tokenizeMoves(entry.alg));
    }
    if (edgeConj.fromCanonical) edgeMoves.push(...tokenizeMoves(edgeConj.fromCanonical));
  }

  const parityMoves = memo.hasParity ? tokenizeMoves(BLD_ALGOS.RA_PERM) : [];

  const cornerMoves = [];
  if (memo.cornerLetters.length > 0) {
    const cornerMap = cornerConj.toCanonical ? computeStickerMapping(cornerConj.toCanonical, 'corner') : null;
    if (cornerConj.toCanonical) cornerMoves.push(...tokenizeMoves(cornerConj.toCanonical));
    for (const letter of memo.cornerLetters) {
      const mapped = cornerMap ? cornerMap[letter] : letter;
      const entry = CORNER_ALG_BY_LETTER[mapped];
      if (!entry || entry.role === 'buffer') {
        throw new Error(`Cannot execute corner buffer letter "${mapped}" (from "${letter}").`);
      }
      cornerMoves.push(...tokenizeMoves(entry.alg));
    }
    if (cornerConj.fromCanonical) cornerMoves.push(...tokenizeMoves(cornerConj.fromCanonical));
  }

  const moves = [...edgeMoves, ...parityMoves, ...cornerMoves];

  return {
    moves,
    edgeMoves,
    parityMoves,
    cornerMoves,
    fullAlg: moves.join(' ')
  };
}

export function executeBldMemo(scrambleOrFacelets = '', options = {}) {
  const memo = traceBldMemo(scrambleOrFacelets, options);
  const execution = buildBldExecutionMoves(memo, options);

  const baseFacelets = parseScrambleToFacelets(scrambleOrFacelets);
  const sim = new CubeStateSimulator(baseFacelets);
  if (memo.orientation.rotationMoves.length > 0) {
    sim.applyMoves(memo.orientation.rotationMoves);
  }
  if (execution.moves.length > 0) {
    sim.applyMoves(execution.moves);
  }

  return {
    sim,
    facelets: sim.getFaceletString(),
    isSolved: sim.isSolved(),
    memo,
    execution
  };
}
