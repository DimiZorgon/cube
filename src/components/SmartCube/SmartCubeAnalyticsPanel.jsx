// src/components/SmartCube/SmartCubeAnalyticsPanel.jsx
// Panneau réutilisable d'historique, détails de résolution, statistiques, tendances,
// distribution et Export/Import Smart-Cube JSON/Gzip/CSV/csTimer.
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import {
  Sparkles,
  Clock,
  ArrowDownBox,
  ArrowUpBox,
  Play,
  Link as LinkIcon,
  Check
} from '@getpapillon/papicons';
import { BackButton } from '../BackButton';
import { SmartCubePbModal } from './SmartCubePbModal';
import { SmartCubeEvolutionChart } from './SmartCubeEvolutionChart';
import { F2LBreakdownView } from './F2LBreakdownView';
import {
  useSmartCubeStore
} from '../../store/useSmartCubeStore';
import {
  getSolveElapsedMs,
  getSolveTimestamp,
  getSolveMoveCount,
  getSolveTps,
  getSolvePauses,
  computeSolveFluency,
  isSolveDnf,
  buildSolveAnalysis
} from '../../utils/smartCube/solveMetrics';
import {
  calculateSessionStats,
  calculateWcaAo50,
  calculateWcaAo100,
  getEffectiveTime
} from '../../utils/smartCube/wcaStats';
import { computeRollingAverage } from '../../utils/smartCube/chartStats';
import {
  buildFullJsonExport,
  buildCsvExport,
  buildCsTimerExport,
  downloadBlobFile,
  compressJsonToGzip,
  isGzipSupported
} from '../../utils/smartCube/solveExport';
import { buildReplayShareUrl } from '../../utils/smartCube/replayCodec';
import { paths } from '../../routes/routeConfig';

const PHASE_BAR_COLORS = {
  cross: 'bg-sky-600',
  f2l: 'bg-[#385a49]',
  oll: 'bg-amber-600',
  pll: 'bg-violet-600'
};

const PHASE_BADGE_STYLES = {
  cross: 'border-[#41494c] bg-[#252b2e] text-sky-300',
  f2l: 'border-[#41494c] bg-[#252b2e] text-[#9eb5aa]',
  oll: 'border-[#41494c] bg-[#252b2e] text-amber-300',
  pll: 'border-[#41494c] bg-[#252b2e] text-violet-300'
};

function getMoveBadgeStyle(face) {
  switch (face) {
    case 'U': return 'bg-slate-100/15 text-slate-100 border-slate-400/50';
    case 'D': return 'bg-yellow-500/15 text-yellow-300 border-yellow-500/50';
    case 'F': return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/50';
    case 'B': return 'bg-blue-500/15 text-blue-300 border-blue-500/50';
    case 'R': return 'bg-rose-500/15 text-rose-300 border-rose-500/50';
    case 'L': return 'bg-orange-500/15 text-orange-300 border-orange-500/50';
    default:  return 'bg-slate-800 text-slate-200 border-slate-600';
  }
}

function formatSolveTime(ms, penalty = 'none') {
  if (penalty === 'dnf') return 'DNF';
  if (typeof ms !== 'number' || isNaN(ms) || ms < 0) return '--';
  const effectiveMs = penalty === '+2' ? ms + 2000 : ms;
  const totalSeconds = effectiveMs / 1000;
  if (totalSeconds < 60) {
    const formatted = totalSeconds.toFixed(2);
    return penalty === '+2' ? `${formatted}+` : formatted;
  }
  const minutes = Math.floor(totalSeconds / 60);
  const remainingSecs = (totalSeconds % 60).toFixed(2).padStart(5, '0');
  const formatted = `${minutes}:${remainingSecs}`;
  return penalty === '+2' ? `${formatted}+` : formatted;
}

function formatSplitSeconds(ms) {
  if (typeof ms !== 'number' || isNaN(ms) || ms < 0) return '--';
  return `${(ms / 1000).toFixed(2)}s`;
}

function TrashIcon({ className = 'w-3.5 h-3.5', ...props }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      {...props}
    >
      <path d="M3 6h18" />
      <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
      <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
    </svg>
  );
}

