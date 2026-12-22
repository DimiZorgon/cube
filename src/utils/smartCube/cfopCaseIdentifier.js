// src/utils/smartCube/cfopCaseIdentifier.js
// Identification exacte des cas OLL (57) et PLL (21) CFOP 3x3 depuis un état 54 facettes.
// Invariant aux AUF (U, U2, U') et à la face de croix (U, D, F, B, R, L).

import { CubeStateSimulator, SOLVED_FACELETS } from '../cubeMath.js';
import { invertAlgo } from '../algoParser.js';
import { CFOP_DATA } from '../../data/cfopData.js';
import { isCrossSolved, isF2LSolved, isFaceMonochrome, isOLLSolved } from './solvePhaseDetector.js';
import { isFaceletsSolved } from '../cubeMath.js';

const SIDE_TOP_INDICES = Object.freeze([
  18, 19, 20, // F top row (L -> R)
  9, 10, 11,  // R top row (F -> B)
  45, 46, 47, // B top row (R -> L)
  36, 37, 38  // L top row (B -> F)
]);

const SIDE_CENTER_INDICES = Object.freeze([22, 13, 49, 40]); // F, R, B, L

const CROSS_TO_D_ROTATION = Object.freeze({
  D: null,
  U: 'z2',
  F: "x'",
  B: 'x',
  R: 'z',
  L: "z'"
});

const TWO_LOOK_OLL_ALIASES = Object.freeze({
  '2oll_line': 'foll_45',
  '2oll_l': 'foll_44',
  '2oll_dot': 'foll_2'
});

/**
 * Normalise un identifiant 2-Look OLL (`oll_21..oll_27`, `2oll_*`) vers l'identifiant canonique Full OLL.
 */
export function resolveCanonicalCfopCaseId(caseId) {
  if (typeof caseId !== 'string') return caseId;
  const trimmed = caseId.trim();
  if (TWO_LOOK_OLL_ALIASES[trimmed]) return TWO_LOOK_OLL_ALIASES[trimmed];
  const match = trimmed.match(/^oll_(2[1-7])$/);
  if (match) return `foll_${match[1]}`;
  return trimmed;
}

/**
 * Tourne l'état du cube entier pour placer `crossFace` en D et la dernière couronne en U.
 */
export function orientFaceletsToLastLayerUp(facelets, crossFace = 'D') {
  const f = typeof facelets === 'string' ? facelets : Array.isArray(facelets) ? facelets.join('') : '';
  if (f.length !== 54) return f;
  const rot = CROSS_TO_D_ROTATION[crossFace] ?? null;
  if (!rot) return f;
  const sim = new CubeStateSimulator(f);
  sim.applyMove(rot);
  return sim.getFaceletString();
}

/**
 * Masque binaire 21 caractères représentant l'orientation de la face U + couronne latérale supérieure.
 */
export function computeOllMask(llUpFacelets) {
  const f = typeof llUpFacelets === 'string' ? llUpFacelets : '';
  if (f.length !== 54) return '';
  const uCenter = f[4];
  let mask = '';
  for (let i = 0; i < 9; i++) {
    mask += f[i] === uCenter ? '1' : '0';
  }
  for (const idx of SIDE_TOP_INDICES) {
    mask += f[idx] === uCenter ? '1' : '0';
  }
  return mask;
}

/**
 * Signature PLL 12 caractères invariante aux AUF pré/post et rotations y,
 * tout en distinguant les cas miroirs et cycles inverses (Ua vs Ub, Aa vs Ab, etc.).
 */
export function computePllSignature(llUpFacelets) {
  const f = typeof llUpFacelets === 'string' ? llUpFacelets : '';
  if (f.length !== 54) return '';

  const centerToIdx = new Map();
  for (let i = 0; i < 4; i++) {
    centerToIdx.set(f[SIDE_CENTER_INDICES[i]], i);
  }

  const raw = [];
  for (const idx of SIDE_TOP_INDICES) {
    const mapped = centerToIdx.get(f[idx]);
    if (mapped === undefined) return '';
    raw.push(mapped);
  }

  let best = null;
  for (let shift = 0; shift < 4; shift++) {
    const offset = shift * 3;
    const baseColor = raw[offset];
    let sig = '';
    for (let i = 0; i < 12; i++) {
      const val = (raw[(offset + i) % 12] - baseColor + 4) % 4;
      sig += String(val);
    }
    if (best === null || sig < best) {
      best = sig;
    }
  }
  return best || '';
}

let cachedOllMap = null;
let cachedPllMap = null;

function buildOllLookup() {
  if (cachedOllMap) return cachedOllMap;
  const map = new Map();
  const groups = CFOP_DATA.OLL || [];

  for (const group of groups) {
    for (const c of group.cases || []) {
      const setup = invertAlgo(c.alg, true);
      for (let uTurns = 0; uTurns < 4; uTurns++) {
        const sim = new CubeStateSimulator(SOLVED_FACELETS);
        sim.applyMoves(setup);
        for (let t = 0; t < uTurns; t++) sim.applyMove('U');
        const mask = computeOllMask(sim.getFaceletString());
        if (mask && !map.has(mask)) {
          map.set(mask, c.id);
        }
      }
    }
  }

  cachedOllMap = map;
  return map;
}

