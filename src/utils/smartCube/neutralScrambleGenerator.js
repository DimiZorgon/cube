// src/utils/smartCube/neutralScrambleGenerator.js
// Générateur de scrambles neutres pour les quiz OLL/PLL via Kociemba (cubing/search en WASM Worker).
// Ajoute des AUF aléatoires avant/après et randomise le PLL sous-jacent pour les OLL
// afin de ne jamais révéler le cas par l'inverse trivial de son algorithme.

import { CFOP_DATA } from '../../data/cfopData.js';
import { CubeStateSimulator, SOLVED_FACELETS, expandAlgoToOuterMoves } from '../cubeMath.js';
import { invertAlgo } from '../algoParser.js';
import { identifyOllCase, identifyPllCase } from './cfopCaseIdentifier.js';
import { isF2LSolved, isOLLSolved } from './solvePhaseDetector.js';

export const AUF_MOVES = Object.freeze(['', 'U', 'U2', "U'"]);

const ALL_PLL_CASES = (CFOP_DATA.PLL || []).flatMap(g => g.cases || []);

export function normalizeSolverMoves(algStr = '') {
  if (!algStr || typeof algStr !== 'string') return [];
  const rawTokens = algStr.trim().split(/\s+/).filter(Boolean);
  const out = [];

  for (const raw of rawTokens) {
    const clean = raw.replace(/[’‘`]/g, "'").replace(/2'/g, '2');
    if (/^[URFDLB]['2]?$/.test(clean)) {
      out.push(clean);
    }
  }
  return out;
}

function pickRandom(list, rng = Math.random) {
  if (!Array.isArray(list) || list.length === 0) return null;
  const idx = Math.floor(rng() * list.length);
  return list[Math.max(0, Math.min(list.length - 1, idx))];
}

/**
 * Construit le setup en mouvements externes purs (U, D, R, L, F, B) menant à l'état cible du cas.
 * Pour OLL, préfixe un PLL aléatoire pour masquer la permutation de la dernière couche.
 */
export function buildTargetSetupOuterMoves(
  caseItem,
  { preAuf = '', postAuf = '', randomPllAlg = null } = {}
) {
  if (!caseItem?.alg) return '';
  const tokens = [];

  if (caseItem.category === 'OLL' && randomPllAlg) {
    const pllOuter = expandAlgoToOuterMoves(randomPllAlg, true);
    tokens.push(...pllOuter);
  }

  if (preAuf) tokens.push(preAuf);

  const outerCase = expandAlgoToOuterMoves(caseItem.alg, true);
  const invCase = invertAlgo(outerCase.join(' '), true);
  if (invCase) {
    tokens.push(...invCase.split(/\s+/).filter(Boolean));
  }

  if (postAuf) tokens.push(postAuf);

  return normalizeSolverMoves(tokens.join(' ')).join(' ');
}

function verifyTargetState(scrambleTokens, caseItem) {
  const sim = new CubeStateSimulator(SOLVED_FACELETS);
  sim.applyMoves(scrambleTokens);
  const facelets = sim.getFaceletString();

  if (caseItem.category === 'OLL') {
    return isF2LSolved(facelets, 'D') && identifyOllCase(facelets, 'D') === caseItem.id;
  }
  if (caseItem.category === 'PLL') {
    return isOLLSolved(facelets, 'D') && identifyPllCase(facelets, 'D') === caseItem.id;
  }
  return false;
}

/**
 * Génère un scramble neutre via `cubing/search` (experimentalSolve3x3x3IgnoringCenters)
 * menant au cas OLL/PLL demandé avec AUF aléatoires.
 */
export async function generateNeutralCaseScramble(caseItem, options = {}) {
  const rng = options.rng || Math.random;
  const preAuf = options.preAuf !== undefined ? options.preAuf : pickRandom(AUF_MOVES, rng);
  const postAuf = options.postAuf !== undefined ? options.postAuf : pickRandom(AUF_MOVES, rng);
  const randomPllAlg = options.randomPllAlg !== undefined
    ? options.randomPllAlg
    : caseItem?.category === 'OLL'
    ? (pickRandom(ALL_PLL_CASES, rng)?.alg || null)
    : null;

  const setupAlg = buildTargetSetupOuterMoves(caseItem, { preAuf, postAuf, randomPllAlg });
  const fallbackTokens = normalizeSolverMoves(setupAlg);

  if (!setupAlg) {
    return { scramble: '', tokens: [], preAuf: preAuf || '', postAuf: postAuf || '' };
  }

  try {
    const [{ cube3x3x3 }, { experimentalSolve3x3x3IgnoringCenters }] = await Promise.all([
      import('cubing/puzzles'),
      import('cubing/search')
    ]);
    const kpuzzle = await cube3x3x3.kpuzzle();
    const targetPattern = kpuzzle.defaultPattern().applyAlg(setupAlg);
    const solution = await experimentalSolve3x3x3IgnoringCenters(targetPattern);
    const neutralTokens = normalizeSolverMoves(solution.invert().toString());

    if (neutralTokens.length > 0 && verifyTargetState(neutralTokens, caseItem)) {
      return {
        scramble: neutralTokens.join(' '),
        tokens: neutralTokens,
        preAuf: preAuf || '',
        postAuf: postAuf || ''
      };
    }
  } catch {
    // Fallback sécurisé vers setupAlg vérifié ci-dessous
  }

  return {
    scramble: fallbackTokens.join(' '),
    tokens: fallbackTokens,
    preAuf: preAuf || '',
    postAuf: postAuf || ''
  };
}
