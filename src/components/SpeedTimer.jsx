// src/components/SpeedTimer.jsx
import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import '../styles/speedTimer.css';
import { useTranslation } from 'react-i18next';
import {
  Trash,
  ChevronLeft,
  ChevronRight,
  Paper,
  Check,
  Clock,
  Info,
  Cross,
  ArrowDownBox,
  ArrowUpBox,
  Sparkles
} from '@getpapillon/papicons';
import { createCaseCubies, getStickerColor } from '../utils/algoParser';
import { playTimerBeep } from '../utils/audioSystem';
import { PbCardModal } from './PbCardModal';
import { BackButton } from './BackButton';
import { formatTimerValue } from '../utils/timerUtils';
import { PUZZLE_TYPES, generateRandomStateScramble } from '../utils/scrambleGenerator';
import { SPEED_TIMER_STORAGE_KEY, importCsTimerToSessions } from '../utils/timer/csTimerImport';

const STORAGE_KEY = SPEED_TIMER_STORAGE_KEY;

function readImportFileText(file) {
  if (!file) return Promise.resolve('');
  if (typeof file.text === 'function') {
    return file.text();
  }
  if (typeof FileReader !== 'undefined') {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
      reader.onerror = () => reject(reader.error || new Error('Unable to read file'));
      reader.readAsText(file);
    });
  }
  return new Response(file).text();
}

// Temps effectif d'un solve en ms (Infinity si DNF)
function getEffectiveTime(solve) {
  if (!solve) return null;
  if (solve.penalty === 'DNF') return Infinity;
  return solve.penalty === '+2' ? solve.time + 2000 : solve.time;
}

// Calcul officiel WCA d'une moyenne élaguée (ao5, ao12, ao50, ao100)
function computeTrimmedAverage(solvesSlice, expectedCount) {
  if (!solvesSlice || solvesSlice.length < expectedCount) return null;
  const window = solvesSlice.slice(0, expectedCount);
  const values = window.map(getEffectiveTime);
  const trimCount = Math.ceil(expectedCount * 0.05);
  const dnfCount = values.filter(v => v === Infinity).length;

  if (dnfCount > trimCount) return 'DNF';

  const sorted = [...values].sort((a, b) => a - b);
  const trimmed = sorted.slice(trimCount, expectedCount - trimCount);
  const sum = trimmed.reduce((acc, v) => acc + v, 0);
  return sum / trimmed.length;
}

// Calcul d'une moyenne arithmétique simple (mo3)
function computeMeanOf3(solvesSlice) {
  if (!solvesSlice || solvesSlice.length < 3) return null;
  const window = solvesSlice.slice(0, 3);
  const values = window.map(getEffectiveTime);
  if (values.some(v => v === Infinity)) return 'DNF';
  return (values[0] + values[1] + values[2]) / 3;
}

// Aperçu 2D du patron du mélange (Blanc en haut, Vert devant)
function ScrambleNetPreview({ size, scramble }) {
  const cubies = useMemo(
    () =>
      createCaseCubies({
        size,
        alg: '',
        setup: scramble,
        yellowTop: false,
        maskMode: 'full',
        applySetup: true
      }),
    [size, scramble]
  );

  const outer = (size - 1) / 2;
  const coords = Array.from({ length: size }, (_, i) => i - outer);
  const cell = size === 5 ? 9 : size === 4 ? 11 : size === 2 ? 20 : 14;
  const facePx = size * cell;
  const gap = 4;

  const getFaceColorMatrix = faceId => {
    const rows = [];
    for (let r = 0; r < size; r++) {
      const rowColors = [];
      for (let c = 0; c < size; c++) {
        let color = '#525866';
        if (faceId === 'U') {
          color = getStickerColor(cubies, coords[c], outer, coords[r], 0, 1, 0);
        } else if (faceId === 'D') {
          color = getStickerColor(cubies, coords[c], -outer, coords[size - 1 - r], 0, -1, 0);
        } else if (faceId === 'F') {
          color = getStickerColor(cubies, coords[c], coords[size - 1 - r], outer, 0, 0, 1);
        } else if (faceId === 'B') {
          color = getStickerColor(cubies, coords[size - 1 - c], coords[size - 1 - r], -outer, 0, 0, -1);
        } else if (faceId === 'L') {
          color = getStickerColor(cubies, -outer, coords[size - 1 - r], coords[c], -1, 0, 0);
        } else if (faceId === 'R') {
          color = getStickerColor(cubies, outer, coords[size - 1 - r], coords[size - 1 - c], 1, 0, 0);
        }
        rowColors.push(color);
      }
      rows.push(rowColors);
    }
    return rows;
  };

  const facesLayout = [
    { id: 'U', row: 0, col: 1 },
    { id: 'L', row: 1, col: 0 },
    { id: 'F', row: 1, col: 1 },
    { id: 'R', row: 1, col: 2 },
    { id: 'B', row: 1, col: 3 },
    { id: 'D', row: 2, col: 1 }
  ];

  const width = 4 * facePx + 3 * gap + 12;
  const height = 3 * facePx + 2 * gap + 12;

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      {facesLayout.map(f => {
        const matrix = getFaceColorMatrix(f.id);
        const fx = 6 + f.col * (facePx + gap);
        const fy = 6 + f.row * (facePx + gap);
        return (
          <g key={f.id} transform={`translate(${fx}, ${fy})`}>
            {matrix.map((rowArr, r) =>
              rowArr.map((colHex, c) => (
                <rect
                  key={`${r}_${c}`}
                  x={c * cell}
                  y={r * cell}
                  width={cell}
                  height={cell}
                  fill={colHex}
                  stroke="#0f172a"
                  strokeWidth="1.4"
                  rx="1.5"
                />
              ))
            )}
          </g>
        );
      })}
    </svg>
  );
}

