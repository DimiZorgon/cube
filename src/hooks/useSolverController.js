// src/hooks/useSolverController.js
// Gestion d'état, validation, raccourcis clavier et cycle de vie des requêtes solveur.
import { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import {
  FACES,
  createBlankStickers,
  createSolvedStickers,
  applyMovesToStickers,
  generateRandomScrambleForSize,
  isFixedCenterIndex,
  stickersToCubies
} from '../utils/solver/cubeStateNxN';
import { validateCubeStickers } from '../utils/solver/cubeValidator';
import { solveCubeAsync, cancelPendingSolverRequests } from '../utils/solver/solverClient';

export function useSolverController(customColors, t) {
  const [size, setSize] = useState(3);
  const [mode, setMode] = useState('short'); // 'short' | 'pedagogical'
  const [viewMode, setViewMode] = useState('3d'); // '3d' | '2d'
  const [selectedColor, setSelectedColor] = useState('U'); // 'U'|'R'|'F'|'D'|'L'|'B'|null
  const [stickers, setStickers] = useState(() => createBlankStickers(3));

  const [isSolving, setIsSolving] = useState(false);
  const [solveError, setSolveError] = useState(null);
  const [validationAttempted, setValidationAttempted] = useState(false);
  const [solution, setSolution] = useState(null);
  const reqIdRef = useRef(0);

  const validation = useMemo(
    () => validateCubeStickers(size, stickers),
    [size, stickers]
  );

  const countsByColor = useMemo(() => {
    const out = { U: 0, R: 0, F: 0, D: 0, L: 0, B: 0 };
    for (const ch of stickers) {
      if (ch && out[ch] !== undefined) out[ch] += 1;
    }
    return out;
  }, [stickers]);

  const handleSizeChange = useCallback((nextSize) => {
    if (nextSize === size) return;
    reqIdRef.current += 1;
    cancelPendingSolverRequests?.();
    setSize(nextSize);
    setStickers(createBlankStickers(nextSize));
    setSolution(null);
    setSolveError(null);
    setValidationAttempted(false);
    setIsSolving(false);
  }, [size]);

  const handlePaintSticker = useCallback((idx) => {
    if (isFixedCenterIndex(size, idx)) return;
    reqIdRef.current += 1;
    cancelPendingSolverRequests?.();
    setIsSolving(false);
    setStickers((prev) => {
      if (prev[idx] === selectedColor) return prev;
      const next = prev.slice();
      next[idx] = selectedColor;
      return next;
    });
    setSolution(null);
    setSolveError(null);
  }, [selectedColor, size]);

  const handleFillSolved = useCallback(() => {
    reqIdRef.current += 1;
    cancelPendingSolverRequests?.();
    setStickers(createSolvedStickers(size));
    setSolution(null);
    setSolveError(null);
    setValidationAttempted(false);
    setIsSolving(false);
  }, [size]);

  const handleResetBlank = useCallback(() => {
    reqIdRef.current += 1;
    cancelPendingSolverRequests?.();
    setStickers(createBlankStickers(size));
    setSolution(null);
    setSolveError(null);
    setValidationAttempted(false);
    setIsSolving(false);
  }, [size]);

  const handleScramble = useCallback(() => {
    reqIdRef.current += 1;
    cancelPendingSolverRequests?.();
    const scramble = generateRandomScrambleForSize(size);
    const next = applyMovesToStickers(createSolvedStickers(size), size, scramble);
    setStickers(next);
    setSolution(null);
    setSolveError(null);
    setValidationAttempted(false);
    setIsSolving(false);
  }, [size]);

  const runSolve = useCallback(async (targetMode = mode) => {
    setValidationAttempted(true);
    setSolveError(null);

    const check = validateCubeStickers(size, stickers);
    if (!check.valid) return;

    const reqId = ++reqIdRef.current;
    setIsSolving(true);

    try {
      const result = await solveCubeAsync({ size, mode: targetMode, stickers });
      if (reqId !== reqIdRef.current) return;
      setSolution(result);
    } catch (err) {
      if (reqId !== reqIdRef.current || err?.cancelled) return;
      setSolution(null);
      setSolveError(err?.message || t('solver.error.solveFailed', 'Impossible de calculer la solution.'));
    } finally {
      if (reqId === reqIdRef.current) {
        setIsSolving(false);
      }
    }
  }, [mode, size, stickers, t]);

  const handleModeChange = useCallback((nextMode) => {
    if (nextMode === mode) return;
    setMode(nextMode);
    if (solution || isSolving) {
      reqIdRef.current += 1;
      cancelPendingSolverRequests?.();
      void runSolve(nextMode);
    }
  }, [isSolving, mode, runSolve, solution]);

  const handleEditInput = useCallback(() => {
    reqIdRef.current += 1;
    cancelPendingSolverRequests?.();
    setIsSolving(false);
    setSolution(null);
  }, []);

  // Annulation propre des calculs worker/WASM au démontage
  useEffect(() => () => {
    reqIdRef.current += 1;
    cancelPendingSolverRequests?.();
  }, []);

  // Raccourcis clavier 1-6 (couleurs), 0 (gomme) en vue saisie
  useEffect(() => {
    if (solution) return undefined;
    const onKeyDown = (e) => {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return;
      if (e.key === '0') {
        setSelectedColor(null);
      } else {
        const idx = parseInt(e.key, 10);
        if (idx >= 1 && idx <= 6) {
          setSelectedColor(FACES[idx - 1]);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [solution]);

  const replayPayload = useMemo(() => {
    if (!solution) return null;
    const customSegments = solution.stages.map((s) => ({
      key: s.key,
      label: t(s.labelKey, { defaultValue: s.label }),
      phase: s.phase,
      moves: s.moves
    }));
    return {
      solve: {
        id: `solver-${size}-${solution.mode}-${solution.totalMoves}`,
        moves: solution.allMoves.join(' '),
        elapsedMs: solution.allMoves.length * 350,
        moveTimings: solution.allMoves.map((mv, idx) => ({
          move: mv,
          relMs: idx * 350,
          stepTime: 350
        }))
      },
      initialCubies: stickersToCubies(size, stickers, customColors),
      customSegments
    };
  }, [customColors, size, solution, stickers, t]);

  return {
    size,
    mode,
    viewMode,
    setViewMode,
    selectedColor,
    setSelectedColor,
    stickers,
    isSolving,
    solveError,
    validationAttempted,
    solution,
    validation,
    countsByColor,
    replayPayload,
    handleSizeChange,
    handlePaintSticker,
    handleFillSolved,
    handleResetBlank,
    handleScramble,
    handleModeChange,
    handleEditInput,
    runSolve
  };
}