export function SmartCubeAnalyticsPanel({
  mode = 'page', // 'page' | 'modal'
  initialSelectedSolveId = null,
  onClose = null,
  fallbackMoveHistory = [],
  fallbackScramble = ''
}) {
  const { t, i18n } = useTranslation();
  const importInputRef = useRef(null);

  const sessionSolves = useSmartCubeStore(state => state.sessionSolves);
  const deleteSolve = useSmartCubeStore(state => state.deleteSolve);
  const clearSessionSolves = useSmartCubeStore(state => state.clearSessionSolves);
  const updateSolvePenalty = useSmartCubeStore(state => state.updateSolvePenalty);
  const importSolvesJson = useSmartCubeStore(state => state.importSolvesJson);

  const [historyTab, setHistoryTab] = useState('list'); // 'list' | 'stats' | 'trends' | 'distribution'
  const [statsPeriod, setStatsPeriod] = useState('total'); // 'day' | 'week' | 'month' | 'total'
  const [distRange, setDistRange] = useState(50); // 50 | 100 | 200 | 'all'
  const [selectedSolveId, setSelectedSolveId] = useState(initialSelectedSolveId);
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);
  const [isPbModalOpen, setIsPbModalOpen] = useState(false);
  const [importStatus, setImportStatus] = useState(null);
  const [isCopied, setIsCopied] = useState(false);
  const [isShareCopied, setIsShareCopied] = useState(false);
  const [referenceNowMs, setReferenceNowMs] = useState(() => Date.now());

  useEffect(() => {
    setReferenceNowMs(Date.now());
  }, [sessionSolves.length, statsPeriod]);

  const sessionStats = useMemo(() => calculateSessionStats(sessionSolves), [sessionSolves]);

  const { bestSolveIndex, worstSolveIndex } = useMemo(() => {
    if (!sessionSolves || sessionSolves.length < 1) {
      return { bestSolveIndex: -1, worstSolveIndex: -1 };
    }
    let minTime = Infinity;
    let maxTime = -Infinity;
    let bestIdx = -1;
    let worstIdx = -1;
    sessionSolves.forEach((s, idx) => {
      if (isSolveDnf(s)) return;
      const eff = getEffectiveTime(s);
      if (typeof eff === 'number' && !isNaN(eff)) {
        if (eff < minTime) { minTime = eff; bestIdx = idx; }
        if (eff > maxTime) { maxTime = eff; worstIdx = idx; }
      }
    });
    if (!isFinite(minTime) || minTime === Infinity) {
      return { bestSolveIndex: -1, worstSolveIndex: -1 };
    }
    return {
      bestSolveIndex: bestIdx,
      worstSolveIndex: (minTime !== maxTime && sessionSolves.length > 1) ? worstIdx : -1
    };
  }, [sessionSolves]);

  const pbSolve = useMemo(
    () => (bestSolveIndex === -1 || !sessionSolves ? null : sessionSolves[bestSolveIndex] || null),
    [sessionSolves, bestSolveIndex]
  );

  const rollingAo5List = useMemo(() => computeRollingAverage(sessionSolves || [], 5), [sessionSolves]);
  const rollingAo12List = useMemo(() => computeRollingAverage(sessionSolves || [], 12), [sessionSolves]);

  const periodStats = useMemo(() => {
    const allSolves = Array.isArray(sessionSolves) ? sessionSolves : [];
    const nowMs = referenceNowMs;
    const startOfToday = new Date(nowMs);
    startOfToday.setHours(0, 0, 0, 0);
    const todayMs = startOfToday.getTime();
    const weekCutoffMs = nowMs - 7 * 24 * 60 * 60 * 1000;
    const monthCutoffMs = nowMs - 30 * 24 * 60 * 60 * 1000;

    let cutoffMs = null;
    if (statsPeriod === 'day') cutoffMs = todayMs;
    else if (statsPeriod === 'week') cutoffMs = weekCutoffMs;
    else if (statsPeriod === 'month') cutoffMs = monthCutoffMs;

    const filtered = cutoffMs !== null
      ? allSolves.filter(s => getSolveTimestamp(s) >= cutoffMs)
      : allSolves;

    let validCount = 0;
    let bestSingleMs = Infinity;
    let totalTimeMs = 0;
    let totalMoves = 0;
    let totalTps = 0;
    let totalFluency = 0;
    let totalPauses = 0;

    filtered.forEach(s => {
      if (isSolveDnf(s)) return;
      const eff = getEffectiveTime(s);
      if (typeof eff === 'number' && !isNaN(eff) && eff > 0) {
        validCount += 1;
        if (eff < bestSingleMs) bestSingleMs = eff;
        totalTimeMs += eff;
        totalMoves += getSolveMoveCount(s);
        totalTps += getSolveTps(s);
        const pauses = getSolvePauses(s);
        totalFluency += computeSolveFluency(s, pauses);
        totalPauses += Number(pauses?.count) || 0;
      }
    });

    const pAo5 = computeRollingAverage(filtered, 5).filter(v => typeof v === 'number' && !isNaN(v));
    const pAo12 = computeRollingAverage(filtered, 12).filter(v => typeof v === 'number' && !isNaN(v));
    const pAo50 = [];
    for (let i = 50; i <= filtered.length; i++) {
      const avg = calculateWcaAo50(filtered.slice(i - 50, i));
      if (typeof avg === 'number' && !isNaN(avg)) pAo50.push(avg);
    }
    const pAo100 = [];
    for (let i = 100; i <= filtered.length; i++) {
      const avg = calculateWcaAo100(filtered.slice(i - 100, i));
      if (typeof avg === 'number' && !isNaN(avg)) pAo100.push(avg);
    }

    return {
      totalCount: filtered.length,
      validCount,
      avgTimeMs: validCount > 0 ? totalTimeMs / validCount : null,
      bestSingleMs: validCount > 0 && isFinite(bestSingleMs) ? bestSingleMs : null,
      avgMoves: validCount > 0 ? totalMoves / validCount : null,
      avgTps: validCount > 0 ? totalTps / validCount : null,
      avgFluency: validCount > 0 ? totalFluency / validCount : null,
      avgPauses: validCount > 0 ? totalPauses / validCount : null,
      bestAo5Ms: pAo5.length > 0 ? Math.min(...pAo5) : null,
      bestAo12Ms: pAo12.length > 0 ? Math.min(...pAo12) : null,
      bestAo50Ms: pAo50.length > 0 ? Math.min(...pAo50) : null,
      bestAo100Ms: pAo100.length > 0 ? Math.min(...pAo100) : null
    };
  }, [sessionSolves, statsPeriod, referenceNowMs]);

  const distributionData = useMemo(() => {
    const allSolves = Array.isArray(sessionSolves) ? sessionSolves : [];
    const sliced = distRange === 'all' ? allSolves : allSolves.slice(-Number(distRange));
    const validSecs = [];
    sliced.forEach(s => {
      if (isSolveDnf(s)) return;
      const eff = getEffectiveTime(s);
      if (typeof eff === 'number' && !isNaN(eff) && eff > 0) {
        validSecs.push(eff / 1000);
      }
    });
    if (validSecs.length === 0) {
      return { buckets: [], maxCount: 0, totalValid: 0 };
    }
    const minVal = Math.min(...validSecs);
    const maxVal = Math.max(...validSecs);
    const bucketCount = 6;
    const startSec = Math.max(0, Math.floor(minVal * 2) / 2);
    const rawSpan = Math.max(1.2, maxVal - startSec + 0.01);
    const step = Math.max(0.5, Math.ceil((rawSpan / bucketCount) * 2) / 2);
    const buckets = Array.from({ length: bucketCount }, (_, i) => {
      const low = startSec + i * step;
      const high = low + step;
      return {
        label: `${low % 1 === 0 ? low.toFixed(0) : low.toFixed(1)}-${high % 1 === 0 ? high.toFixed(0) : high.toFixed(1)}s`,
        count: 0
      };
    });
    validSecs.forEach(sec => {
      const idx = Math.min(bucketCount - 1, Math.max(0, Math.floor((sec - startSec) / step)));
      buckets[idx].count += 1;
    });
    return { buckets, maxCount: Math.max(1, ...buckets.map(b => b.count)), totalValid: validSecs.length };
  }, [sessionSolves, distRange]);

  const inspectedSolve = useMemo(
    () => (selectedSolveId ? sessionSolves.find(s => s.id === selectedSolveId) || null : null),
    [selectedSolveId, sessionSolves]
  );
  const solveAnalysis = useMemo(
    () => buildSolveAnalysis(inspectedSolve, fallbackMoveHistory),
    [inspectedSolve, fallbackMoveHistory]
  );

  const handleClearSession = () => {
    if (sessionSolves.length === 0) return;
    if (typeof window !== 'undefined' && window.confirm(t('smartCube.history.confirmClear', 'Effacer tous les temps de la session ?'))) {
      clearSessionSolves();
      setSelectedSolveId(null);
    }
  };

  const handleExport = async (format = 'cstimer') => {
    setIsExportMenuOpen(false);
    if (!sessionSolves || sessionSolves.length === 0) {
      alert(t('timer.noSolvesToExport', 'Aucun temps à exporter dans cette session'));
      return;
    }
    const stamp = Date.now();
    if (format === 'json') {
      const payload = buildFullJsonExport(sessionSolves);
      downloadBlobFile(JSON.stringify(payload), `smartcube_full_${stamp}.json`, 'application/json');
      return;
    }
    if (format === 'json-gz') {
      const payload = buildFullJsonExport(sessionSolves);
      const jsonStr = JSON.stringify(payload);
      if (isGzipSupported()) {
        const gzBytes = await compressJsonToGzip(jsonStr);
        downloadBlobFile(gzBytes, `smartcube_full_${stamp}.json.gz`, 'application/gzip');
      } else {
        downloadBlobFile(jsonStr, `smartcube_full_${stamp}.json`, 'application/json');
      }
      return;
    }
    if (format === 'csv') {
      downloadBlobFile(buildCsvExport(sessionSolves), `smartcube_analytics_${stamp}.csv`, 'text/csv;charset=utf-8');
      return;
    }
    const csPayload = buildCsTimerExport([...sessionSolves].reverse(), 'Smart Cube - 3x3x3');
    downloadBlobFile(JSON.stringify(csPayload, null, 2), `cstimer_export_smartcube_3x3x3_${stamp}.json`, 'application/json');
  };

  const handleImportFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const result = await importSolvesJson(file);
      setImportStatus({
        type: 'success',
        text: t('smartCube.import.success', '{{added}} résolution(s) importée(s) ({{skipped}} doublon(s) ignoré(s)).', {
          added: result.addedCount,
          skipped: result.skippedCount
        })
      });
    } catch (err) {
      setImportStatus({
        type: 'error',
        text: err?.message || t('smartCube.import.error', 'Échec de l’import JSON.')
      });
    }
    setTimeout(() => setImportStatus(null), 5000);
  };

  const handleCopySequence = (movesString) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard && movesString) {
      navigator.clipboard.writeText(movesString).then(() => {
        setIsCopied(true);
        setTimeout(() => setIsCopied(false), 2000);
      }).catch(() => {});
    }
  };

  const handleShareSolve = async (solveToShare) => {
    if (!solveToShare) return;
    try {
      const shareUrl = await buildReplayShareUrl(
        solveToShare,
        typeof window !== 'undefined' ? window.location.origin : '',
        i18n.language
      );
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
        setIsShareCopied(true);
        setTimeout(() => setIsShareCopied(false), 2000);
      }
    } catch {
      // ignore clipboard errors
    }
  };

  const isModal = mode === 'modal';

  return (
    <div className={isModal ? 'w-full sm:max-w-2xl h-[100dvh] sm:h-[85dvh] bg-[#1b2023] sm:rounded-xl rounded-none border-0 sm:border border-[#394144] flex flex-col overflow-hidden' : 'w-full bg-[#1b2023] rounded-xl border border-[#394144] flex flex-col overflow-hidden'}>
      {/* Header */}
      <div className="flex flex-col bg-[#202629] border-b border-[#394144] shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 py-2 sm:py-2.5">
          {solveAnalysis ? (
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <BackButton
                onClick={() => setSelectedSolveId(null)}
                label={t('smartCube.history.backToList', 'Retour à la liste')}
                className="!min-h-8 !py-1 !px-2.5 !text-xs"
              />
              <div className="flex items-center gap-1.5 min-w-0 truncate text-xs sm:text-sm font-extrabold text-[#f0f1ed]">
                <span className="font-mono text-[#9eb5aa] shrink-0">
                  #{solveAnalysis.solve.solveNumber ?? (sessionSolves.findIndex(s => s.id === solveAnalysis.solve.id) + 1)}
                </span>
                <span className="text-[#41494c]">•</span>
                <span className="font-mono truncate">
                  {formatSolveTime(solveAnalysis.totalMs, solveAnalysis.solve.penalty)}
                </span>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 min-w-0 flex-1 max-w-full">
              <Clock size={16} className="text-[#9eb5aa] shrink-0" />
              <span className="text-xs sm:text-sm font-extrabold text-[#f0f1ed] truncate">
                {t('smartCube.history.modalTitle', 'Historique & Statistiques')} ({sessionSolves.length})
              </span>
            </div>
          )}

          <div className="relative flex items-center gap-1 sm:gap-1.5 flex-wrap min-w-0 max-w-full justify-start sm:justify-end">
            {pbSolve && !solveAnalysis && (
              <button
                type="button"
                onClick={() => setIsPbModalOpen(true)}
                className="inline-flex items-center gap-1 px-2.5 min-h-10 sm:min-h-8 rounded-lg bg-[#252b2e] border border-[#41494c] hover:border-[#9eb5aa] text-xs font-semibold text-[#f0f1ed] cursor-pointer max-w-full"
                title={t('smartCube.pbCard.buttonTooltip', 'Partager la carte de record Smart Cube')}
              >
                <Sparkles size={14} className="shrink-0" />
                <span className="truncate">{t('smartCube.pbCard.button', 'Carte PB')}</span>
              </button>
            )}
            {!solveAnalysis && (
              <>
                <input
                  ref={importInputRef}
                  type="file"
                  accept="application/json,.json,application/gzip,.gz,.json.gz"
                  onChange={handleImportFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => importInputRef.current?.click()}
                  className="inline-flex items-center gap-1 px-2.5 min-h-10 sm:min-h-8 rounded-lg bg-[#252b2e] border border-[#41494c] hover:border-[#9eb5aa] text-xs font-semibold text-[#f0f1ed] cursor-pointer max-w-full"
                  title={t('smartCube.history.import', 'Importer JSON / .gz')}
                >
                  <ArrowUpBox size={14} className="shrink-0" />
                  <span className="truncate">{t('smartCube.history.import', 'Importer JSON / .gz')}</span>
                </button>
              </>
            )}
            {sessionSolves.length > 0 && !solveAnalysis && (
              <div className="sm:relative">
                <button
                  type="button"
                  onClick={() => setIsExportMenuOpen(prev => !prev)}
                  className="inline-flex items-center gap-1 px-2.5 min-h-10 sm:min-h-8 rounded-lg bg-[#252b2e] border border-[#41494c] hover:border-[#9eb5aa] text-xs font-semibold text-[#f0f1ed] cursor-pointer max-w-full"
                  title={t('smartCube.history.export', 'Exporter')}
                >
                  <ArrowDownBox size={14} className="shrink-0" />
                  <span className="truncate">{t('smartCube.history.export', 'Exporter')}</span>
                </button>
                {isExportMenuOpen && (
                  <div className="absolute left-0 sm:left-auto sm:right-0 top-full mt-1 w-44 max-w-[calc(100vw-1.5rem)] rounded-lg bg-[#202629] border border-[#41494c] shadow-xl z-50 overflow-hidden">
                    <button type="button" onClick={() => handleExport('json')} className="w-full text-left px-3 py-2.5 text-xs font-semibold text-slate-200 hover:bg-[#252b2e] hover:text-white cursor-pointer">
                      {t('smartCube.export.json', 'JSON complet')}
                    </button>
                    <button type="button" onClick={() => handleExport('json-gz')} className="w-full text-left px-3 py-2.5 text-xs font-semibold text-slate-200 hover:bg-[#252b2e] hover:text-white border-t border-[#394144] cursor-pointer">
                      {t('smartCube.export.jsonGz', 'Exporter en JSON compressé (.gz)')}
                    </button>
                    <button type="button" onClick={() => handleExport('csv')} className="w-full text-left px-3 py-2.5 text-xs font-semibold text-slate-200 hover:bg-[#252b2e] hover:text-white border-t border-[#394144] cursor-pointer">
                      {t('smartCube.export.csv', 'CSV analytique')}
                    </button>
                    <button type="button" onClick={() => handleExport('cstimer')} className="w-full text-left px-3 py-2.5 text-xs font-semibold text-slate-200 hover:bg-[#252b2e] hover:text-white border-t border-[#394144] cursor-pointer">
                      {t('smartCube.export.cstimer', 'csTimer JSON')}
                    </button>
                  </div>
                )}
              </div>
            )}
            {isModal && onClose && (
              <button
                type="button"
                onClick={() => {
                  setIsExportMenuOpen(false);
                  setSelectedSolveId(null);
                  onClose();
                }}
                className="px-2.5 min-h-10 sm:min-h-8 rounded-lg bg-[#252b2e] border border-[#41494c] text-xs font-bold text-slate-200 hover:text-white cursor-pointer shrink-0"
              >
                {t('common.close', 'Fermer')}
              </button>
            )}
          </div>
        </div>

        {!solveAnalysis && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 px-3 sm:px-4 pb-2.5 min-w-0">
            {[
              { id: 'list', label: t('smartCube.history.tabDetails', 'Détails de la résolution') },
              { id: 'stats', label: t('smartCube.stats.title', 'Statistiques') },
              { id: 'trends', label: t('smartCube.history.tabTrends', 'AO Trend') },
              { id: 'distribution', label: t('smartCube.history.tabDistribution', 'Distribution du temps') }
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setHistoryTab(tab.id)}
                title={tab.label}
                className={`min-w-0 px-2 sm:px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-center truncate cursor-pointer transition-colors ${
                  historyTab === tab.id
                    ? 'bg-[#9eb5aa] text-[#1b2023]'
                    : 'bg-[#252b2e] text-slate-300 border border-[#394144] hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Body */}
      <div className="flex-1 min-h-0 overflow-y-auto p-3.5 sm:p-4 flex flex-col gap-3">
        {importStatus && !solveAnalysis && (
          <div
            role={importStatus.type === 'error' ? 'alert' : 'status'}
            aria-live="polite"
            className={`px-3 py-2 rounded-lg border text-xs font-semibold ${
              importStatus.type === 'error'
                ? 'bg-rose-950/50 border-rose-700/60 text-rose-200'
                : 'bg-emerald-950/50 border-emerald-700/60 text-emerald-200'
            }`}
          >
            {importStatus.text}
          </div>
        )}

        {solveAnalysis ? (
          <div className="flex flex-col gap-3">
            <div className="p-3.5 rounded-xl bg-[#202629] border border-[#394144] flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[11px] text-[#94a3b8] uppercase font-bold">
                  {t('smartCube.analysis.title', 'Détails de la résolution')}
                </div>
                <div className="text-3xl font-mono font-extrabold text-white mt-0.5">
                  {formatSolveTime(solveAnalysis.totalMs, solveAnalysis.solve.penalty)}
                </div>
              </div>
              <div className="flex items-center gap-2 sm:gap-3 text-center">
                <div className="px-2.5 py-1.5 rounded-lg bg-[#252b2e] border border-[#394144]">
                  <div className="text-[10px] text-[#94a3b8] uppercase font-bold">{t('smartCube.cfop.steps')}</div>
                  <div className="text-sm font-mono font-bold text-white">{solveAnalysis.moveCount}</div>
                </div>
                <div className="px-2.5 py-1.5 rounded-lg bg-[#252b2e] border border-[#394144]">
                  <div className="text-[10px] text-[#94a3b8] uppercase font-bold">TPS</div>
                  <div className="text-sm font-mono font-bold text-[#9eb5aa]">{solveAnalysis.tps.toFixed(2)}</div>
                </div>
                <div className="px-2.5 py-1.5 rounded-lg bg-[#252b2e] border border-[#394144]">
                  <div className="text-[10px] text-[#94a3b8] uppercase font-bold">{t('smartCube.history.colFluency', 'Fluence')}</div>
                  <div className="text-sm font-mono font-bold text-slate-200">{solveAnalysis.fluency}</div>
                </div>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[#202629] border border-[#394144] flex flex-col gap-2.5">
              <div className="text-xs font-bold uppercase tracking-wider text-[#9eb5aa]">
                {t('smartCube.cfop.title', 'Décomposition CFOP (Cross • F2L • OLL • PLL)')}
              </div>
              <div className="w-full h-2.5 rounded-full bg-[#252b2e] overflow-hidden flex border border-[#394144]">
                {solveAnalysis.breakdown.map(item => (
                  item.pct > 0 && (
                    <div key={item.phase} style={{ width: `${item.pct}%` }} className={`${PHASE_BAR_COLORS[item.phase]} h-full`} />
                  )
                ))}
              </div>
              <div className="grid grid-cols-4 text-[11px] font-bold text-[#94a3b8] px-2 pt-1">
                <span>{t('smartCube.cfop.phase')}</span>
                <span className="text-right">{t('smartCube.cfop.time')}</span>
                <span className="text-right">{t('smartCube.cfop.steps')}</span>
                <span className="text-right">TPS</span>
              </div>
              <div className="flex flex-col gap-1.5">
                {solveAnalysis.breakdown.map(item => (
                  <div key={item.phase} className="grid grid-cols-4 items-center px-2.5 py-2 rounded-lg bg-[#252b2e] border border-[#394144]/70 font-mono text-xs">
                    <div className="flex items-center gap-2">
                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold border ${PHASE_BADGE_STYLES[item.phase]}`}>{item.shortLabel}</span>
                      <span className="font-sans font-semibold text-slate-200">{item.name}</span>
                    </div>
                    <div className="text-right">
                      <div className="font-bold text-white">{item.skipped ? t('smartCube.cfop.skipped') : formatSplitSeconds(item.durationMs)}</div>
                      {!item.skipped && (item.recognitionMs > 0 || item.phase !== 'cross') && (
                        <div className="text-[10px] text-[#94a3b8]">
                          {t('smartCube.analysis.recognition', 'Rec.')} {(item.recognitionMs / 1000).toFixed(2)}s / {t('smartCube.analysis.execution', 'Exéc.')} {(item.executionMs / 1000).toFixed(2)}s
                        </div>
                      )}
                    </div>
                    <span className="text-right text-slate-300">{item.moves}</span>
                    <div className="text-right">
                      <div className="text-emerald-400">{item.tps.toFixed(2)}</div>
                      {!item.skipped && item.executionTps > 0 && item.recognitionMs > 0 && (
                        <div className="text-[10px] text-[#94a3b8]">{item.executionTps.toFixed(1)} ex</div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[#252b2e] border border-[#394144] text-xs">
                <span className="text-[#94a3b8] font-semibold">{t('smartCube.analysis.pauses', 'Hésitations (>450ms)')}</span>
                {solveAnalysis.pauses.count === 0 ? (
                  <span className="font-mono text-emerald-400 font-semibold">{t('smartCube.analysis.noPauses', 'Aucune pause')}</span>
                ) : (
                  <span className="font-mono text-amber-300">{solveAnalysis.pauses.count} pause(s) • {(solveAnalysis.pauses.totalPauseMs / 1000).toFixed(2)}s</span>
                )}
              </div>
              <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[#252b2e] border border-[#394144] text-xs">
                <span className="text-[#94a3b8] font-semibold">{t('smartCube.analysis.regrips', 'Regrips détectés')}</span>
                {solveAnalysis.regrips.count === 0 ? (
                  <span className="font-mono text-emerald-400 font-semibold">{t('smartCube.analysis.noRegrips', 'Aucun regrip détecté')}</span>
                ) : (
                  <span className="font-mono text-sky-300">{solveAnalysis.regrips.count} regrip(s)</span>
                )}
              </div>
            </div>

            <F2LBreakdownView solve={solveAnalysis.solve} />

            {solveAnalysis.solve.analysis && (
              <div className="p-3.5 rounded-xl bg-[#202629] border border-[#394144] flex flex-col gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[#9eb5aa]">
                  {t('smartCube.analysis.efficiencyTitle', 'Lookahead & Efficacité')}
                </span>
                <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                  {solveAnalysis.solve.analysis.inefficiencies && (
                    <span className="px-2 py-1 rounded bg-[#252b2e] border border-[#394144] text-slate-200">
                      {solveAnalysis.solve.analysis.inefficiencies.cancelledCount + solveAnalysis.solve.analysis.inefficiencies.redundantCount} {t('smartCube.analysis.inefficienciesShort', 'ineff.')}
                    </span>
                  )}
                  {solveAnalysis.solve.analysis.rotations && (
                    <span className={`px-2 py-1 rounded bg-[#252b2e] border border-[#394144] ${solveAnalysis.solve.analysis.rotations.f2lCount >= 3 ? 'text-amber-300' : 'text-slate-200'}`}>
                      {solveAnalysis.solve.analysis.rotations.count} rot. ({solveAnalysis.solve.analysis.rotations.f2lCount} F2L)
                    </span>
                  )}
                  {solveAnalysis.solve.analysis.optimalCross && (
                    <span className="px-2 py-1 rounded bg-[#202d28] border border-[#385a49] text-emerald-300">
                      {t('smartCube.optimalCross.optimalCount', { count: solveAnalysis.solve.analysis.optimalCross.moveCount })}
                    </span>
                  )}
                  {solveAnalysis.solve.analysis.detectedCases?.ollId && (
                    <span className="px-2 py-1 rounded bg-[#363222] border border-[#6b6036] text-amber-200">
                      OLL {solveAnalysis.solve.analysis.detectedCases.ollId.replace('foll_', '#')}
                    </span>
                  )}
                  {solveAnalysis.solve.analysis.detectedCases?.pllId && (
                    <span className="px-2 py-1 rounded bg-[#2e2a3a] border border-[#574c75] text-violet-200 uppercase">
                      PLL {solveAnalysis.solve.analysis.detectedCases.pllId.replace('pll_', '')}
                    </span>
                  )}
                </div>
              </div>
            )}

            <div className="p-3.5 rounded-xl bg-[#202629] border border-[#394144] flex flex-col gap-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#94a3b8]">{t('smartCube.telemetry.scramble', 'Mélange')}</span>
              <div className="font-mono text-xs sm:text-sm text-slate-200 select-text break-words">
                {solveAnalysis.solve.scramble || fallbackScramble}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[#202629] border border-[#394144] flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold uppercase tracking-wider text-[#94a3b8]">{t('smartCube.telemetry.moveTape', 'Séquence de mouvements')} ({solveAnalysis.moveCount})</span>
                {solveAnalysis.moves && (
                  <button type="button" onClick={() => handleCopySequence(solveAnalysis.moves)} className="text-[11px] font-semibold text-[#9eb5aa] hover:underline cursor-pointer">
                    {isCopied ? t('smartCube.action.sequenceCopied', 'Copié !') : t('smartCube.action.copySequence', 'Copier la séquence')}
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1 max-h-40 overflow-y-auto p-2 rounded-lg bg-[#252b2e] border border-[#394144] font-mono text-xs select-text">
                {(solveAnalysis.moves || '').split(/\s+/).filter(Boolean).map((mv, i) => (
                  <span key={i} className={`px-1.5 py-0.5 rounded border text-[11px] font-bold ${getMoveBadgeStyle(mv[0])}`}>{mv}</span>
                ))}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[#202629] border border-[#394144] flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                <Link
                  to={paths.smartCubeReplay(
                    solveAnalysis.solve.solveNumber ??
                    (sessionSolves.findIndex(s => s.id === solveAnalysis.solve.id) + 1)
                  )}
                  className="flex-1 sm:flex-initial min-h-11 inline-flex items-center justify-center gap-2 px-4 rounded-lg bg-[#9eb5aa] hover:bg-[#b9c9bf] text-xs font-bold text-[#1b2023] transition-colors"
                >
                  <Play size={14} />
                  <span>{t('smartCube.replay.openPage', 'Replay 3D')}</span>
                </Link>
                <button
                  type="button"
                  onClick={() => handleShareSolve(solveAnalysis.solve)}
                  aria-live="polite"
                  className="flex-1 sm:flex-initial min-h-11 inline-flex items-center justify-center gap-1.5 px-4 rounded-lg bg-[#252b2e] border border-[#41494c] hover:border-[#9eb5aa] text-xs font-semibold text-[#f0f1ed] cursor-pointer transition-colors"
                >
                  {isShareCopied ? <Check size={14} /> : <LinkIcon size={14} />}
                  <span>{isShareCopied ? t('smartCube.replay.linkCopied', 'Lien copié !') : t('smartCube.replay.share', 'Partager')}</span>
                </button>
              </div>
            </div>
          </div>
        ) : historyTab === 'list' ? (
          <div className="flex flex-col gap-2.5">
            {sessionSolves.length > 0 && (
              <div className="flex items-center justify-between text-xs text-[#94a3b8] px-1">
                <span>{sessionStats.count} {t('smartCube.stats.solves', 'résolutions')}</span>
                <button type="button" onClick={handleClearSession} className="inline-flex items-center gap-1 text-rose-400 hover:underline cursor-pointer">
                  <TrashIcon />
                  <span>{t('smartCube.history.clear', 'Vider la session')}</span>
                </button>
              </div>
            )}

            {sessionSolves.length === 0 ? (
              <div className="text-xs text-[#64748b] italic py-8 text-center">
                {t('smartCube.history.empty', 'Aucun temps enregistré')}
              </div>
            ) : (
              <>
                <div className="sm:hidden flex flex-col gap-2">
                  {[...sessionSolves].reverse().map((solve, revIdx) => {
                    const solveIndex = sessionSolves.length - revIdx;
                    const origIndex = solveIndex - 1;
                    const isNone = !solve.penalty || solve.penalty === 'none';
                    const isPlus2 = solve.penalty === '+2';
                    const isDnf = isSolveDnf(solve);
                    const isBest = origIndex === bestSolveIndex;
                    const isWorst = origIndex === worstSolveIndex;
                    const ao5AtIdx = rollingAo5List[origIndex];
                    const solveMoveCount = getSolveMoveCount(solve);
                    const solveTps = getSolveTps(solve);
                    let timeColor = 'text-white';
                    if (isDnf) timeColor = 'text-rose-400 line-through';
                    else if (isBest) timeColor = 'text-emerald-400';
                    else if (isWorst) timeColor = 'text-rose-400';
                    else if (isPlus2) timeColor = 'text-amber-300';

                    return (
                      <div key={solve.id} className="p-3 rounded-xl bg-[#202629] border border-[#394144] flex flex-col gap-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-baseline gap-2 min-w-0">
                            <span className="text-xs font-mono text-[#94a3b8]">#{solve.solveNumber ?? solveIndex}</span>
                            <span className={`text-xl font-mono font-extrabold ${timeColor}`}>{formatSolveTime(getSolveElapsedMs(solve), solve.penalty)}</span>
                            {isBest && <span className="px-1.5 py-0.5 rounded bg-emerald-950/60 border border-emerald-700/50 text-[10px] font-bold text-emerald-300">PB</span>}
                          </div>
                          <div className="flex items-center gap-2.5 text-xs font-mono text-slate-300 shrink-0">
                            <span>{solveMoveCount > 0 ? solveMoveCount : '-'}m</span>
                            <span className="text-[#9eb5aa]">{solveTps > 0 ? solveTps.toFixed(2) : '-'} t/s</span>
                            <span className="text-amber-300">Ao5 {ao5AtIdx === 'DNF' ? 'DNF' : typeof ao5AtIdx === 'number' ? formatSolveTime(ao5AtIdx) : '-'}</span>
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <button type="button" onClick={() => setSelectedSolveId(solve.id)} className="inline-flex items-center justify-center px-3 min-h-11 rounded-lg bg-[#252b2e] border border-[#41494c] hover:border-[#9eb5aa] text-[#f0f1ed] text-xs font-semibold cursor-pointer">
                            <span>{t('smartCube.history.details', 'Détails')}</span>
                          </button>
                          <div className="flex items-center gap-1.5">
                            <div className="inline-flex rounded-lg border border-[#41494c] overflow-hidden text-xs font-semibold">
                              <button type="button" onClick={() => updateSolvePenalty(solve.id, 'none')} className={`px-2.5 min-h-11 cursor-pointer ${isNone ? 'bg-slate-700 text-white font-bold' : 'text-[#94a3b8]'}`}>{t('smartCube.history.penaltyOk', 'OK')}</button>
                              <button type="button" onClick={() => updateSolvePenalty(solve.id, '+2')} className={`px-2.5 min-h-11 border-l border-[#41494c] cursor-pointer ${isPlus2 ? 'bg-amber-600 text-white font-bold' : 'text-[#94a3b8]'}`}>{t('smartCube.history.penaltyPlus2', '+2')}</button>
                              <button type="button" onClick={() => updateSolvePenalty(solve.id, 'dnf')} className={`px-2.5 min-h-11 border-l border-[#41494c] cursor-pointer ${isDnf ? 'bg-rose-700 text-white font-bold' : 'text-[#94a3b8]'}`}>{t('smartCube.history.penaltyDnf', 'DNF')}</button>
                            </div>
                            <button type="button" onClick={() => deleteSolve(solve.id)} className="inline-flex items-center justify-center min-w-11 min-h-11 rounded-lg bg-[#252b2e] border border-[#41494c] text-[#94a3b8] hover:text-rose-400 cursor-pointer" aria-label={t('smartCube.history.delete', 'Supprimer ce temps')}>
                              <TrashIcon />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="hidden sm:block rounded-xl bg-[#202629] border border-[#394144] overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-[#252b2e] border-b border-[#394144] text-[10px] uppercase tracking-wider font-extrabold text-[#94a3b8]">
                          <th className="py-2.5 px-2.5">{t('smartCube.history.colTotal', 'Total')}</th>
                          <th className="py-2.5 px-2.5">{t('smartCube.history.colSingle', 'Résolution unique')}</th>
                          <th className="py-2.5 px-2 text-center">{t('smartCube.history.colSteps', 'Étapes')}</th>
                          <th className="py-2.5 px-2 text-center">{t('smartCube.history.colTps', 'TPS')}</th>
                          <th className="py-2.5 px-2 text-center">{t('smartCube.history.colFluency', 'Fluence')}</th>
                          <th className="py-2.5 px-2 text-center">{t('smartCube.history.colAo5', 'AO5')}</th>
                          <th className="py-2.5 px-2 text-center">{t('smartCube.history.colAo12', 'AO12')}</th>
                          <th className="py-2.5 px-2.5 text-right">{t('smartCube.history.colActions', 'Actions')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#394144]/60 font-mono">
                        {[...sessionSolves].reverse().map((solve, revIdx) => {
                          const solveIndex = sessionSolves.length - revIdx;
                          const origIndex = solveIndex - 1;
                          const isNone = !solve.penalty || solve.penalty === 'none';
                          const isPlus2 = solve.penalty === '+2';
                          const isDnf = isSolveDnf(solve);
                          const isBest = origIndex === bestSolveIndex;
                          const isWorst = origIndex === worstSolveIndex;
                          const fluency = computeSolveFluency(solve);
                          const solveMoveCount = getSolveMoveCount(solve);
                          const solveTps = getSolveTps(solve);
                          const ao5AtIdx = rollingAo5List[origIndex];
                          const ao12AtIdx = rollingAo12List[origIndex];
                          let timeColor = 'text-white';
                          if (isDnf) timeColor = 'text-rose-400 line-through';
                          else if (isBest) timeColor = 'text-emerald-400 font-bold';
                          else if (isWorst) timeColor = 'text-rose-400 font-bold';
                          else if (isPlus2) timeColor = 'text-amber-300';

                          return (
                            <tr key={solve.id} className="hover:bg-[#252b2e]/60 transition-colors">
                              <td className="py-2.5 px-2.5 text-[#94a3b8] font-semibold">#{solve.solveNumber ?? solveIndex}</td>
                              <td className={`py-2.5 px-2.5 text-sm font-extrabold ${timeColor}`}>{formatSolveTime(getSolveElapsedMs(solve), solve.penalty)}</td>
                              <td className="py-2.5 px-2 text-center text-slate-200">{solveMoveCount > 0 ? solveMoveCount : '-'}</td>
                              <td className="py-2.5 px-2 text-center text-[#9eb5aa]">{solveTps > 0 ? solveTps.toFixed(2) : '-'}</td>
                              <td className="py-2.5 px-2 text-center text-slate-300">{fluency}</td>
                              <td className="py-2.5 px-2 text-center text-amber-300">{ao5AtIdx === 'DNF' ? 'DNF' : typeof ao5AtIdx === 'number' ? formatSolveTime(ao5AtIdx) : '-'}</td>
                              <td className="py-2.5 px-2 text-center text-violet-300">{ao12AtIdx === 'DNF' ? 'DNF' : typeof ao12AtIdx === 'number' ? formatSolveTime(ao12AtIdx) : '-'}</td>
                              <td className="py-2.5 px-2.5 text-right">
                                <div className="inline-flex items-center justify-end gap-1">
                                  <button type="button" onClick={() => setSelectedSolveId(solve.id)} className="px-2 py-1 rounded bg-[#252b2e] border border-[#41494c] hover:border-[#9eb5aa] text-[#f0f1ed] font-sans text-[10px] font-semibold cursor-pointer">
                                    {t('smartCube.history.details', 'Détails')}
                                  </button>
                                  <div className="inline-flex rounded border border-[#41494c] overflow-hidden font-sans text-[10px] font-semibold">
                                    <button type="button" onClick={() => updateSolvePenalty(solve.id, 'none')} className={`px-1.5 py-0.5 cursor-pointer ${isNone ? 'bg-slate-700 text-white font-bold' : 'text-[#94a3b8]'}`}>{t('smartCube.history.penaltyOk', 'OK')}</button>
                                    <button type="button" onClick={() => updateSolvePenalty(solve.id, '+2')} className={`px-1.5 py-0.5 border-l border-[#41494c] cursor-pointer ${isPlus2 ? 'bg-amber-600 text-white font-bold' : 'text-[#94a3b8]'}`}>{t('smartCube.history.penaltyPlus2', '+2')}</button>
                                    <button type="button" onClick={() => updateSolvePenalty(solve.id, 'dnf')} className={`px-1.5 py-0.5 border-l border-[#41494c] cursor-pointer ${isDnf ? 'bg-rose-700 text-white font-bold' : 'text-[#94a3b8]'}`}>{t('smartCube.history.penaltyDnf', 'DNF')}</button>
                                  </div>
                                  <button type="button" onClick={() => deleteSolve(solve.id)} className="p-1 rounded text-[#94a3b8] hover:text-rose-400 cursor-pointer" aria-label={t('smartCube.history.delete', 'Supprimer ce temps')}>
                                    <TrashIcon />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </div>
        ) : historyTab === 'stats' ? (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-end gap-1.5">
              <div className="inline-flex flex-wrap max-w-full rounded-lg border border-[#41494c] bg-[#252b2e] overflow-hidden text-xs font-bold">
                {[
                  { value: 'day', label: t('smartCube.stats.periodDay', 'Jour') },
                  { value: 'week', label: t('smartCube.stats.periodWeek', 'Semaine') },
                  { value: 'month', label: t('smartCube.stats.periodMonth', 'Mois') },
                  { value: 'total', label: t('smartCube.stats.periodTotal', 'Total') }
                ].map((opt, idx) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setStatsPeriod(opt.value)}
                    className={`px-3 py-1.5 cursor-pointer transition-colors ${idx > 0 ? 'border-l border-[#41494c]' : ''} ${statsPeriod === opt.value ? 'bg-[#9eb5aa] text-[#1b2023]' : 'text-slate-300 hover:text-white'}`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl bg-[#202629] border border-[#394144] overflow-hidden">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#252b2e] border-b border-[#394144] text-[11px] uppercase tracking-wider font-extrabold text-[#94a3b8]">
                    <th className="py-2.5 px-4">{t('smartCube.stats.colMetric', 'Métriques')}</th>
                    <th className="py-2.5 px-4 text-right">{t('smartCube.stats.colValue', 'Statistiques')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#394144]/60">
                  <tr className="hover:bg-[#252b2e]/50"><td className="py-2.5 px-4 font-semibold text-slate-300">{t('smartCube.stats.avgTime', 'Temps moyen')}</td><td className="py-2.5 px-4 text-right font-mono font-bold text-white">{periodStats.avgTimeMs !== null ? formatSolveTime(periodStats.avgTimeMs) : '-'}</td></tr>
                  <tr className={`hover:bg-[#252b2e]/50 ${pbSolve ? 'cursor-pointer' : ''}`} onClick={() => { if (pbSolve) setIsPbModalOpen(true); }}><td className="py-2.5 px-4 font-semibold text-slate-300 flex items-center gap-1.5"><span>{t('smartCube.stats.pbLabel', 'PB')}</span>{pbSolve && <Sparkles size={12} className="text-yellow-400" />}</td><td className="py-2.5 px-4 text-right font-mono font-extrabold text-emerald-400">{periodStats.bestSingleMs !== null ? formatSolveTime(periodStats.bestSingleMs) : '-'}</td></tr>
                  <tr className="hover:bg-[#252b2e]/50"><td className="py-2.5 px-4 font-semibold text-slate-300">{t('smartCube.stats.countLabel', 'Compter')}</td><td className="py-2.5 px-4 text-right font-mono font-bold text-white">{periodStats.totalCount}</td></tr>
                  <tr className="hover:bg-[#252b2e]/50"><td className="py-2.5 px-4 font-semibold text-slate-300">{t('smartCube.stats.avgSteps', 'AVG.Étapes')}</td><td className="py-2.5 px-4 text-right font-mono font-bold text-slate-200">{periodStats.avgMoves !== null ? periodStats.avgMoves.toFixed(1) : '-'}</td></tr>
                  <tr className="hover:bg-[#252b2e]/50"><td className="py-2.5 px-4 font-semibold text-slate-300">{t('smartCube.stats.avgTpsLabel', 'AVG.TPS')}</td><td className="py-2.5 px-4 text-right font-mono font-bold text-[#9eb5aa]">{periodStats.avgTps !== null ? periodStats.avgTps.toFixed(2) : '-'}</td></tr>
                  <tr className="hover:bg-[#252b2e]/50"><td className="py-2.5 px-4 font-semibold text-slate-300">{t('smartCube.stats.avgFluency', 'AVG.Flux')}</td><td className="py-2.5 px-4 text-right font-mono font-bold text-slate-200">{periodStats.avgFluency !== null ? Math.round(periodStats.avgFluency) : '-'}</td></tr>
                  <tr className="hover:bg-[#252b2e]/50"><td className="py-2.5 px-4 font-semibold text-slate-300">{t('smartCube.stats.avgPauses', 'Tours moyens')}</td><td className="py-2.5 px-4 text-right font-mono font-bold text-slate-200">{periodStats.avgPauses !== null ? periodStats.avgPauses.toFixed(1) : '-'}</td></tr>
                  <tr className="hover:bg-[#252b2e]/50"><td className="py-2.5 px-4 font-semibold text-slate-300">{t('smartCube.stats.bestAo5', 'AO5.Meilleur')}</td><td className="py-2.5 px-4 text-right font-mono font-bold text-amber-300">{periodStats.bestAo5Ms !== null ? formatSolveTime(periodStats.bestAo5Ms) : '-'}</td></tr>
                  <tr className="hover:bg-[#252b2e]/50"><td className="py-2.5 px-4 font-semibold text-slate-300">{t('smartCube.stats.bestAo12', 'AO12.Meilleur')}</td><td className="py-2.5 px-4 text-right font-mono font-bold text-violet-300">{periodStats.bestAo12Ms !== null ? formatSolveTime(periodStats.bestAo12Ms) : '-'}</td></tr>
                  <tr className="hover:bg-[#252b2e]/50"><td className="py-2.5 px-4 font-semibold text-slate-300">{t('smartCube.stats.bestAo50', 'AO50.Meilleur')}</td><td className="py-2.5 px-4 text-right font-mono font-bold text-sky-300">{periodStats.bestAo50Ms !== null ? formatSolveTime(periodStats.bestAo50Ms) : '-'}</td></tr>
                  <tr className="hover:bg-[#252b2e]/50"><td className="py-2.5 px-4 font-semibold text-slate-300">{t('smartCube.stats.bestAo100', 'AO100.Meilleur')}</td><td className="py-2.5 px-4 text-right font-mono font-bold text-emerald-300">{periodStats.bestAo100Ms !== null ? formatSolveTime(periodStats.bestAo100Ms) : '-'}</td></tr>
                </tbody>
              </table>
            </div>
          </div>
        ) : historyTab === 'trends' ? (
          <div className="p-3.5 rounded-xl bg-[#202629] border border-[#394144] flex flex-col gap-3">
            <div className="text-xs font-bold uppercase tracking-wider text-[#9eb5aa]">
              {t('smartCube.trends.title', 'Évolution des temps')} ({sessionSolves.length})
            </div>
            <SmartCubeEvolutionChart sessionSolves={sessionSolves} />
          </div>
        ) : (
          <div className="p-3.5 rounded-xl bg-[#202629] border border-[#394144] flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#9eb5aa]">
                {t('smartCube.history.tabDistribution', 'Distribution du temps')} ({distributionData.totalValid})
              </span>
            </div>
            {distributionData.totalValid === 0 ? (
              <div className="h-44 flex items-center justify-center rounded-xl bg-[#252b2e]/60 border border-[#394144] text-xs text-[#64748b] italic">
                {t('smartCube.history.empty', 'Aucun temps enregistré')}
              </div>
            ) : (
              <div className="w-full rounded-xl bg-[#1b2023] border border-[#394144] p-3">
                <svg viewBox="0 0 540 210" className="w-full h-auto block select-none">
                  {[0, 0.5, 1].map((ratio, idx) => {
                    const y = 165 - ratio * 130;
                    return (
                      <g key={idx}>
                        <line x1={36} y1={y} x2={520} y2={y} stroke="#2a3236" strokeDasharray="3 3" strokeWidth="1" />
                        <text x={28} y={y + 3} textAnchor="end" fill="#64748b" fontSize="10" fontFamily="monospace">{Math.round(ratio * distributionData.maxCount)}</text>
                      </g>
                    );
                  })}
                  {distributionData.buckets.map((bucket, idx) => {
                    const count = distributionData.buckets.length;
                    const slotWidth = (520 - 44) / count;
                    const barWidth = Math.min(46, slotWidth * 0.62);
                    const xCenter = 44 + idx * slotWidth + slotWidth / 2;
                    const barX = xCenter - barWidth / 2;
                    const barHeight = distributionData.maxCount > 0 ? (bucket.count / distributionData.maxCount) * 130 : 0;
                    const barY = 165 - barHeight;
                    return (
                      <g key={bucket.label}>
                        <rect x={barX} y={barY} width={barWidth} height={Math.max(2, barHeight)} rx="4" fill={bucket.count > 0 ? '#9eb5aa' : '#252b2e'} />
                        <text x={xCenter} y={barY - 6} textAnchor="middle" fill="#f0f1ed" fontSize="10" fontWeight="bold" fontFamily="monospace">{bucket.count}</text>
                        <text x={xCenter} y={186} textAnchor="middle" fill="#94a3b8" fontSize="10" fontFamily="monospace">{bucket.label}</text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            )}
            <div className="flex items-center justify-center pt-1">
              <div className="inline-flex rounded-lg border border-[#394144] bg-[#202629] overflow-hidden text-[11px] font-semibold">
                {[
                  { value: 50, label: t('smartCube.trends.last50', 'Derniers 50') },
                  { value: 100, label: t('smartCube.trends.last100', 'Derniers 100') },
                  { value: 200, label: t('smartCube.trends.last200', 'Derniers 200') },
                  { value: 'all', label: t('smartCube.trends.rangeAll', 'Tout') }
                ].map((opt, idx) => (
                  <button
                    key={String(opt.value)}
                    type="button"
                    onClick={() => setDistRange(opt.value)}
                    className={`px-3 py-1 cursor-pointer transition-colors ${idx > 0 ? 'border-l border-[#394144]' : ''} ${distRange === opt.value ? 'bg-[#9eb5aa] text-[#1b2023] font-bold' : 'text-[#94a3b8] hover:text-white'}`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      <SmartCubePbModal
        isOpen={isPbModalOpen}
        onClose={() => setIsPbModalOpen(false)}
        pbSolve={pbSolve}
        sessionStats={sessionStats}
        puzzle="3x3"
      />
    </div>
  );
}
