// src/components/algos/CfopAlgoStatsBlock.jsx
// Affiche les statistiques Smart-Cube d'un algorithme OLL/PLL 3x3 CFOP,
// en distinguant strictement les temps issus de résolutions complètes (`full_solve`)
// et ceux issus du Quiz Smart-Cube (`quiz`).
import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useAlgoStatsStore } from '../../store/useAlgoStatsStore';
import { computeCaseOriginStats } from '../../utils/storage/algoStatsStorage';
import { resolveCanonicalCfopCaseId } from '../../utils/smartCube/cfopCaseIdentifier';

const EMPTY_LIST = [];

function formatMs(ms) {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) return '--';
  return `${(ms / 1000).toFixed(2)}s`;
}

export function CfopAlgoStatsBlock({ caseId, compact = false }) {
  const { t } = useTranslation();
  const canonicalId = resolveCanonicalCfopCaseId(caseId);
  const attempts = useAlgoStatsStore(state => state.statsByCase[canonicalId] || EMPTY_LIST);

  const stats = useMemo(() => computeCaseOriginStats(attempts), [attempts]);
  const hasFull = stats.full_solve.count > 0;
  const hasQuiz = stats.quiz.count > 0;

  if (compact) {
    if (!hasFull && !hasQuiz) return null;
    return (
      <div className="flex flex-wrap items-center justify-center gap-1.5 w-full mt-1">
        {hasFull && (
          <span
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#202d28] border border-[#385a49] font-mono text-[10px] font-bold text-[#9eb5aa]"
            title={t('algo.stats.fullSolveTitle', 'Stats en résolution complète')}
          >
            <span>{t('algo.stats.fullSolveShort', 'Solve')}</span>
            <span className="text-white">{formatMs(stats.full_solve.avgMs)}</span>
            <span className="opacity-75">({stats.full_solve.count})</span>
          </span>
        )}
        {hasQuiz && (
          <span
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#23303a] border border-[#3b5263] font-mono text-[10px] font-bold text-sky-300"
            title={t('algo.stats.quizTitle', 'Stats en Quiz Smart-Cube')}
          >
            <span>{t('algo.stats.quizShort', 'Quiz')}</span>
            <span className="text-white">{formatMs(stats.quiz.avgMs)}</span>
            <span className="opacity-75">({stats.quiz.count})</span>
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-xl bg-[#1b2023] border border-[#394144] p-3 flex flex-col gap-2.5">
      <div className="text-[11px] font-bold uppercase tracking-wider text-[#9eb5aa]">
        {t('algo.stats.heading', 'Statistiques Smart-Cube')}
      </div>

      {!hasFull && !hasQuiz ? (
        <div className="text-xs text-[#94a3b8] italic py-1">
          {t('algo.stats.empty', 'Aucune donnée Smart-Cube enregistrée pour ce cas.')}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {/* Solve complet */}
          <div className="rounded-lg bg-[#202629] border border-[#385a49]/70 p-2.5 flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-[#9eb5aa] uppercase tracking-wide">
                {t('algo.stats.fullSolveLabel', 'Solve complet')}
              </span>
              <span className="px-1.5 py-0.5 rounded bg-[#252b2e] border border-[#394144] font-mono text-[10px] font-bold text-slate-300">
                {t('algo.stats.occurrences', { count: stats.full_solve.count, defaultValue: `${stats.full_solve.count}×` })}
              </span>
            </div>
            {hasFull ? (
              <div className="grid grid-cols-2 gap-x-3 gap-y-1 font-mono text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-sans text-[10px] text-[#94a3b8]">{t('algo.stats.avg', 'Moy.')}</span>
                  <span className="font-bold text-white">{formatMs(stats.full_solve.avgMs)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="font-sans text-[10px] text-[#94a3b8]">{t('algo.stats.best', 'PB')}</span>
                  <span className="font-bold text-emerald-400">{formatMs(stats.full_solve.bestMs)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="font-sans text-[10px] text-[#94a3b8]">TPS</span>
                  <span className="font-bold text-[#9eb5aa]">{stats.full_solve.avgTps?.toFixed(2) ?? '--'}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="font-sans text-[10px] text-[#94a3b8]">{t('smartCube.analysis.recognition', 'Rec.')}</span>
                  <span className="text-slate-300">{formatMs(stats.full_solve.avgRecognitionMs)}</span>
                </div>
              </div>
            ) : (
              <div className="text-[11px] text-[#64748b] italic">
                {t('algo.stats.noneYet', 'Pas encore détecté')}
              </div>
            )}
          </div>

          {/* Quiz Smart-Cube */}
          <div className="rounded-lg bg-[#202629] border border-[#3b5263]/80 p-2.5 flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-sky-300 uppercase tracking-wide">
                {t('algo.stats.quizLabel', 'Quiz Smart-Cube')}
              </span>
              <span className="px-1.5 py-0.5 rounded bg-[#252b2e] border border-[#394144] font-mono text-[10px] font-bold text-slate-300">
                {t('algo.stats.trials', { count: stats.quiz.count, defaultValue: `${stats.quiz.count} essais` })}
              </span>
            </div>
            {hasQuiz ? (
              <div className="grid grid-cols-2 gap-x-3 gap-y-1 font-mono text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-sans text-[10px] text-[#94a3b8]">{t('algo.stats.avg', 'Moy.')}</span>
                  <span className="font-bold text-white">{formatMs(stats.quiz.avgMs)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="font-sans text-[10px] text-[#94a3b8]">{t('algo.stats.best', 'PB')}</span>
                  <span className="font-bold text-emerald-400">{formatMs(stats.quiz.bestMs)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="font-sans text-[10px] text-[#94a3b8]">TPS</span>
                  <span className="font-bold text-sky-300">{stats.quiz.avgTps?.toFixed(2) ?? '--'}</span>
                </div>
              </div>
            ) : (
              <div className="text-[11px] text-[#64748b] italic">
                {t('algo.stats.noneYetQuiz', 'Aucun essai quiz')}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
