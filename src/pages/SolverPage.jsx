// src/pages/SolverPage.jsx
// Solveur visuel multi-tailles (2x2 à 5x5) — saisie 3D/2D, validation mathématique,
// résolution en Web Worker (Court / Pédagogique) et restitution 3D pas à pas via SolveReplayPlayer.
import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  Check,
  Grid,
  Sparkles,
  Trash
} from '@getpapillon/papicons';
import { BackButton } from '../components/BackButton';
import { SolverCube3D } from '../components/Solver/SolverCube3D';
import { SolverNet2D } from '../components/Solver/SolverNet2D';
import { SolveReplayPlayer } from '../components/SmartCube/SolveReplayPlayer';
import { useSettingsStore } from '../store/useSettingsStore';
import {
  FACES,
  createBlankStickers,
  createSolvedStickers,
  applyMovesToStickers,
  generateRandomScrambleForSize,
  faceCodeToHex,
  isFixedCenterIndex,
  stickersToCubies
} from '../utils/solver/cubeStateNxN';
import { validateCubeStickers } from '../utils/solver/cubeValidator';
import { solveCubeAsync, cancelPendingSolverRequests } from '../utils/solver/solverClient';
import { paths } from '../routes/routeConfig';
import { useSeo } from '../routes/useSeo';

const SIZE_OPTIONS = [2, 3, 4, 5];

function formatValidationError(err, t) {
  const code = err?.code;
  const params = err?.params || {};
  switch (code) {
    case 'INCOMPLETE':
      return t('solver.error.incomplete', {
        count: params.missing || 0,
        defaultValue: `Saisie incomplète : ${params.missing || 0} facette(s) non coloriée(s).`
      });
    case 'COLOR_COUNT': {
      const details = (params.wrongColors || [])
        .map(w => `${w.face}: ${w.count}/${w.expected}`)
        .join(', ');
      return t('solver.error.colorCount', {
        expected: params.expected,
        details,
        defaultValue: `Nombre de facettes incorrect (${params.expected} attendues par couleur) : ${details}.`
      });
    }
    case 'INVALID_FIXED_CENTERS':
      return t('solver.error.invalidFixedCenters', 'Centres fixes incohérents avec le schéma de couleurs.');
    case 'INVALID_CORNER':
      return t('solver.error.invalidCorner', {
        slot: params.slot || '',
        defaultValue: `Coin impossible détecté (${params.slot || ''}).`
      });
    case 'DUPLICATE_CORNER':
      return t('solver.error.duplicateCorner', {
        slot: params.slot || '',
        defaultValue: `Coin en double détecté (${params.slot || ''}).`
      });
    case 'CORNER_TWIST':
      return t('solver.error.cornerTwist', 'Parité d’orientation des coins invalide (un coin est vrillé).');
    case 'INVALID_EDGE':
      return t('solver.error.invalidEdge', {
        slot: params.slot || '',
        defaultValue: `Arête impossible détectée (${params.slot || ''}).`
      });
    case 'DUPLICATE_EDGE':
      return t('solver.error.duplicateEdge', {
        slot: params.slot || '',
        defaultValue: `Arête en double détectée (${params.slot || ''}).`
      });
    case 'EDGE_FLIP':
      return t('solver.error.edgeFlip', 'Parité d’orientation des arêtes invalide (une arête est retournée).');
    case 'PERM_PARITY':
      return t('solver.error.permParity', 'Parité de permutation invalide (coins/arêtes incohérents).');
    case 'INVALID_CENTERS':
      return t('solver.error.invalidCenters', 'Répartition des 24 centres 4×4 invalide (4 par couleur attendus).');
    case 'INVALID_X_CENTERS':
      return t('solver.error.invalidXCenters', 'Répartition des centres-X 5×5 invalide (4 par couleur attendus).');
    case 'INVALID_T_CENTERS':
      return t('solver.error.invalidTCenters', 'Répartition des centres-T 5×5 invalide (4 par couleur attendus).');
    case 'INVALID_WINGS':
      return t('solver.error.invalidWings', 'Ailes (arêtes latérales) incohérentes ou dupliquées.');
    default:
      return t('solver.error.generic', 'État du cube invalide.');
  }
}

