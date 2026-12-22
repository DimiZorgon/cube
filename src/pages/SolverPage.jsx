// src/pages/SolverPage.jsx
// Solveur visuel multi-tailles (2x2 à 5x5) — saisie 3D/2D, validation mathématique,
// résolution en Web Worker (Court / Pédagogique) et restitution 3D pas à pas via SolveReplayPlayer.
import React from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Check, Grid } from '@getpapillon/papicons';
import { BackButton } from '../components/BackButton';
import { SolverCube3D } from '../components/Solver/SolverCube3D';
import { SolverNet2D } from '../components/Solver/SolverNet2D';
import { SolverPalettePanel } from '../components/Solver/SolverPalettePanel';
import { SolveReplayPlayer } from '../components/SmartCube/SolveReplayPlayer';
import { useSettingsStore } from '../store/useSettingsStore';
import { useSolverController } from '../hooks/useSolverController';
import { paths } from '../routes/routeConfig';
import { useSeo } from '../routes/useSeo';

const SIZE_OPTIONS = [2, 3, 4, 5];

export function SolverPage() {
  const { t } = useTranslation();
  useSeo('solver');

  const customColors = useSettingsStore(state => state.colors);
  const {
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
  } = useSolverController(customColors, t);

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

            <SolverPalettePanel
              size={size}
              customColors={customColors}
              countsByColor={countsByColor}
              selectedColor={selectedColor}
              onSelectColor={setSelectedColor}
              onFillSolved={handleFillSolved}
              onScramble={handleScramble}
              onResetBlank={handleResetBlank}
              validation={validation}
              validationAttempted={validationAttempted}
              solveError={solveError}
              isSolving={isSolving}
              onSolve={() => void runSolve(mode)}
            />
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
                onClick={handleEditInput}
                className="min-h-11 px-3 rounded-lg bg-[#252b2e] border border-[#41494c] hover:border-[#9eb5aa] text-xs font-bold text-[#f0f1ed] cursor-pointer"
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
