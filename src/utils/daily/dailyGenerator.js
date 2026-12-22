// src/utils/daily/dailyGenerator.js
// Génération 100 % déterministe des 3 défis Daily à partir d'une date locale YYYY-MM-DD.

import { CubeStateSimulator, SOLVED_FACELETS } from '../cubeMath.js';
import { computeMoveMetrics } from '../virtualMoveMetrics.js';
import { solveOptimalCross } from '../smartCube/optimalCrossSolver.js';
import { parseLocalDateKey } from './dailyDate.js';
import { hashDailySeed, createSeededRng } from './dailyPrng.js';

const OUTER_FACES = Object.freeze(['U', 'D', 'R', 'L', 'F', 'B']);
const FACE_AXIS = Object.freeze({
  U: 0,
  D: 0,
  R: 1,
  L: 1,
  F: 2,
  B: 2
});
const MODIFIERS = Object.freeze(['', "'", '2']);
const ALL_OUTER_MOVES = Object.freeze(
  OUTER_FACES.flatMap((face) => MODIFIERS.map((mod) => ({ face, move: `${face}${mod}` })))
);

const SCRAMBLE_LENGTH = 21;
const MAX_CANDIDATE_ATTEMPTS = 2000;
const SOLVED_BFS_MAX_DEPTH = 3;

let cachedSolvedDepthMap = null;

function assertValidDateKey(dateKey) {
  if (!parseLocalDateKey(dateKey)) {
    throw new RangeError(`Invalid calendar dateKey: ${String(dateKey)}`);
  }
}

function generateStandardScrambleMoves(rng, length = SCRAMBLE_LENGTH) {
  const moves = [];
  let prevFace = null;
  let prev2Face = null;
  let prevAxis = -1;

  for (let i = 0; i < length; i += 1) {
    const candidates = OUTER_FACES.filter((face) => {
      if (face === prevFace) return false;
      const axis = FACE_AXIS[face];
      if (axis === prevAxis && face === prev2Face) return false;
      return true;
    });

    const face = candidates[Math.floor(rng() * candidates.length)];
    const mod = MODIFIERS[Math.floor(rng() * MODIFIERS.length)];
    moves.push(`${face}${mod}`);

    prev2Face = prevFace;
    prevFace = face;
    prevAxis = FACE_AXIS[face];
  }

  return moves;
}

function generateAlternatingAxisMoves(rng, length) {
  const moves = [];
  let prevAxis = -1;

  for (let i = 0; i < length; i += 1) {
    const candidates = OUTER_FACES.filter((face) => FACE_AXIS[face] !== prevAxis);
    const face = candidates[Math.floor(rng() * candidates.length)];
    const mod = MODIFIERS[Math.floor(rng() * MODIFIERS.length)];
    moves.push(`${face}${mod}`);
    prevAxis = FACE_AXIS[face];
  }

  return moves;
}

function getSolvedDepthMap() {
  if (cachedSolvedDepthMap) return cachedSolvedDepthMap;

  const distMap = new Map();
  distMap.set(SOLVED_FACELETS, 0);

  let frontier = [{ state: SOLVED_FACELETS, lastFace: null }];

  for (let depth = 1; depth <= SOLVED_BFS_MAX_DEPTH; depth += 1) {
    const nextFrontier = [];
    for (let i = 0; i < frontier.length; i += 1) {
      const { state, lastFace } = frontier[i];
      for (let m = 0; m < ALL_OUTER_MOVES.length; m += 1) {
        const { face, move } = ALL_OUTER_MOVES[m];
        if (face === lastFace) continue;
        const sim = new CubeStateSimulator(state);
        sim.applyMove(move);
        const nextState = sim.getFaceletString();
        if (!distMap.has(nextState)) {
          distMap.set(nextState, depth);
          if (depth < SOLVED_BFS_MAX_DEPTH) {
            nextFrontier.push({ state: nextState, lastFace: face });
          }
        }
      }
    }
    frontier = nextFrontier;
  }

  cachedSolvedDepthMap = distMap;
  return distMap;
}

