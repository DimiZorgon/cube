// src/components/Solver/SolverPalettePanel.jsx
// Panneau latéral de palette de couleurs, validation mathématique et actions du solveur.
import React from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Check, Sparkles, Trash } from '@getpapillon/papicons';
import { FACES, faceCodeToHex } from '../../utils/solver/cubeStateNxN';
import { formatValidationError } from '../../utils/solver/formatValidationError';

export function SolverPalettePanel({
  size,
  customColors,
  countsByColor,
  selectedColor,
  onSelectColor,
  onFillSolved,
  onScramble,
  onResetBlank,
  validation,
  validationAttempted,
  solveError,
  isSolving,
  onSolve
}) {
  const { t } = useTranslation();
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
              onClick={() => onSelectColor(faceCode)}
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
        onClick={() => onSelectColor(null)}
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
          onClick={onFillSolved}
          className="min-h-9 px-2 rounded-lg bg-[#252b2e] border border-[#41494c] hover:border-[#9eb5aa] text-[11px] font-semibold text-[#f0f1ed] cursor-pointer"
        >
          {t('solver.action.prefill', 'Pré-remplir')}
        </button>
        <button
          type="button"
          onClick={onScramble}
          className="min-h-9 px-2 rounded-lg bg-[#252b2e] border border-[#41494c] hover:border-[#9eb5aa] text-[11px] font-semibold text-[#f0f1ed] cursor-pointer"
        >
          {t('solver.action.scramble', 'Mélanger')}
        </button>
        <button
          type="button"
          onClick={onResetBlank}
          className="min-h-9 px-2 rounded-lg bg-[#252b2e] border border-[#41494c] hover:border-rose-400 text-[11px] font-semibold text-rose-200 inline-flex items-center justify-center gap-1 cursor-pointer"
        >
          <Trash size={12} />
          <span>{t('solver.action.reset', 'Reset')}</span>
        </button>
      </div>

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
        onClick={onSolve}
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
  );
}