function buildPllLookup() {
  if (cachedPllMap) return cachedPllMap;
  const map = new Map();
  const groups = CFOP_DATA.PLL || [];

  for (const group of groups) {
    for (const c of group.cases || []) {
      const setup = invertAlgo(c.alg, true);
      const sim = new CubeStateSimulator(SOLVED_FACELETS);
      sim.applyMoves(setup);
      const sig = computePllSignature(sim.getFaceletString());
      if (sig && !map.has(sig)) {
        map.set(sig, c.id);
      }
    }
  }

  cachedPllMap = map;
  return map;
}

/**
 * Identifie le cas OLL (id `foll_*`) depuis un état 54 facettes.
 * Retourne `null` si F2L n'est pas résolu ou si la face U est déjà monochrome (OLL skip).
 */
export function identifyOllCase(facelets, crossFace = 'D') {
  const f = typeof facelets === 'string' ? facelets : Array.isArray(facelets) ? facelets.join('') : '';
  if (f.length !== 54) return null;
  if (!isF2LSolved(f, crossFace)) return null;

  const oriented = orientFaceletsToLastLayerUp(f, crossFace);
  if (isFaceMonochrome(oriented, 'U')) return null;

  const mask = computeOllMask(oriented);
  return buildOllLookup().get(mask) || null;
}

/**
 * Identifie le cas PLL (id `pll_*`) depuis un état 54 facettes.
 * Retourne `null` si OLL n'est pas résolu ou si le cube est déjà résolu (PLL skip).
 */
export function identifyPllCase(facelets, crossFace = 'D') {
  const f = typeof facelets === 'string' ? facelets : Array.isArray(facelets) ? facelets.join('') : '';
  if (f.length !== 54) return null;
  if (!isOLLSolved(f, crossFace) || isFaceletsSolved(f)) return null;

  const oriented = orientFaceletsToLastLayerUp(f, crossFace);
  const sig = computePllSignature(oriented);
  return buildPllLookup().get(sig) || null;
}

function extractMoveToken(entry) {
  if (typeof entry === 'string') return entry.trim();
  if (Array.isArray(entry)) return String(entry[0] ?? '').trim();
  if (entry && typeof entry === 'object') return String(entry.move ?? '').trim();
  return '';
}

function resolveCrossFaceFromState(facelets, candidateFace) {
  if (candidateFace && candidateFace !== 'auto' && CROSS_TO_D_ROTATION[candidateFace] !== undefined) {
    return candidateFace;
  }
  for (const face of ['U', 'D', 'F', 'B', 'R', 'L']) {
    if (isCrossSolved(facelets, face)) return face;
  }
  return 'D';
}

/**
 * Rejoue le scramble et les mouvements du solve pour identifier les cas OLL et PLL rencontrés.
 */
export function detectSolveCases(scramble, moveTimings = [], splits = {}, crossFace = 'auto') {
  if (!scramble || !Array.isArray(moveTimings) || moveTimings.length === 0) {
    return { ollId: null, pllId: null };
  }

  const sim = new CubeStateSimulator(SOLVED_FACELETS);
  sim.applyMoves(scramble);

  let effectiveCross = crossFace || 'auto';
  let ollId = null;
  let pllId = null;

  const crossEnd = typeof splits?.cross?.endMoveIndex === 'number' ? splits.cross.endMoveIndex : -1;
  const f2lEnd = typeof splits?.f2l?.endMoveIndex === 'number' ? splits.f2l.endMoveIndex : -1;
  const ollEnd = typeof splits?.oll?.endMoveIndex === 'number' ? splits.oll.endMoveIndex : -1;

  // Vérifie l'état initial (croix/F2L déjà résolus en 0 mouvement après le scramble)
  const initialState = sim.getFaceletString();
  if (effectiveCross === 'auto' && isCrossSolved(initialState, 'auto')) {
    effectiveCross = resolveCrossFaceFromState(initialState, 'auto');
  }
  if (effectiveCross !== 'auto') {
    const initOll = identifyOllCase(initialState, effectiveCross);
    if (initOll) ollId = initOll;
    const initPll = identifyPllCase(initialState, effectiveCross);
    if (initPll) pllId = initPll;
  }

  for (let i = 0; i < moveTimings.length; i++) {
    if (ollId !== null && pllId !== null) break;
    const mv = extractMoveToken(moveTimings[i]);
    if (mv) sim.applyMove(mv);
    const state = sim.getFaceletString();

    if (effectiveCross === 'auto' && (i === crossEnd || isCrossSolved(state, 'auto'))) {
      effectiveCross = resolveCrossFaceFromState(state, 'auto');
    }

    const resolvedCross = effectiveCross !== 'auto'
      ? effectiveCross
      : (i >= f2lEnd && f2lEnd >= 0 ? resolveCrossFaceFromState(state, 'auto') : 'auto');

    if (ollId === null && resolvedCross !== 'auto' && (f2lEnd === -1 || i >= f2lEnd)) {
      const candidate = identifyOllCase(state, resolvedCross);
      if (candidate) {
        ollId = candidate;
        effectiveCross = resolvedCross;
      }
    }

    if (pllId === null && resolvedCross !== 'auto' && (ollEnd === -1 || i >= ollEnd)) {
      const candidate = identifyPllCase(state, resolvedCross);
      if (candidate) {
        pllId = candidate;
        effectiveCross = resolvedCross;
      }
    }
  }

  return { ollId, pllId };
}

export function getCfopLookupStats() {
  return {
    ollCount: new Set(buildOllLookup().values()).size,
    pllCount: buildPllLookup().size
  };
}