export function SpeedTimer({ onBack }) {
  const { t } = useTranslation();
  const [puzzleId, setPuzzleId] = useState('3x3x3');
  const [sessionId, setSessionId] = useState('1');
  const [showPreview, setShowPreview] = useState(true);
  const [copied, setCopied] = useState(false);
  const [isPbModalOpen, setIsPbModalOpen] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  const [sessionLoadResult] = useState(() => {
    try {
      return { sessions: JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'), error: false };
    } catch (error) {
      console.error('Unable to read timer sessions from local storage:', error);
      return { sessions: {}, error: true };
    }
  });
  // Historique des mélanges pour supporter "last / next scramble" comme sur csTimer
  const [scrambleState, setScrambleState] = useState({ history: [], index: 0 });
  const scrambleHistory = scrambleState.history;
  const scrambleIdx = scrambleState.index;
  const currentScramble = scrambleHistory[scrambleIdx] || '';
  const [isScrambleLoading, setIsScrambleLoading] = useState(true);
  const [hasScrambleError, setHasScrambleError] = useState(false);
  const scrambleRequestIdRef = useRef(0);

  // Sessions sauvegardées dans localStorage
  const [allSessions, setAllSessions] = useState(sessionLoadResult.sessions);
  const [sessionStorageError, setSessionStorageError] = useState(sessionLoadResult.error);
  const [importFeedback, setImportFeedback] = useState(null);
  const fileInputRef = useRef(null);
  const hasMountedSessionsRef = useRef(false);

  useEffect(() => {
    if (!hasMountedSessionsRef.current) {
      hasMountedSessionsRef.current = true;
      return;
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(allSessions));
      setSessionStorageError(false);
    } catch (error) {
      console.error('Unable to save timer sessions to local storage:', error);
      setSessionStorageError(true);
    }
  }, [allSessions]);

  const sessionKey = `${puzzleId}_s${sessionId}`;
  // Liste des solves du plus récent (index 0) au plus ancien
  const solves = useMemo(() => allSessions[sessionKey] || [], [allSessions, sessionKey]);

  const sessionOptions = useMemo(() => {
    const baseIds = ['1', '2', '3'];
    const extraIds = [];
    const prefix = `${puzzleId}_s`;
    for (const key of Object.keys(allSessions || {})) {
      if (!key.startsWith(prefix)) continue;
      const suffix = key.slice(prefix.length);
      if (/^\d+$/.test(suffix) && !baseIds.includes(suffix)) {
        extraIds.push(suffix);
      }
    }
    extraIds.sort((a, b) => Number(a) - Number(b));
    return [...baseIds, ...extraIds];
  }, [allSessions, puzzleId]);

  // États du chronomètre : 'idle' | 'holding' | 'ready' | 'running'
  const [timerStatus, setTimerStatus] = useState('idle');
  const [displayTime, setDisplayTime] = useState(0);

  const statusRef = useRef('idle');
  const updateTimerStatus = useCallback(nextStatus => {
    statusRef.current = nextStatus;
    setTimerStatus(nextStatus);
  }, []);

  const holdTimeoutRef = useRef(null);
  const startTimeRef = useRef(0);
  const rafRef = useRef(null);
  const justStoppedRef = useRef(false);
  const activePointerIdRef = useRef(null);

  const requestScramble = useCallback(async (targetPuzzle, replaceHistory = false) => {
    const requestId = ++scrambleRequestIdRef.current;
    setIsScrambleLoading(true);
    setHasScrambleError(false);
    try {
      const scramble = await generateRandomStateScramble(targetPuzzle);
      if (requestId !== scrambleRequestIdRef.current) return;
      if (replaceHistory) {
        setScrambleState({ history: [scramble], index: 0 });
      } else {
        setScrambleState(prev => {
          const nextHistory = [...prev.history, scramble];
          return { history: nextHistory, index: nextHistory.length - 1 };
        });
      }
    } catch (error) {
      console.error('Unable to generate a random-state timer scramble:', error);
      if (requestId === scrambleRequestIdRef.current) {
        setHasScrambleError(true);
      }
    } finally {
      if (requestId === scrambleRequestIdRef.current) setIsScrambleLoading(false);
    }
  }, []);

  useEffect(() => {
    void requestScramble('3x3x3', true);
    return () => {
      scrambleRequestIdRef.current += 1;
    };
  }, [requestScramble]);

  const nextScramble = useCallback(() => {
    if (isScrambleLoading) return;
    if (scrambleIdx < scrambleHistory.length - 1) {
      setScrambleState(prev => ({
        ...prev,
        index: Math.min(prev.history.length - 1, prev.index + 1)
      }));
      return;
    }
    void requestScramble(puzzleId);
  }, [isScrambleLoading, puzzleId, requestScramble, scrambleIdx, scrambleHistory.length]);

  const handlePuzzleChange = newPuzzleId => {
    setPuzzleId(newPuzzleId);
    if (!['1', '2', '3'].includes(sessionId) && !allSessions[`${newPuzzleId}_s${sessionId}`]) {
      setSessionId('1');
    }
    setScrambleState({ history: [], index: 0 });
    setDisplayTime(0);
    void requestScramble(newPuzzleId, true);
  };

  // Boucle de rafraîchissement haute précision pendant la résolution
  useEffect(() => {
    if (timerStatus === 'running') {
      const update = () => {
        setDisplayTime(performance.now() - startTimeRef.current);
        rafRef.current = requestAnimationFrame(update);
      };
      rafRef.current = requestAnimationFrame(update);
      return () => cancelAnimationFrame(rafRef.current);
    }
  }, [timerStatus]);

  const stopTimer = useCallback(() => {
    playTimerBeep('stop');
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    clearTimeout(holdTimeoutRef.current);
    const finalMs = Math.max(10, Math.round(performance.now() - startTimeRef.current));
    setDisplayTime(finalMs);
    updateTimerStatus('idle');
    justStoppedRef.current = true;

    const newSolve = {
      id: Date.now().toString(),
      time: finalMs,
      penalty: null,
      scramble: currentScramble,
      date: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setAllSessions(prev => ({
      ...prev,
      [sessionKey]: [newSolve, ...(prev[sessionKey] || [])]
    }));

    // Génère automatiquement le mélange suivant
    void requestScramble(puzzleId);
  }, [currentScramble, puzzleId, requestScramble, sessionKey, updateTimerStatus]);

  const beginHold = useCallback(() => {
    if (isScrambleLoading || !currentScramble) return;
    if (statusRef.current === 'running') {
      stopTimer();
      return;
    }

    // Réinitialise tout reliquat d'un arrêt précédent dont le pointerup aurait été annulé
    justStoppedRef.current = false;
    setIsDrawerOpen(false);

    updateTimerStatus('holding');
    setDisplayTime(0);

    clearTimeout(holdTimeoutRef.current);
    holdTimeoutRef.current = setTimeout(() => {
      if (statusRef.current === 'holding') {
        updateTimerStatus('ready');
      }
    }, 300);
  }, [currentScramble, isScrambleLoading, stopTimer, updateTimerStatus]);

  const releaseHold = useCallback(() => {
    clearTimeout(holdTimeoutRef.current);

    if (justStoppedRef.current) {
      justStoppedRef.current = false;
      if (statusRef.current === 'holding' || statusRef.current === 'ready') {
        updateTimerStatus('idle');
      }
      return;
    }

    if (statusRef.current === 'ready') {
      playTimerBeep('start');
      startTimeRef.current = performance.now();
      updateTimerStatus('running');
    } else if (statusRef.current === 'holding') {
      updateTimerStatus('idle');
    }
  }, [updateTimerStatus]);

  const cancelHold = useCallback(() => {
    clearTimeout(holdTimeoutRef.current);
    justStoppedRef.current = false;
    activePointerIdRef.current = null;
    if (statusRef.current === 'holding' || statusRef.current === 'ready') {
      updateTimerStatus('idle');
    }
  }, [updateTimerStatus]);

  // Gestion de la barre Espace (comme sur csTimer) et touche Échap
  useEffect(() => {
    const onKeyDown = e => {
      if (e.key === 'Escape' && isDrawerOpen) {
        setIsDrawerOpen(false);
        return;
      }
      if (isPbModalOpen) return;
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;

      if (statusRef.current === 'running' && e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        stopTimer();
        return;
      }

      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        if (document.activeElement && document.activeElement.tagName === 'BUTTON') {
          document.activeElement.blur();
        }
        beginHold();
      }
    };

    const onKeyUp = e => {
      if (e.code === 'Space') {
        e.preventDefault();
        releaseHold();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [beginHold, releaseHold, stopTimer, isPbModalOpen, isDrawerOpen]);

  // Gestion des pénalités (+2, DNF, Supprimer)
  const togglePenalty = (solveId, penaltyType) => {
    setAllSessions(prev => {
      const list = prev[sessionKey] || [];
      return {
        ...prev,
        [sessionKey]: list.map(s =>
          s.id === solveId
            ? { ...s, penalty: s.penalty === penaltyType ? null : penaltyType }
            : s
        )
      };
    });
  };

  const deleteSolve = solveId => {
    setAllSessions(prev => {
      const list = prev[sessionKey] || [];
      return {
        ...prev,
        [sessionKey]: list.filter(s => s.id !== solveId)
      };
    });
  };

  const clearCurrentSession = () => {
    if (!window.confirm(t('timer.clearConfirm'))) return;
    setAllSessions(prev => ({
      ...prev,
      [sessionKey]: []
    }));
    setDisplayTime(0);
  };

  // Calcul des statistiques en temps réel (Current & Best pour time, mo3, ao5, ao12)
  const stats = useMemo(() => {
    const count = solves.length;
    const validSolves = solves.filter(s => s.penalty !== 'DNF');

    // Moyenne globale de la session
    const sessionMean =
      validSolves.length > 0
        ? validSolves.reduce((acc, s) => acc + getEffectiveTime(s), 0) / validSolves.length
        : null;

    // Calcul pour chaque solve de son ao5, ao12, ao50 et ao100 à cet instant
    const solvesWithAverages = solves.map((s, idx) => {
      const sliceFromHere = solves.slice(idx);
      return {
        ...s,
        mo3: computeMeanOf3(sliceFromHere),
        ao5: computeTrimmedAverage(sliceFromHere, 5),
        ao12: computeTrimmedAverage(sliceFromHere, 12),
        ao50: computeTrimmedAverage(sliceFromHere, 50),
        ao100: computeTrimmedAverage(sliceFromHere, 100)
      };
    });

    const currentSolve = solvesWithAverages[0] || null;

    const getBestMetric = key => {
      const numericVals = solvesWithAverages
        .map(s => (key === 'time' ? getEffectiveTime(s) : s[key]))
        .filter(v => typeof v === 'number' && v !== Infinity);
      return numericVals.length > 0 ? Math.min(...numericVals) : null;
    };

    return {
      totalCount: count,
      validCount: validSolves.length,
      sessionMean,
      solvesWithAverages,
      current: {
        time: currentSolve ? getEffectiveTime(currentSolve) : null,
        timePenalty: currentSolve ? currentSolve.penalty : null,
        mo3: currentSolve ? currentSolve.mo3 : null,
        ao5: currentSolve ? currentSolve.ao5 : null,
        ao12: currentSolve ? currentSolve.ao12 : null,
        ao50: currentSolve ? currentSolve.ao50 : null,
        ao100: currentSolve ? currentSolve.ao100 : null
      },
      best: {
        time: getBestMetric('time'),
        mo3: getBestMetric('mo3'),
        ao5: getBestMetric('ao5'),
        ao12: getBestMetric('ao12'),
        ao50: getBestMetric('ao50'),
        ao100: getBestMetric('ao100')
      }
    };
  }, [solves]);

  const currentPuzzleObj = PUZZLE_TYPES.find(p => p.id === puzzleId) || PUZZLE_TYPES[1];
  const latestSolve = solves[0] || null;

  const handleCopyScramble = () => {
    if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText || !currentScramble) return;
    navigator.clipboard?.writeText(currentScramble)?.catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleExportCsTimer = () => {
    if (!solves || solves.length === 0) {
      alert(t('timer.noSolvesToExport'));
      return;
    }

    const csSolves = [...solves].reverse().map(s => {
      const penaltyCode = s.penalty === '+2' ? 2000 : s.penalty === 'DNF' ? -1 : 0;
      const timeMs = s.time;
      const timestampSec = Math.floor((Number(s.id) || Date.now()) / 1000);
      return [
        [penaltyCode, timeMs],
        s.scramble || '',
        '',
        timestampSec
      ];
    });

    const exportData = {
      [`session${sessionId}`]: csSolves,
      properties: {
        sessionData: JSON.stringify({
          [sessionId]: {
            name: `${puzzleId} - Session ${sessionId}`,
            opt: {}
          }
        })
      }
    };

    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `cstimer_export_${puzzleId}_session${sessionId}_${Date.now()}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleImportCsTimerFile = async event => {
    const inputEl = event.target;
    const file = inputEl?.files?.[0];
    if (!file) return;

    try {
      const rawText = await readImportFileText(file);
      const result = importCsTimerToSessions(allSessions, rawText, { defaultPuzzleId: puzzleId });

      setAllSessions(result.sessions);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(result.sessions));
        setSessionStorageError(false);
      } catch (storageError) {
        console.error('Unable to save imported timer sessions to local storage:', storageError);
        setSessionStorageError(true);
      }

      const currentPuzzlePrefix = `${puzzleId}_s`;
      const matchingCurrentPuzzleKeys = result.importedSessionKeys.filter(key =>
        key.startsWith(currentPuzzlePrefix)
      );
      if (matchingCurrentPuzzleKeys.length > 0 && !matchingCurrentPuzzleKeys.includes(sessionKey)) {
        const nextNum = matchingCurrentPuzzleKeys[0].slice(currentPuzzlePrefix.length);
        if (/^\d+$/.test(nextNum)) {
          setSessionId(nextNum);
        }
      }

      setImportFeedback({
        type: 'success',
        addedCount: result.addedCount,
        skippedCount: result.skippedCount,
        skippedUnsupportedSessions: result.skippedUnsupportedSessions
      });
    } catch (error) {
      console.error('Unable to import csTimer file:', error);
      setImportFeedback({
        type: 'error',
        message: error?.message || ''
      });
    } finally {
      if (inputEl) {
        inputEl.value = '';
      }
    }
  };

  return (
    <div className={`cstimer-layout status-${timerStatus} ${isDrawerOpen ? 'drawer-open' : ''}`}>
      {/* Backdrop mobile pour fermer le volet escamotable */}
      {isDrawerOpen && (
        <div
          className="cstimer-drawer-backdrop"
          onClick={() => setIsDrawerOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* PANNEAU LATÉRAL GAUCHE / VOLET MOBILE (Sessions, Tableau Current/Best & Historique façon csTimer) */}
      <aside className={`cstimer-sidebar ${isDrawerOpen ? 'is-open' : ''}`}>
        <div className="cstimer-brand-bar">
          <div className="cstimer-logo-badge">
            <Clock size={20} />
            <h1 className="sr-only">{t('timer.pageTitle', 'Chronomètre Rubik’s Cube')}</h1>
            <span>CubeTimer</span>
          </div>
          <div className="cstimer-brand-actions">
            <BackButton
              onClick={onBack}
              label={t('timer.menu')}
              title={t('timer.backToMenu')}
            />
            <button
              className="cstimer-mini-icon-btn cstimer-drawer-close-btn"
              onClick={() => setIsDrawerOpen(false)}
              title={t('timer.closeHistory')}
              aria-label={t('timer.closeHistory')}
            >
              <Cross size={16} />
            </button>
          </div>
        </div>

        {/* Sélecteur de Session */}
        <div className="cstimer-session-row">
          <label htmlFor="session-select" className="cstimer-session-label">
            {t('timer.session')}
          </label>
          <select
            id="session-select"
            className="cstimer-select"
            value={sessionId}
            onChange={e => setSessionId(e.target.value)}
          >
            {sessionOptions.map(id => {
              if (id === '1') {
                return (
                  <option key={id} value="1">
                    1 - {t('timer.session.standard')}
                  </option>
                );
              }
              if (id === '2') {
                return (
                  <option key={id} value="2">
                    2 - {t('timer.session.practice')}
                  </option>
                );
              }
              if (id === '3') {
                return (
                  <option key={id} value="3">
                    3 - {t('timer.session.warmup')}
                  </option>
                );
              }
              return (
                <option key={id} value={id}>
                  {id} - {t('timer.session.imported', { number: id, defaultValue: 'Session {{number}}' })}
                </option>
              );
            })}
          </select>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.txt,application/json,text/plain"
            className="sr-only"
            data-testid="cstimer-import-input"
            aria-label={t('timer.importCsTimer', { defaultValue: 'Importer depuis csTimer' })}
            onChange={handleImportCsTimerFile}
          />
          <button
            type="button"
            className="cstimer-mini-icon-btn"
            onClick={() => fileInputRef.current?.click()}
            title={t('timer.importCsTimer', { defaultValue: 'Importer depuis csTimer' })}
            aria-label={t('timer.importCsTimer', { defaultValue: 'Importer depuis csTimer' })}
          >
            <ArrowUpBox size={15} />
          </button>
          <button
            type="button"
            className="cstimer-mini-icon-btn"
            onClick={handleExportCsTimer}
            title={t('timer.exportCsTimer')}
          >
            <ArrowDownBox size={15} />
          </button>
          <button
            type="button"
            className="cstimer-mini-icon-btn"
            onClick={() => setIsPbModalOpen(true)}
            title={t('timer.pbCard.buttonTooltip', { defaultValue: 'Partager la carte de record' })}
          >
            <Sparkles size={15} />
          </button>
          <button
            type="button"
            className="cstimer-mini-icon-btn danger"
            onClick={clearCurrentSession}
            title={t('timer.clearSession')}
          >
            <Trash size={15} />
          </button>
        </div>

        {importFeedback && (
          <div
            className={
              importFeedback.type === 'error' ? 'cstimer-storage-alert' : 'cstimer-import-status'
            }
            data-testid="cstimer-import-feedback"
            role={importFeedback.type === 'error' ? 'alert' : 'status'}
            aria-live={importFeedback.type === 'error' ? 'assertive' : 'polite'}
            style={
              importFeedback.type === 'error'
                ? undefined
                : {
                    padding: '0.45rem 0.65rem',
                    border: '1px solid #4b5a53',
                    borderRadius: '6px',
                    background: '#252b2e',
                    color: '#d1fae5',
                    fontSize: '0.78rem',
                    lineHeight: 1.35
                  }
            }
          >
            {importFeedback.type === 'error'
              ? t('timer.importCsTimerError', {
                  defaultValue: 'Import csTimer impossible : fichier JSON invalide ou vide.'
                })
              : [
                  t('timer.importCsTimerSuccess', {
                    added: importFeedback.addedCount,
                    skipped: importFeedback.skippedCount,
                    defaultValue:
                      'Import csTimer : {{added}} ajoutée(s), {{skipped}} doublon(s) ignoré(s).'
                  }),
                  importFeedback.skippedUnsupportedSessions > 0
                    ? t('timer.importCsTimerUnsupported', {
                        count: importFeedback.skippedUnsupportedSessions,
                        defaultValue: '{{count}} session(s) non supportée(s) ignorée(s).'
                      })
                    : null
                ]
                  .filter(Boolean)
                  .join(' ')}
          </div>
        )}

        {/* Tableau récapitulatif Current / Best (time, mo3, ao5, ao12, ao50, ao100) */}
        <div className="cstimer-summary-card">
          <table className="cstimer-summary-table">
            <thead>
              <tr>
                <th></th>
                <th>{t('timer.current')}</th>
                <th>{t('timer.best')}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="metric-name">{t('timer.metric.time')}</td>
                <td className="metric-val">
                  {latestSolve ? formatTimerValue(latestSolve.time, latestSolve.penalty) : '-'}
                </td>
                <td className="metric-val best">
                  {stats.best.time !== null ? formatTimerValue(stats.best.time) : '-'}
                </td>
              </tr>
              {[
                { key: 'mo3', label: t('timer.metric.mo3') },
                { key: 'ao5', label: t('timer.metric.ao5') },
                { key: 'ao12', label: t('timer.metric.ao12') },
                { key: 'ao50', label: t('timer.metric.ao50', 'ao50') },
                { key: 'ao100', label: t('timer.metric.ao100', 'ao100') }
              ].map(({ key, label }) => (
                <tr key={key}>
                  <td className="metric-name">{label}</td>
                  <td className="metric-val">
                    {stats.current[key] === 'DNF'
                      ? 'DNF'
                      : stats.current[key] !== null
                      ? formatTimerValue(stats.current[key])
                      : '-'}
                  </td>
                  <td className="metric-val best">
                    {stats.best[key] !== null ? formatTimerValue(stats.best[key]) : '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="cstimer-solve-mean-box">
            <div>
              {t('timer.solves')} <strong>{stats.validCount}/{stats.totalCount}</strong>
            </div>
            <div>
              {t('timer.mean')}{' '}
              <strong>
                {stats.sessionMean !== null ? formatTimerValue(stats.sessionMean) : 'DNF'}
              </strong>
            </div>
          </div>
        </div>

        {/* Liste de l'historique des temps (time | ao5 | ao12) */}
        <div className="cstimer-history-wrapper">
          <table className="cstimer-history-table">
            <thead>
              <tr>
                <th>#</th>
                <th>{t('timer.metric.time')}</th>
                <th>{t('timer.metric.ao5')}</th>
                <th>{t('timer.metric.ao12')}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {stats.solvesWithAverages.length === 0 ? (
                <tr>
                  <td colSpan={5} className="cstimer-empty-history">
                    {t('timer.emptyHistory')}
                  </td>
                </tr>
              ) : (
                stats.solvesWithAverages.map((item, idx) => {
                  const num = stats.totalCount - idx;
                  return (
                    <tr key={item.id}>
                      <td className="hist-num">{num}</td>
                      <td className="hist-time">
                        {formatTimerValue(item.time, item.penalty)}
                      </td>
                      <td className="hist-avg">
                        {item.ao5 === 'DNF'
                          ? 'DNF'
                          : item.ao5 !== null
                          ? formatTimerValue(item.ao5)
                          : '-'}
                      </td>
                      <td className="hist-avg">
                        {item.ao12 === 'DNF'
                          ? 'DNF'
                          : item.ao12 !== null
                          ? formatTimerValue(item.ao12)
                          : '-'}
                      </td>
                      <td className="hist-actions">
                        <button
                          className={`hist-pen-btn ${item.penalty === '+2' ? 'active' : ''}`}
                          onClick={() => togglePenalty(item.id, '+2')}
                          title={t('timer.penaltyPlus2')}
                        >
                          +2
                        </button>
                        <button
                          className={`hist-pen-btn dnf ${item.penalty === 'DNF' ? 'active' : ''}`}
                          onClick={() => togglePenalty(item.id, 'DNF')}
                          title="DNF"
                        >
                          DNF
                        </button>
                        <button
                          className="hist-del-btn"
                          onClick={() => deleteSolve(item.id)}
                          title={t('timer.deleteTime')}
                        >
                          <Cross size={13} />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </aside>

      {/* ZONE PRINCIPALE : BARRE DE MÉLANGE EN HAUT + CHRONOMÈTRE GÉANT AU CENTRE */}
      <div
        className="cstimer-main"
        onPointerDown={e => {
          if (statusRef.current === 'running' && !e.target.closest('.cstimer-arena')) {
            e.preventDefault();
            stopTimer();
          }
        }}
      >
        {/* Barre supérieure du mélange WCA */}
        <header className="cstimer-scramble-bar">
          <div className="cstimer-scramble-controls">
            <BackButton
              onClick={onBack}
              label={t('timer.menu')}
              title={t('timer.backToMenu')}
              ariaLabel={t('timer.backToMenu')}
              compactOnMobile
              className="cstimer-mobile-only-btn"
            />

            <span className="cstimer-scramble-source-badge" title={t('timer.randomStateGenerator')}>
              {t('timer.randomStateBadge')}
            </span>
            <select
              className="cstimer-select"
              value={puzzleId}
              disabled={isScrambleLoading || timerStatus !== 'idle'}
              onChange={e => handlePuzzleChange(e.target.value)}
            >
              {PUZZLE_TYPES.map(p => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>

            <div className="cstimer-scramble-nav">
              <button
                className="cstimer-nav-link"
                disabled={scrambleIdx <= 0 || isScrambleLoading}
                onClick={() =>
                  setScrambleState(prev => ({ ...prev, index: Math.max(0, prev.index - 1) }))
                }
                title={t('timer.previousScramble')}
              >
                <ChevronLeft size={15} />
                <span className="cstimer-nav-label">{t('timer.previousScramble')}</span>
              </button>
              <span className="cstimer-nav-sep">/</span>
              <button
                className="cstimer-nav-link accent"
                onClick={() => nextScramble()}
                disabled={isScrambleLoading}
                title={t('timer.nextScramble')}
              >
                <span className="cstimer-nav-label">{t('timer.nextScramble')}</span>
                <ChevronRight size={15} />
              </button>
            </div>

            <button
              className="cstimer-mini-icon-btn"
              onClick={handleCopyScramble}
              disabled={isScrambleLoading || !currentScramble}
              title={t('timer.copyScramble')}
            >
              {copied ? <Check size={15} /> : <Paper size={15} />}
            </button>

            <button
              className="cstimer-mini-icon-btn cstimer-desktop-only-btn"
              onClick={() => setShowPreview(v => !v)}
              title={showPreview ? t('timer.hidePreview') : t('timer.showPreview')}
            >
              {showPreview ? <Cross size={15} /> : <Info size={15} />}
            </button>

            <button
              className="cstimer-drawer-toggle-btn cstimer-mobile-only-btn"
              onClick={() => setIsDrawerOpen(v => !v)}
              title={t('timer.openHistory')}
              aria-expanded={isDrawerOpen}
            >
              <Clock size={15} />
              <span className="cstimer-solve-count-badge">{stats.totalCount}</span>
            </button>
          </div>

          <div className="cstimer-scramble-text" aria-busy={isScrambleLoading}>
            {currentScramble || (isScrambleLoading ? t('timer.scrambleLoading') : '')}
          </div>
          {hasScrambleError && (
            <div className="cstimer-scramble-error" role="alert" aria-live="assertive">
              <span>{t('timer.scrambleError')}</span>
              <button
                type="button"
                className="cstimer-retry-btn"
                onClick={() => void requestScramble(puzzleId, true)}
                disabled={isScrambleLoading}
              >
                {t('timer.retryScramble')}
              </button>
            </div>
          )}
          {sessionStorageError && (
            <div className="cstimer-storage-alert" role="alert" aria-live="assertive">
              {t('timer.storageError')}
            </div>
          )}
          <div className="sr-only" role="status" aria-live="polite">
            {isScrambleLoading ? t('timer.scrambleLoading') : ''}
          </div>
        </header>

        {/* Zone interactive du chronomètre (Cliquer/Maintenir ou Barre Espace) */}
        <main
          className={`cstimer-arena status-${timerStatus}`}
          onContextMenu={e => e.preventDefault()}
          onPointerDown={e => {
            if (e.target.closest('button')) return;
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            if (
              statusRef.current !== 'running' &&
              activePointerIdRef.current !== null &&
              (statusRef.current === 'holding' || statusRef.current === 'ready')
            ) {
              return;
            }
            activePointerIdRef.current = e.pointerId;
            try {
              e.currentTarget.setPointerCapture?.(e.pointerId);
            } catch {
              // ignore pointer capture errors on synthetic events
            }
            beginHold();
          }}
          onPointerUp={e => {
            if (e.target.closest('button')) return;
            if (
              activePointerIdRef.current !== null &&
              e.pointerId !== activePointerIdRef.current
            ) {
              return;
            }
            activePointerIdRef.current = null;
            releaseHold();
          }}
          onPointerCancel={() => {
            cancelHold();
          }}
        >
          <div className="cstimer-center-stack">
            <div className={`cstimer-giant-digits status-${timerStatus}`}>
              {timerStatus === 'running' || displayTime > 0
                ? formatTimerValue(
                    displayTime,
                    timerStatus === 'idle' && latestSolve && latestSolve.time === displayTime
                      ? latestSolve.penalty
                      : null
                  )
                : '0.00'}
            </div>

            {/* Affichage central ao5 / ao12 comme sur csTimer */}
            <div className="cstimer-center-averages">
              <div className="cstimer-center-avg-line">
                {t('timer.averageAo5')}{' '}
                <span>
                  {stats.current.ao5 === 'DNF'
                    ? 'DNF'
                    : stats.current.ao5 !== null
                    ? formatTimerValue(stats.current.ao5)
                    : '-'}
                </span>
              </div>
              <div className="cstimer-center-avg-line">
                {t('timer.averageAo12')}{' '}
                <span>
                  {stats.current.ao12 === 'DNF'
                    ? 'DNF'
                    : stats.current.ao12 !== null
                    ? formatTimerValue(stats.current.ao12)
                    : '-'}
                </span>
              </div>
            </div>
          </div>

          {/* Aperçu 2D du mélange en bas à droite (Desktop uniquement) */}
          {showPreview && timerStatus !== 'running' && (
            <div className="cstimer-net-preview-box" onClick={e => e.stopPropagation()}>
              <div className="cstimer-net-preview-title">
                {t('timer.scramblePreview', { puzzle: currentPuzzleObj.label })}
              </div>
              <ScrambleNetPreview size={currentPuzzleObj.size} scramble={currentScramble} />
            </div>
          )}
        </main>
      </div>

      <PbCardModal
        isOpen={isPbModalOpen}
        onClose={() => setIsPbModalOpen(false)}
        puzzle={currentPuzzleObj.label}
        stats={stats}
        latestSolve={latestSolve}
      />
    </div>
  );
}
