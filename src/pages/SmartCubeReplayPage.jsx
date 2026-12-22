// src/pages/SmartCubeReplayPage.jsx
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeft,
  Link as LinkIcon,
  Check,
  Paper,
  AlertTriangle
} from '@getpapillon/papicons';
import { SolveReplayPlayer } from '../components/SmartCube/SolveReplayPlayer';
import { F2LBreakdownView } from '../components/SmartCube/F2LBreakdownView';
import { OptimalCrossPlayer } from '../components/SmartCube/OptimalCrossPlayer';
import { useSmartCubeStore } from '../store/useSmartCubeStore';
import { analyzeSmartCubeSolve, computeLookaheadSummary } from '../utils/smartCube/solveAnalysis';
import { solveOptimalCrossInWorker } from '../utils/smartCube/optimalCrossClient';
import { findMethodByKey } from '../routes/routeConfig';
import {
  getSolveTimestamp,
  isSolveDnf,
  buildSolveAnalysis
} from '../utils/smartCube/solveMetrics';
import { getSmartCubeSolveByNumberAsync } from '../utils/smartCube/sessionStorage';
import { decodeReplayPayload } from '../utils/smartCube/replayCodec';
import {
  PHASE_BAR_COLORS,
  PHASE_BADGE_STYLES,
  formatSolveTime,
  formatSplitSeconds,
  getCfopCaseDisplayName
} from '../utils/smartCube/formatters';
import { useShareSolve } from '../hooks/useShareSolve';
import { useClipboardCopy } from '../hooks/useClipboardCopy';
import { paths } from '../routes/routeConfig';
import { BackButton } from '../components/BackButton';
import { useSeo } from '../routes/useSeo';