export function SolverPage() {
  const { t } = useTranslation();
  useSeo('solver');

  const customColors = useSettingsStore(state => state.colors);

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

  const handleSizeChange = (nextSize) => {
    if (nextSize === size) return;
    reqIdRef.current += 1;
    cancelPendingSolverRequests?.();
    setSize(nextSize);
    setStickers(createBlankStickers(nextSize));
    setSolution(null);
    setSolveError(null);
    setValidationAttempted(false);
    setIsSolving(false);
  };

  const handlePaintSticker = useCallback((idx) => {
    if (isFixedCenterIndex(size, idx)) return;
    cancelPendingSolverRequests?.();
    setStickers((prev) => {
      if (prev[idx] === selectedColor) return prev;
      const next = prev.slice();
      next[idx] = selectedColor;
      return next;
    });
    setSolution(null);
    setSolveError(null);
  }, [selectedColor, size]);

  const handleFillSolved = () => {
    reqIdRef.current += 1;
    cancelPendingSolverRequests?.();
    setStickers(createSolvedStickers(size));
    setSolution(null);
    setSolveError(null);
    setValidationAttempted(false);
    setIsSolving(false);
  };

  const handleResetBlank = () => {
    reqIdRef.current += 1;
    cancelPendingSolverRequests?.();
    setStickers(createBlankStickers(size));
    setSolution(null);
    setSolveError(null);
    setValidationAttempted(false);
    setIsSolving(false);
  };

  const handleScramble = () => {
    reqIdRef.current += 1;
    cancelPendingSolverRequests?.();
    const scramble = generateRandomScrambleForSize(size);
    const next = applyMovesToStickers(createSolvedStickers(size), size, scramble);
    setStickers(next);
    setSolution(null);
    setSolveError(null);
    setValidationAttempted(false);
    setIsSolving(false);
  };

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

  const handleModeChange = (nextMode) => {
    if (nextMode === mode) return;
    setMode(nextMode);
    if (solution || isSolving) {
      reqIdRef.current += 1;
      cancelPendingSolverRequests?.();
      void runSolve(nextMode);
    }
  };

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

  const expectedPerColor = size * size;
  const faceLabels = {
    U: t('solver.color.U', 'Blanc (U)'),
    R: t('solver.color.R', 'Rouge (R)'),
    F: t('solver.color.F', 'Vert (F)'),
    D: t('solver.color.D', 'Jaune (D)'),
    L: t('solver.color.L', 'Orange (L)'),
    B: t('solver.color.B', 'Bleu (B)')
  };

  return (
    <div className="min-h-[100dvh] w-full bg-[#1b2023] text-[#f0f1ed] flex flex-col">
      <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-2 px-3 sm:px-6 min-h-14 py-2 bg-[#202629] border-b border-[#394144]">
        <div className="flex items-center gap-2.5 min-w-0">
          <BackButton to={paths.home()} label={t('common.backHome', 'Accueil')} compactOnMobile />
          <h1 className="text-sm sm:text-base font-extrabold text-white truncate">
            {t('app.solver.title', 'Solveur 3D')}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div
            className="inline-flex rounded-lg border border-[#41494c] bg-[#252b2e] overflow-hidden text-xs font-bold"
            role="group"
            aria-label={t('app.solver.sizeSelector', 'Sélectionner la taille du cube')}
          >
            {SIZE_OPTIONS.map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => handleSizeChange(sz)}
                aria-pressed={size === sz}
                className={`min-h-9 px-2.5 sm:px-3 cursor-pointer border-l first:border-l-0 border-[#41494c] ${
                  size === sz
                    ? 'bg-[#9eb5aa] text-[#1b2023]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {sz}×{sz}
              </button>
            ))}
          </div>

          <div
            className="inline-flex rounded-lg border border-[#41494c] bg-[#252b2e] overflow-hidden text-xs font-bold"
            role="group"
            aria-label={t('solver.modeLabel', 'Mode de résolution')}
          >
            <button
              type="button"
              onClick={() => handleModeChange('short')}
              aria-pressed={mode === 'short'}
              className={`min-h-9 px-2.5 sm:px-3 cursor-pointer ${
                mode === 'short'
                  ? 'bg-[#9eb5aa] text-[#1b2023]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {t('solver.mode.short', 'Courte')}
            </button>
            <button
              type="button"
              onClick={() => handleModeChange('pedagogical')}
              aria-pressed={mode === 'pedagogical'}
              className={`min-h-9 px-2.5 sm:px-3 border-l border-[#41494c] cursor-pointer ${
                mode === 'pedagogical'
                  ? 'bg-[#9eb5aa] text-[#1b2023]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {t('solver.mode.pedagogical', 'Pédagogique')}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto p-3 sm:p-5 flex flex-col gap-3">
        {!solution ? (
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-4 items-start">
            {/* Zone interactive 3D / patron 2D */}
            <section className="flex flex-col gap-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-[#94a3b8]">
                  {size === 3 || size === 5
                    ? t('solver.hint.fixedCenters', 'Les 6 centres fixes sont verrouillés. Cliquez ou touchez chaque facette à colorier.')
                    : t('solver.hint.freeCube', 'Cliquez ou touchez chaque facette à colorier. Glissez pour tourner le cube.')}
                </p>

                <div className="inline-flex rounded-lg border border-[#41494c] bg-[#252b2e] overflow-hidden text-xs font-bold shrink-0">
                  <button
                    type="button"
                    onClick={() => setViewMode('3d')}
                    aria-pressed={viewMode === '3d'}
                    className={`min-h-8 px-2.5 cursor-pointer ${
                      viewMode === '3d' ? 'bg-[#303a37] text-white' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    3D
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('2d')}
                    aria-pressed={viewMode === '2d'}
                    className={`min-h-8 px-2.5 border-l border-[#41494c] inline-flex items-center gap-1 cursor-pointer ${
                      viewMode === '2d' ? 'bg-[#303a37] text-white' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Grid size={13} />
                    <span>{t('solver.view2d', 'Patron 2D')}</span>
                  </button>
                </div>
              </div>

              {viewMode === '3d' ? (
                <SolverCube3D
                  size={size}
                  stickers={stickers}
                  onPaintSticker={handlePaintSticker}
                />
              ) : (
                <SolverNet2D
                  size={size}
                  stickers={stickers}
                  onPaintSticker={handlePaintSticker}
                />
              )}
            </section>

            {/* Panneau palette + validation + actions */}
            <aside className="rounded-xl bg-[#202629] border border-[#394144] p-4 flex flex-col gap-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-[#9eb5aa]">
                  {t('solver.paletteTitle', 'Palette de couleurs')}
                </span>
                <span className="font-mono text-[11px] text-[#94a3b8]">
                  {expectedPerColor} / {t('solver.perColor', 'couleur')}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {FACES.map((faceCode, idx) => {
                  const hex = faceCodeToHex(faceCode, customColors);
                  const count = countsByColor[faceCode];
                  const isOk = count === expectedPerColor;
                  const isOver = count > expectedPerColor;
                  const active = selectedColor === faceCode;
                  return (
                    <button
                      key={faceCode}
                      type="button"
                      onClick={() => setSelectedColor(faceCode)}
                      aria-pressed={active}
                      className={`min-h-11 px-2.5 py-2 rounded-lg border flex items-center justify-between gap-2 text-left cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#303a37] border-[#9eb5aa] text-white'
                          : 'bg-[#252b2e] border-[#394144] text-slate-200 hover:border-[#9eb5aa]'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-5 h-5 rounded border border-black/40 shrink-0"
                          style={{ backgroundColor: hex }}
                        />
                        <span className="text-xs font-semibold truncate">
                          <span className="sr-only">{idx + 1}: </span>
                          {faceLabels[faceCode]}
                        </span>
                      </span>
                      <span
                        className={`font-mono text-[11px] font-bold shrink-0 ${
                          isOver
                            ? 'text-rose-300'
                            : isOk
                            ? 'text-emerald-300'
                            : 'text-[#94a3b8]'
                        }`}
                      >
                        {count}/{expectedPerColor}
                      </span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setSelectedColor(null)}
                aria-pressed={selectedColor === null}
                className={`min-h-10 px-3 rounded-lg border flex items-center justify-center gap-2 text-xs font-bold cursor-pointer ${
                  selectedColor === null
                    ? 'bg-[#303a37] border-[#9eb5aa] text-white'
                    : 'bg-[#252b2e] border-[#394144] text-slate-300 hover:border-[#9eb5aa]'
                }`}
              >
                <span className="w-4 h-4 rounded bg-[#181c20] border border-[#525866]" />
                <span>{t('solver.eraser', 'Gomme (Noir)')}</span>
              </button>

              <div className="grid grid-cols-3 gap-1.5 pt-1 border-t border-[#394144]/70">
                <button
                  type="button"
                  onClick={handleFillSolved}
                  className="min-h-9 px-2 rounded-lg bg-[#252b2e] border border-[#41494c] hover:border-[#9eb5aa] text-[11px] font-semibold text-[#f0f1ed] cursor-pointer"
                >
                  {t('solver.action.prefill', 'Pré-remplir')}
                </button>
                <button
                  type="button"
                  onClick={handleScramble}
                  className="min-h-9 px-2 rounded-lg bg-[#252b2e] border border-[#41494c] hover:border-[#9eb5aa] text-[11px] font-semibold text-[#f0f1ed] cursor-pointer"
                >
                  {t('solver.action.scramble', 'Mélanger')}
                </button>
                <button
                  type="button"
                  onClick={handleResetBlank}
                  className="min-h-9 px-2 rounded-lg bg-[#252b2e] border border-[#41494c] hover:border-rose-400 text-[11px] font-semibold text-rose-200 inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Trash size={12} />
                  <span>{t('solver.action.reset', 'Reset')}</span>
                </button>
              </div>

              {/* Validation mathématique */}
              {validation.valid ? (
                <div
                  role="status"
                  className="rounded-lg border border-emerald-700/60 bg-emerald-950/40 px-3 py-2 text-xs text-emerald-200 flex items-center gap-2"
                >
                  <Check size={15} className="shrink-0" />
                  <span>{t('solver.validation.valid', 'État valide et résoluble.')}</span>
                </div>
              ) : (validationAttempted || validation.details?.missingCount === 0) ? (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-700/60 bg-rose-950/50 px-3 py-2 text-xs text-rose-200 flex flex-col gap-1"
                >
                  {validation.errors.map((err, idx) => (
                    <div key={`${err.code}-${idx}`} className="flex items-start gap-2">
                      <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                      <span>{formatValidationError(err, t)}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-lg border border-[#394144] bg-[#1b2023] px-3 py-2 text-xs text-[#94a3b8]">
                  {t('solver.error.incomplete', {
                    count: validation.details?.missingCount || 0,
                    defaultValue: `${validation.details?.missingCount || 0} facette(s) restante(s) à colorier.`
                  })}
                </div>
              )}

              {solveError && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-700/60 bg-rose-950/50 px-3 py-2 text-xs text-rose-200 flex items-start gap-2"
                >
                  <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                  <span>{solveError}</span>
                </div>
              )}

              <button
                type="button"
                disabled={isSolving}
                aria-busy={isSolving}
                onClick={() => void runSolve(mode)}
                className="min-h-11 rounded-lg bg-[#9eb5aa] hover:bg-[#b9c9bf] disabled:opacity-50 text-[#1b2023] text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Sparkles size={16} />
                <span>
                  {isSolving
                    ? t('solver.action.solving', 'Calcul en cours…')
                    : t('solver.action.solve', 'Résoudre')}
                </span>
              </button>
            </aside>
          </div>
        ) : (
          <section className="flex flex-col gap-3">
            <div className="rounded-xl bg-[#202629] border border-[#394144] p-3 sm:p-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-1 rounded-full bg-[#252b2e] border border-[#41494c] font-mono text-xs font-bold text-[#9eb5aa]">
                  {size}×{size}
                </span>
                <span className="px-2.5 py-1 rounded-full bg-[#252b2e] border border-[#41494c] text-xs font-bold text-white">
                  {solution.mode === 'short'
                    ? t('solver.mode.shortLabel', 'Solution courte')
                    : t('solver.mode.pedagogicalLabel', 'Mode pédagogique')}
                </span>
                <span className="px-2.5 py-1 rounded-full bg-[#202d28] border border-[#385a49] font-mono text-xs font-bold text-emerald-300">
                  {solution.totalMoves} {t('solver.movesUnit', 'coups')}
                </span>
                <span className="font-mono text-xs text-[#94a3b8]">
                  {solution.durationMs} ms
                </span>
              </div>

              <button
                type="button"
                onClick={() => {
                  reqIdRef.current += 1;
                  setIsSolving(false);
                  setSolution(null);
                }}
                className="min-h-9 px-3 rounded-lg bg-[#252b2e] border border-[#41494c] hover:border-[#9eb5aa] text-xs font-bold text-[#f0f1ed] cursor-pointer"
              >
                {t('solver.action.editInput', 'Modifier la saisie')}
              </button>
            </div>

            {solveError && (
              <div
                role="alert"
                className="rounded-lg border border-rose-700/60 bg-rose-950/50 px-3 py-2 text-xs text-rose-200 flex items-center gap-2"
              >
                <AlertTriangle size={14} />
                <span>{solveError}</span>
              </div>
            )}

            {isSolving ? (
              <div className="rounded-xl bg-[#202629] border border-[#394144] p-8 text-center text-sm text-[#94a3b8]">
                {t('solver.action.solving', 'Calcul en cours…')}
              </div>
            ) : solution.totalMoves === 0 ? (
              <div className="rounded-xl bg-[#202629] border border-[#385a49] p-8 flex flex-col items-center gap-2 text-center">
                <Check size={28} className="text-emerald-300" />
                <div className="text-base font-bold text-white">
                  {t('solver.alreadySolvedTitle', 'Ce cube est déjà résolu !')}
                </div>
                <div className="text-xs text-[#94a3b8]">
                  {t('solver.alreadySolvedDesc', 'Aucun mouvement nécessaire.')}
                </div>
              </div>
            ) : replayPayload ? (
              <SolveReplayPlayer
                solve={replayPayload.solve}
                size={size}
                initialCubiesOverride={replayPayload.initialCubies}
                customSegments={replayPayload.customSegments}
                flipZ2={false}
                showTimingModeToggle={false}
                layout="split"
                enableKeyboardShortcuts={true}
                reconstructionTitle={t('solver.stagesTitle', 'Étapes de résolution')}
              />
            ) : null}
          </section>
        )}
      </main>
    </div>
  );
}

export default SolverPage;