function hasShorterSolutionHtm(scrambledFacelets, targetMoves) {
  const solvedDist = getSolvedDepthMap();
  const rootDist = solvedDist.get(scrambledFacelets);
  if (rootDist !== undefined && rootDist < targetMoves) {
    return true;
  }

  if (targetMoves <= SOLVED_BFS_MAX_DEPTH) {
    return false;
  }

  const maxScrambledDepth = targetMoves - 4;
  if (maxScrambledDepth <= 0) {
    return false;
  }

  const visited = new Set([scrambledFacelets]);
  let frontier = [{ state: scrambledFacelets, lastFace: null }];

  for (let dScrambled = 1; dScrambled <= maxScrambledDepth; dScrambled += 1) {
    const nextFrontier = [];
    for (let i = 0; i < frontier.length; i += 1) {
      const { state, lastFace } = frontier[i];
      for (let m = 0; m < ALL_OUTER_MOVES.length; m += 1) {
        const { face, move } = ALL_OUTER_MOVES[m];
        if (face === lastFace) continue;
        const sim = new CubeStateSimulator(state);
        sim.applyMove(move);
        const nextState = sim.getFaceletString();
        if (visited.has(nextState)) continue;
        visited.add(nextState);

        const dSolved = solvedDist.get(nextState);
        if (dSolved !== undefined && dSolved + dScrambled < targetMoves) {
          return true;
        }

        if (dScrambled < maxScrambledDepth) {
          nextFrontier.push({ state: nextState, lastFace: face });
        }
      }
    }
    frontier = nextFrontier;
  }

  return false;
}

export function generateDailyScramble(dateKey) {
  assertValidDateKey(dateKey);
  const rng = createSeededRng(hashDailySeed(`cube-daily-v1:${dateKey}:scramble`));
  const moves = generateStandardScrambleMoves(rng, SCRAMBLE_LENGTH);
  return {
    dateKey,
    mode: 'scramble',
    scramble: moves.join(' '),
    moves,
    moveCount: moves.length
  };
}

export function generateDailyCross(dateKey) {
  assertValidDateKey(dateKey);

  for (let attempt = 0; attempt < MAX_CANDIDATE_ATTEMPTS; attempt += 1) {
    const rng = createSeededRng(hashDailySeed(`cube-daily-v1:${dateKey}:cross:${attempt}`));
    const moves = generateStandardScrambleMoves(rng, SCRAMBLE_LENGTH);
    const scramble = moves.join(' ');
    const optimalCross = solveOptimalCross(scramble, 'U');
    if (optimalCross.moveCount >= 3) {
      return {
        dateKey,
        mode: 'cross',
        scramble,
        moves,
        optimalCross
      };
    }
  }

  throw new Error(`Unable to generate Daily Cross challenge for ${dateKey}`);
}

export function generateDailyFewest(dateKey) {
  assertValidDateKey(dateKey);
  const baseRng = createSeededRng(hashDailySeed(`cube-daily-v1:${dateKey}:fewest`));
  const targetMoves = 3 + Math.floor(baseRng() * 4);

  for (let attempt = 0; attempt < MAX_CANDIDATE_ATTEMPTS; attempt += 1) {
    const rng = createSeededRng(hashDailySeed(`cube-daily-v1:${dateKey}:fewest:${attempt}`));
    const moves = generateAlternatingAxisMoves(rng, targetMoves);
    const sim = new CubeStateSimulator(SOLVED_FACELETS);
    sim.applyMoves(moves);

    if (sim.isSolved()) continue;
    if (computeMoveMetrics(moves).htm !== targetMoves) continue;

    const scrambledFacelets = sim.getFaceletString();
    if (hasShorterSolutionHtm(scrambledFacelets, targetMoves)) continue;

    return {
      dateKey,
      mode: 'fewest',
      scramble: moves.join(' '),
      moves,
      targetMoves
    };
  }

  throw new Error(`Unable to generate Daily Fewest challenge for ${dateKey}`);
}

export function generateDailyChallenges(dateKey) {
  assertValidDateKey(dateKey);
  return {
    dateKey,
    scramble: generateDailyScramble(dateKey),
    cross: generateDailyCross(dateKey),
    fewest: generateDailyFewest(dateKey)
  };
}