export function SmartCubeReplayPage() {
  const { t, i18n } = useTranslation();
  const { solveNum } = useParams();
  const [searchParams] = useSearchParams();
  const sharedDataParam = searchParams.get('d');
  useSeo('smartCubeReplay');

  const attachOptimalCrossToSolve = useSmartCubeStore(state => state.attachOptimalCrossToSolve);

  const [status, setStatus] = useState('loading'); // 'loading' | 'ready' | 'not_found' | 'invalid_link'
  const [decodeError, setDecodeError] = useState(null);
  const [solve, setSolve] = useState(null);
  const [source, setSource] = useState('local'); // 'local' | 'shared'
  const { sharedId, shareError, shareSolve } = useShareSolve(i18n.language);
  const shareCopied = Boolean(sharedId);
  const { copied: scrambleCopied, error: scrambleCopyError, copy: copyScramble } = useClipboardCopy(1600);
  const [optimalCross, setOptimalCross] = useState(null);
  const [optimalCrossLoading, setOptimalCrossLoading] = useState(false);
  const [optimalCrossError, setOptimalCrossError] = useState(null);
  const [crossFaceSelection, setCrossFaceSelection] = useState('U');
  const [crossMode, setCrossMode] = useState('cross');
  const optimalCrossCacheRef = useRef(new Map());

  // Charge le solve depuis le lien partagé (?d=...) ou l'historique local (sans double lecture IDB)
  useEffect(() => {
    let cancelled = false;

    async function loadSolve() {
      setStatus('loading');
      setDecodeError(null);
      setSolve(null);

      if (sharedDataParam) {
        try {
          const decoded = await decodeReplayPayload(sharedDataParam);
          if (cancelled) return;
          setSolve(decoded);
          setSource('shared');
          setStatus('ready');
        } catch (err) {
          if (cancelled) return;
          setDecodeError(err?.message || null);
          setStatus('invalid_link');
        }
        return;
      }

      if (solveNum) {
        try {
          const targetNum = Number(solveNum);
          const inMemorySolves = useSmartCubeStore.getState().sessionSolves;
          let found = Array.isArray(inMemorySolves)
            ? inMemorySolves.find(s => Number(s?.solveNumber) === targetNum) || null
            : null;

          if (!found && Number.isInteger(targetNum) && targetNum > 0) {
            found = await getSmartCubeSolveByNumberAsync(targetNum);
          }

          if (cancelled) return;
          if (found) {
            setSolve(found);
            setSource('local');
            setStatus('ready');
          } else {
            setStatus('not_found');
          }
        } catch {
          if (cancelled) return;
          setStatus('not_found');
        }
        return;
      }

      setStatus('not_found');
    }

    loadSolve();
    return () => {
      cancelled = true;
    };
  }, [sharedDataParam, solveNum]);

  const analysis = useMemo(() => buildSolveAnalysis(solve), [solve]);
  const deepAnalysis = useMemo(() => {
    if (!solve) return null;
    if (solve.analysis && (solve.analysis.inefficiencies || solve.analysis.rotations || solve.analysis.detectedCases)) {
      return solve.analysis;
    }
    if (!Array.isArray(solve.moveTimings) || solve.moveTimings.length === 0) return null;
    try {
      return analyzeSmartCubeSolve({
        scramble: solve.scramble || '',
        moveHistory: solve.moveTimings,
        phaseSplits: solve.splits || {},
        crossFace: solve.crossFace || 'auto'
      });
    } catch {
      return null;
    }
  }, [solve]);
  const lookahead = useMemo(() => (solve ? computeLookaheadSummary(solve) : null), [solve]);
  const cfopMethod = useMemo(() => findMethodByKey('cfop3x3'), []);

  const solveKey = solve?.id || (solve?.solveNumber ? `num-${solve.solveNumber}` : '') || solve?.scramble || '';

  // Calcul asynchrone de la croix optimale (CN 6 faces & X-Cross) en Web Worker + cache par (solveKey:mode:face)
  useEffect(() => {
    if (!solve?.scramble) {
      setOptimalCross(null);
      setOptimalCrossLoading(false);
      setOptimalCrossError(null);
      return undefined;
    }

    const cacheKey = `${solveKey}:${crossMode}:${crossFaceSelection}`;
    const cached = optimalCrossCacheRef.current.get(cacheKey);
    if (cached) {
      setOptimalCross(cached);
      setOptimalCrossLoading(false);
      setOptimalCrossError(null);
      return undefined;
    }

    const persisted = solve.analysis?.optimalCross;
    const persistedMode = persisted?.mode === 'xcross' ? 'xcross' : 'cross';
    const persistedFace = persisted?.face || 'U';
    const matchesPersisted = Boolean(
      persisted &&
      Array.isArray(persisted.moves) &&
      persistedMode === crossMode &&
      persistedFace === crossFaceSelection &&
      (persistedMode !== 'xcross' || typeof persisted.found === 'boolean')
    );

    if (matchesPersisted) {
      optimalCrossCacheRef.current.set(cacheKey, persisted);
      setOptimalCross(persisted);
      setOptimalCrossLoading(false);
      setOptimalCrossError(null);
      return undefined;
    }

    let cancelled = false;
    setOptimalCross(null);
    setOptimalCrossLoading(true);
    setOptimalCrossError(null);

    solveOptimalCrossInWorker(solve.scramble, crossFaceSelection, {
      mode: crossMode,
      maxDepth: 9
    })
      .then((result) => {
        if (cancelled) return;
        optimalCrossCacheRef.current.set(cacheKey, result);
        setOptimalCross(result);
        setOptimalCrossLoading(false);
        if (
          source === 'local' &&
          solve.id &&
          !solve.analysis?.optimalCross &&
          crossMode === 'cross' &&
          crossFaceSelection === 'U'
        ) {
          attachOptimalCrossToSolve(solve.id, result);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setOptimalCrossError(err?.message || t('smartCube.optimalCross.error', 'Erreur de calcul'));
        setOptimalCrossLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    attachOptimalCrossToSolve,
    crossFaceSelection,
    crossMode,
    solve?.id,
    solve?.scramble,
    solve?.analysis?.optimalCross,
    solveKey,
    source,
    t
  ]);

  const formattedDate = useMemo(() => {
    const ts = getSolveTimestamp(solve);
    if (!ts || Number.isNaN(ts)) return null;
    try {
      return new Intl.DateTimeFormat(i18n.language === 'en' ? 'en-US' : 'fr-FR', {
        dateStyle: 'medium',
        timeStyle: 'short'
      }).format(new Date(ts));
    } catch {
      return null;
    }
  }, [i18n.language, solve]);

  const handleShare = () => {
    void shareSolve(solve);
  };

  const handleCopyScramble = () => {
    void copyScramble(solve?.scramble);
  };

  const focusClass = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9eb5aa]';

  const rightPanelHeader = analysis ? (
    <div className="flex flex-col gap-3">
      {/* Hero Metrics Card */}
      <div className="p-3.5 rounded-xl bg-[#202629] border border-[#394144] flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-[#94a3b8] uppercase font-bold">
              {t('smartCube.analysis.title', 'Détails de la résolution')}
            </span>
            {analysis.solve.penalty === '+2' && (
              <span className="px-1.5 py-0.5 rounded bg-amber-600/20 border border-amber-500/50 text-[10px] font-bold text-amber-300">
                +2
              </span>
            )}
            {isSolveDnf(analysis.solve) && (
              <span className="px-1.5 py-0.5 rounded bg-rose-600/20 border border-rose-500/50 text-[10px] font-bold text-rose-300">
                DNF
              </span>
            )}
          </div>
          <div className="text-3xl font-mono tabular-nums font-extrabold text-white mt-0.5">
            {formatSolveTime(analysis.totalMs, analysis.solve.penalty)}
          </div>
        </div>

        <div className="flex items-center gap-2 text-center">
          <div className="px-2.5 py-1.5 rounded-lg bg-[#252b2e] border border-[#394144]">
            <div className="text-[10px] text-[#94a3b8] uppercase font-bold">
              {t('smartCube.history.colSteps', 'Étapes')}
            </div>
            <div className="text-sm font-mono tabular-nums font-bold text-white">
              {analysis.moveCount}
            </div>
          </div>
          <div className="px-2.5 py-1.5 rounded-lg bg-[#252b2e] border border-[#394144]">
            <div className="text-[10px] text-[#94a3b8] uppercase font-bold">TPS</div>
            <div className="text-sm font-mono tabular-nums font-bold text-[#9eb5aa]">
              {analysis.tps.toFixed(2)}
            </div>
          </div>
          <div className="px-2.5 py-1.5 rounded-lg bg-[#252b2e] border border-[#394144]">
            <div className="text-[10px] text-[#94a3b8] uppercase font-bold">
              {t('smartCube.history.colFluency', 'Fluence')}
            </div>
            <div className="text-sm font-mono tabular-nums font-bold text-slate-200">
              {analysis.fluency}
            </div>
          </div>
        </div>
      </div>

      {/* CFOP Breakdown */}
      <div className="p-3.5 rounded-xl bg-[#202629] border border-[#394144] flex flex-col gap-2.5">
        <div className="text-xs font-bold uppercase tracking-wider text-[#9eb5aa]">
          {t('smartCube.cfop.title', 'Décomposition CFOP (Cross • F2L • OLL • PLL)')}
        </div>

        <div className="w-full h-2.5 rounded-full bg-[#252b2e] overflow-hidden flex border border-[#394144]">
          {analysis.breakdown.map(item => (
            item.pct > 0 && (
              <div
                key={item.phase}
                style={{ width: `${item.pct}%` }}
                className={`${PHASE_BAR_COLORS[item.phase]} h-full`}
              />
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
          {analysis.breakdown.map(item => (
            <div
              key={item.phase}
              className="grid grid-cols-4 items-center px-2.5 py-2 rounded-lg bg-[#252b2e] border border-[#394144]/70 font-mono tabular-nums text-xs"
            >
              <div className="flex items-center gap-2">
                <span className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold border ${PHASE_BADGE_STYLES[item.phase]}`}>
                  {item.shortLabel}
                </span>
                <span className="font-sans font-semibold text-slate-200">{item.name}</span>
              </div>
              <div className="text-right">
                <div className="font-bold text-white">
                  {item.skipped ? t('smartCube.cfop.skipped') : formatSplitSeconds(item.durationMs)}
                </div>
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
          <span className="text-[#94a3b8] font-semibold">
            {t('smartCube.analysis.pauses', 'Hésitations (>450ms)')}
          </span>
          {analysis.pauses.count === 0 ? (
            <span className="font-mono text-emerald-400 font-semibold">
              {t('smartCube.analysis.noPauses', 'Aucune pause')}
            </span>
          ) : (
            <span className="font-mono tabular-nums text-amber-300">
              {analysis.pauses.count} pause(s) • {(analysis.pauses.totalPauseMs / 1000).toFixed(2)}s
            </span>
          )}
        </div>

        <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[#252b2e] border border-[#394144] text-xs">
          <span className="text-[#94a3b8] font-semibold">
            {t('smartCube.analysis.regrips', 'Regrips détectés')}
          </span>
          {analysis.regrips.count === 0 ? (
            <span className="font-mono text-emerald-400 font-semibold">
              {t('smartCube.analysis.noRegrips', 'Aucun regrip détecté')}
            </span>
          ) : (
            <span className="font-mono tabular-nums text-sky-300">
              {analysis.regrips.count} regrip(s)
            </span>
          )}
        </div>
      </div>

      {/* F2L Pairs */}
      <F2LBreakdownView solve={analysis.solve} />

      {/* Lookahead, Inefficiencies, Rotations & Detected Cases */}
      {(lookahead || deepAnalysis) && (
        <div className="p-3.5 rounded-xl bg-[#202629] border border-[#394144] flex flex-col gap-2.5">
          <div className="text-xs font-bold uppercase tracking-wider text-[#9eb5aa]">
            {t('smartCube.analysis.efficiencyTitle', 'Lookahead & Efficacité')}
          </div>

          {lookahead && (lookahead.totalRecognitionMs > 0 || lookahead.totalExecutionMs > 0) && (
            <div className="grid grid-cols-3 gap-1.5 text-center font-mono text-xs">
              <div className="px-2 py-1.5 rounded-lg bg-[#252b2e] border border-[#394144]">
                <div className="font-sans text-[10px] text-[#94a3b8] uppercase font-bold">{t('smartCube.analysis.recognitionShort', 'Rec.')}</div>
                <div className="font-bold text-amber-300">{formatSplitSeconds(lookahead.totalRecognitionMs)}</div>
              </div>
              <div className="px-2 py-1.5 rounded-lg bg-[#252b2e] border border-[#394144]">
                <div className="font-sans text-[10px] text-[#94a3b8] uppercase font-bold">{t('smartCube.analysis.executionShort', 'Exéc.')}</div>
                <div className="font-bold text-emerald-400">{formatSplitSeconds(lookahead.totalExecutionMs)}</div>
              </div>
              <div className="px-2 py-1.5 rounded-lg bg-[#252b2e] border border-[#394144]">
                <div className="font-sans text-[10px] text-[#94a3b8] uppercase font-bold">{t('smartCube.analysis.ratio', 'Ratio Rec.')}</div>
                <div className="font-bold text-white">{Math.round(lookahead.recognitionRatio * 100)}%</div>
              </div>
            </div>
          )}

          {deepAnalysis?.inefficiencies && (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[#252b2e] border border-[#394144] text-xs">
                <span className="text-[#94a3b8] font-semibold">
                  {t('smartCube.analysis.inefficiencies', 'Coups annulés / redondants')}
                </span>
                {(deepAnalysis.inefficiencies.cancelledCount + deepAnalysis.inefficiencies.redundantCount) === 0 ? (
                  <span className="font-mono text-emerald-400 font-semibold">
                    {t('smartCube.analysis.none', 'Aucun')}
                  </span>
                ) : (
                  <span className="font-mono text-amber-300 font-bold">
                    {deepAnalysis.inefficiencies.cancelledCount} {t('smartCube.analysis.cancelled', 'annulés')} · {deepAnalysis.inefficiencies.redundantCount} {t('smartCube.analysis.redundant', 'redondants')}
                  </span>
                )}
              </div>
              {deepAnalysis.inefficiencies.redundantMoves?.length > 0 && (
                <div className="flex flex-wrap gap-1 px-1">
                  {deepAnalysis.inefficiencies.redundantMoves.map((item, idx) => (
                    <span
                      key={idx}
                      className={`px-1.5 py-0.5 rounded border font-mono text-[10px] font-bold ${
                        item.type === 'cancel'
                          ? 'bg-rose-950/50 border-rose-700/60 text-rose-200'
                          : 'bg-amber-950/50 border-amber-700/60 text-amber-200'
                      }`}
                    >
                      #{item.index + 1}: {item.moves.join(' ')}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {deepAnalysis?.rotations && (
            <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[#252b2e] border border-[#394144] text-xs">
              <span className="text-[#94a3b8] font-semibold">
                {t('smartCube.analysis.rotations', 'Rotations (x, y, z)')}
              </span>
              <span className={`font-mono font-bold ${deepAnalysis.rotations.f2lCount >= 3 ? 'text-amber-300' : 'text-slate-200'}`}>
                {deepAnalysis.rotations.count} ({deepAnalysis.rotations.f2lCount} F2L)
              </span>
            </div>
          )}

          {deepAnalysis?.detectedCases && (deepAnalysis.detectedCases.ollId || deepAnalysis.detectedCases.pllId) && cfopMethod && (
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              {deepAnalysis.detectedCases.ollId && (
                <Link
                  to={paths.method(cfopMethod, 'oll')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#363222] border border-[#6b6036] hover:border-amber-300 font-mono text-[11px] font-bold text-amber-200"
                >
                  <span>OLL</span>
                  <span className="text-white">{getCfopCaseDisplayName(deepAnalysis.detectedCases.ollId, t)}</span>
                </Link>
              )}
              {deepAnalysis.detectedCases.pllId && (
                <Link
                  to={paths.method(cfopMethod, 'pll')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#2e2a3a] border border-[#574c75] hover:border-violet-300 font-mono text-[11px] font-bold text-violet-200"
                >
                  <span>PLL</span>
                  <span className="text-white">{getCfopCaseDisplayName(deepAnalysis.detectedCases.pllId, t)}</span>
                </Link>
              )}
            </div>
          )}
        </div>
      )}

      {/* Optimal Cross / Color-Neutral / X-Cross 3D Comparison */}
      {analysis.solve.scramble && (
        <OptimalCrossPlayer
          scramble={analysis.solve.scramble}
          userCrossMovesCount={analysis.breakdown.find(b => b.phase === 'cross')?.moves ?? null}
          optimalCross={optimalCross}
          isLoading={optimalCrossLoading}
          error={optimalCrossError}
          enableColorNeutral={true}
          selectedFace={crossFaceSelection}
          onSelectFace={setCrossFaceSelection}
          crossMode={crossMode}
          onSelectMode={setCrossMode}
        />
      )}

      {/* WCA Scramble */}
      {analysis.solve.scramble && (
        <div className="p-3.5 rounded-xl bg-[#202629] border border-[#394144] flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#94a3b8]">
              {t('smartCube.telemetry.scramble', 'Mélange random-state')}
            </span>
            <button
              type="button"
              onClick={handleCopyScramble}
              aria-live="polite"
              className={`min-h-11 sm:min-h-8 inline-flex items-center gap-1.5 px-3 sm:px-2.5 py-1 rounded bg-[#252b2e] border border-[#394144] hover:border-[#9eb5aa] text-[11px] font-semibold text-[#f0f1ed] cursor-pointer ${focusClass}`}
            >
              {scrambleCopied ? <Check size={12} /> : <Paper size={12} />}
              <span>{scrambleCopied ? t('smartCube.replay.copied', 'Copié') : t('smartCube.replay.copy', 'Copier')}</span>
            </button>
          </div>
          {scrambleCopyError && (
            <p role="alert" className="text-[11px] text-rose-300">
              {scrambleCopyError}
            </p>
          )}
          <div className="font-mono text-xs sm:text-sm text-slate-200 select-text break-words">
            {analysis.solve.scramble}
          </div>
        </div>
      )}
    </div>
  ) : null;

  return (
    <div className="min-h-[100dvh] w-full bg-[#1b2023] text-[#f0f1ed] flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-2 px-3 sm:px-6 min-h-14 py-2 bg-[#202629] border-b border-[#394144]">
        <div className="flex items-center gap-2.5 min-w-0">
          <BackButton
            to={paths.smartCubeAnalytics()}
            label={t('smartCube.analytics.backLabel', 'Analyse')}
          />

          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <h1 className="text-sm sm:text-base font-extrabold text-white truncate">
              {t('smartCube.replay.title', 'Replay 3D du solve')}
            </h1>

            {solve?.solveNumber && (
              <span className="px-2 py-0.5 rounded-full bg-[#252b2e] border border-[#41494c] font-mono tabular-nums text-xs font-bold text-[#9eb5aa]">
                #{solve.solveNumber}
              </span>
            )}

            {source === 'shared' && (
              <span className="px-2 py-0.5 rounded-full bg-sky-950/60 border border-sky-700/50 text-[11px] font-semibold text-sky-300">
                {t('smartCube.replay.sharedBadge', 'Replay partagé')}
              </span>
            )}

            {formattedDate && (
              <span className="hidden md:inline text-xs text-[#94a3b8]">
                {formattedDate}
              </span>
            )}
          </div>
        </div>

        {status === 'ready' && solve && (
          <button
            type="button"
            onClick={handleShare}
            aria-live="polite"
            className={`min-h-11 sm:min-h-9 inline-flex items-center justify-center gap-1.5 px-3.5 rounded-lg bg-[#9eb5aa] hover:bg-[#b9c9bf] text-[#1b2023] text-xs font-bold cursor-pointer transition-colors shrink-0 ${focusClass}`}
          >
            {shareCopied ? <Check size={15} /> : <LinkIcon size={15} />}
            <span>
              {shareCopied
                ? t('smartCube.replay.linkCopied', 'Lien copié !')
                : t('smartCube.replay.share', 'Partager')}
            </span>
          </button>
        )}
      </header>

      {/* Body */}
      <main className="flex-1 w-full max-w-6xl mx-auto p-3 sm:p-5">
        {shareError && (
          <div role="alert" className="mb-3 rounded-lg border border-rose-700/60 bg-rose-950/50 px-3 py-2 text-xs text-rose-200 flex items-center gap-2">
            <AlertTriangle size={14} className="shrink-0" />
            <span>{shareError}</span>
          </div>
        )}

        {status === 'loading' && (
          <div className="rounded-xl bg-[#202629] border border-[#394144] p-8 text-center text-sm text-[#94a3b8]">
            {t('smartCube.replay.loading', 'Chargement du replay...')}
          </div>
        )}

        {(status === 'not_found' || status === 'invalid_link') && (
          <div className="max-w-lg mx-auto mt-8 rounded-xl bg-[#202629] border border-[#394144] p-6 flex flex-col items-center text-center gap-4">
            <div className="w-11 h-11 rounded-full bg-amber-500/15 border border-amber-500/40 flex items-center justify-center text-amber-300">
              <AlertTriangle size={22} />
            </div>
            <div className="flex flex-col gap-1">
              <h2 className="text-base font-bold text-white">
                {status === 'invalid_link'
                  ? t('smartCube.replay.invalidLinkTitle', 'Lien de replay invalide')
                  : t('smartCube.replay.notFoundTitle', 'Résolution introuvable')}
              </h2>
              <p className="text-xs sm:text-sm text-[#94a3b8]">
                {status === 'invalid_link'
                  ? (decodeError || t('smartCube.replay.invalidLinkDesc', 'Ce lien partagé est corrompu ou incomplet.'))
                  : t('smartCube.replay.notFoundDesc', 'Cette résolution n’existe pas dans l’historique local de ce navigateur.')}
              </p>
            </div>
            <Link
              to={paths.smartCubeAnalytics()}
              className={`min-h-11 inline-flex items-center justify-center gap-2 px-4 rounded-lg bg-[#9eb5aa] hover:bg-[#b9c9bf] text-xs font-bold text-[#1b2023] ${focusClass}`}
            >
              <ArrowLeft size={15} />
              <span>{t('smartCube.analytics.backLabel', 'Retour à l’analyse')}</span>
            </Link>
          </div>
        )}

        {status === 'ready' && solve && (
          <SolveReplayPlayer
            solve={solve}
            layout="split"
            enableKeyboardShortcuts={true}
            rightPanelHeader={rightPanelHeader}
          />
        )}
      </main>
    </div>
  );
}

export default SmartCubeReplayPage;
