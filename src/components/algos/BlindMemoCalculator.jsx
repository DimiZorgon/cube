// src/components/algos/BlindMemoCalculator.jsx
// Calculateur automatique de memo 3BLD (Speffz / Old Pochmann) :
// cycles d'aretes, cycles de coins, paires de lettres, cycle breaks, flips/twists,
// parite Ra-Perm et resume d'execution Old Pochmann.
import React, { useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Check, Play, Sparkles, Trash } from '@getpapillon/papicons';
import { ScrambleNetPreview } from '../ScrambleNetPreview';
import { generateRandomStateScramble } from '../../utils/scrambleGenerator';
import { BLD_ALGOS } from '../../data/blind3x3Data';
import {
  VALID_FACES,
  EDGE_BUFFERS,
  CORNER_BUFFERS,
  DEFAULT_BLD_OPTIONS,
  getValidFrontFaces,
  traceBldMemo,
  buildBldExecutionMoves
} from '../../utils/blind/speffzEngine';

const FACE_COLOR_DEFAULTS = Object.freeze({
  U: { nameKey: 'bld.faceName.U', defaultName: 'Blanc (U)' },
  D: { nameKey: 'bld.faceName.D', defaultName: 'Jaune (D)' },
  F: { nameKey: 'bld.faceName.F', defaultName: 'Vert (F)' },
  B: { nameKey: 'bld.faceName.B', defaultName: 'Bleu (B)' },
  R: { nameKey: 'bld.faceName.R', defaultName: 'Rouge (R)' },
  L: { nameKey: 'bld.faceName.L', defaultName: 'Orange (L)' }
});

const MOVE_TOKEN_RE = /^(?:[URFDLB]w?|[MESxyz]|[urfdlb])[2']?$/;

function findInvalidScrambleToken(scrambleText) {
  const cleaned = String(scrambleText || '')
    .replace(/[’‘`]/g, "'")
    .replace(/[()[\]]/g, ' ')
    .trim();
  if (!cleaned) return null;
  const tokens = cleaned.split(/\s+/).filter(Boolean);
  for (const token of tokens) {
    if (!MOVE_TOKEN_RE.test(token)) {
      return token;
    }
  }
  return null;
}

export function BlindMemoCalculator() {
  const { t } = useTranslation();

  const [scramble, setScramble] = useState('');
  const [topFace, setTopFace] = useState(DEFAULT_BLD_OPTIONS.topFace);
  const [frontFace, setFrontFace] = useState(DEFAULT_BLD_OPTIONS.frontFace);
  const [edgeBuffer, setEdgeBuffer] = useState(DEFAULT_BLD_OPTIONS.edgeBuffer);
  const [cornerBuffer, setCornerBuffer] = useState(DEFAULT_BLD_OPTIONS.cornerBuffer);
  const [isGenerating, setIsGenerating] = useState(false);
  const [scrambleError, setScrambleError] = useState(null);
  const [showFullExec, setShowFullExec] = useState(false);

  const validFrontFaces = useMemo(() => getValidFrontFaces(topFace), [topFace]);

  const handleTopFaceChange = (nextTop) => {
    const valid = getValidFrontFaces(nextTop);
    const nextFront = valid.includes(frontFace) ? frontFace : valid[0];
    setTopFace(nextTop);
    setFrontFace(nextFront);
  };

  const handleRandomScramble = async () => {
    if (isGenerating) return;
    setIsGenerating(true);
    setScrambleError(null);
    try {
      const next = await generateRandomStateScramble('3x3x3');
      setScramble(next);
    } catch {
      setScrambleError(
        t('bld.memo.scrambleGenError', {
          defaultValue: 'Impossible de générer un mélange aléatoire.'
        })
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleClear = () => {
    setScramble('');
    setScrambleError(null);
  };

  const analysis = useMemo(() => {
    const invalidToken = findInvalidScrambleToken(scramble);
    if (invalidToken) {
      return {
        error: t('bld.memo.invalidMove', {
          token: invalidToken,
          defaultValue: `Mouvement non reconnu dans le mélange : "${invalidToken}"`
        }),
        memo: null,
        execution: null
      };
    }

    try {
      const opts = { topFace, frontFace, edgeBuffer, cornerBuffer };
      const memo = traceBldMemo(scramble, opts);
      const execution = buildBldExecutionMoves(memo, opts);
      return { error: null, memo, execution };
    } catch (err) {
      return {
        error: err?.message || t('bld.memo.computeError', { defaultValue: 'Erreur de calcul du mémo.' }),
        memo: null,
        execution: null
      };
    }
  }, [scramble, topFace, frontFace, edgeBuffer, cornerBuffer, t]);

  const memo = analysis.memo;
  const execution = analysis.execution;
  const activeError = scrambleError || analysis.error;

  return (
    <section
      className="bld-atelier-section"
      aria-label={t('bld.memo.title', { defaultValue: 'Calculateur de mémo 3BLD' })}
    >
      {/* Panneau de saisie du melange + orientation + buffers */}
      <div className="bld-atelier-panel">
        <div className="bld-atelier-header">
          <div>
            <h2 className="trainer-group-header" style={{ border: 'none', margin: 0 }}>
              {t('bld.memo.title', { defaultValue: 'Calculateur de mémo 3BLD (Old Pochmann)' })}
            </h2>
            <p className="trainer-group-desc" style={{ margin: '0.25rem 0 0' }}>
              {t('bld.memo.subtitle', {
                defaultValue: 'Calculez automatiquement les cycles, paires de lettres Speffz, ruptures de cycle, flips/twists et la parité Ra-Perm.'
              })}
            </p>
          </div>
        </div>

        <div className="bld-memo-scramble-row">
          <label className="bld-scramble-input-wrap">
            <span className="bld-field-label">
              {t('bld.memo.scrambleLabel', { defaultValue: 'Mélange (notation WCA)' })}
            </span>
            <input
              type="text"
              className="bld-scramble-input"
              value={scramble}
              onChange={e => {
                setScrambleError(null);
                setScramble(e.target.value);
              }}
              placeholder={t('bld.memo.scramblePlaceholder', {
                defaultValue: "Ex: D2 F' R2 U B' L2 F R U' D L B2 R2 F' D2"
              })}
              aria-label={t('bld.memo.scrambleLabel', { defaultValue: 'Mélange (notation WCA)' })}
            />
          </label>

          <div className="bld-memo-action-btns">
            <button
              type="button"
              className="algo-quiz-primary-btn"
              onClick={handleRandomScramble}
              disabled={isGenerating}
            >
              <Sparkles size={15} />
              <span>
                {isGenerating
                  ? t('bld.memo.generating', { defaultValue: 'Génération…' })
                  : t('bld.memo.randomScramble', { defaultValue: 'Mélange aléatoire' })}
              </span>
            </button>
            <button
              type="button"
              className="trainer-icon-btn"
              onClick={handleClear}
              disabled={!scramble}
            >
              <Trash size={15} />
              <span>{t('bld.memo.clear', { defaultValue: 'Effacer' })}</span>
            </button>
          </div>
        </div>

        <div className="bld-controls-row">
          <label className="bld-field">
            <span className="bld-field-label">{t('bld.orientation.topFace', { defaultValue: 'Face Haut (U)' })}</span>
            <select
              className="bld-select"
              value={topFace}
              onChange={e => handleTopFaceChange(e.target.value)}
            >
              {VALID_FACES.map(f => (
                <option key={f} value={f}>
                  {t(FACE_COLOR_DEFAULTS[f].nameKey, { defaultValue: FACE_COLOR_DEFAULTS[f].defaultName })}
                </option>
              ))}
            </select>
          </label>

          <label className="bld-field">
            <span className="bld-field-label">{t('bld.orientation.frontFace', { defaultValue: 'Face Avant (F)' })}</span>
            <select
              className="bld-select"
              value={frontFace}
              onChange={e => setFrontFace(e.target.value)}
            >
              {validFrontFaces.map(f => (
                <option key={f} value={f}>
                  {t(FACE_COLOR_DEFAULTS[f].nameKey, { defaultValue: FACE_COLOR_DEFAULTS[f].defaultName })}
                </option>
              ))}
            </select>
          </label>

          <label className="bld-field">
            <span className="bld-field-label">{t('bld.buffer.edge', { defaultValue: 'Buffer Arêtes' })}</span>
            <select
              className="bld-select"
              value={edgeBuffer}
              onChange={e => setEdgeBuffer(e.target.value)}
            >
              {EDGE_BUFFERS.map(b => (
                <option key={b.id} value={b.id}>{b.label}</option>
              ))}
            </select>
          </label>

          <label className="bld-field">
            <span className="bld-field-label">{t('bld.buffer.corner', { defaultValue: 'Buffer Coins' })}</span>
            <select
              className="bld-select"
              value={cornerBuffer}
              onChange={e => setCornerBuffer(e.target.value)}
            >
              {CORNER_BUFFERS.map(b => (
                <option key={b.id} value={b.id}>{b.label}</option>
              ))}
            </select>
          </label>
        </div>

        {activeError && (
          <div className="bld-memo-alert" role="alert">
            <AlertTriangle size={16} />
            <span>{activeError}</span>
          </div>
        )}
      </div>

      {memo && execution && (
        <>
          {/* Bandeau de synthese + Parite + Patron 2D oriente */}
          <div className="bld-memo-overview">
            <div className="bld-memo-overview-main">
              <div className="bld-memo-badges-row">
                {memo.isSolved ? (
                  <span className="bld-status-badge is-solved" data-testid="bld-solved-badge">
                    <Check size={15} />
                    <span>{t('bld.memo.cubeSolved', { defaultValue: 'Cube déjà résolu' })}</span>
                  </span>
                ) : memo.hasParity ? (
                  <span className="bld-status-badge is-parity" data-testid="bld-parity-badge">
                    <AlertTriangle size={15} />
                    <span>{t('bld.memo.parityRaPerm', { defaultValue: 'Parité : Ra-Perm' })}</span>
                  </span>
                ) : (
                  <span className="bld-status-badge is-no-parity" data-testid="bld-parity-badge">
                    <Check size={15} />
                    <span>{t('bld.memo.noParity', { defaultValue: 'Pas de parité (nombre pair)' })}</span>
                  </span>
                )}

                <span className="bld-status-badge is-neutral">
                  {t('bld.memo.orientationSummary', {
                    top: memo.orientation.topFace,
                    front: memo.orientation.frontFace,
                    defaultValue: `Orientation : ${memo.orientation.topFace} / ${memo.orientation.frontFace}`
                  })}
                </span>
              </div>

              <div className="bld-memo-kpis">
                <div className="bld-memo-kpi">
                  <span className="bld-stat-label">{t('bld.memo.kpiEdges', { defaultValue: 'Lettres arêtes' })}</span>
                  <span className="bld-stat-value" data-testid="bld-edge-count">{memo.edgeLetters.length}</span>
                </div>
                <div className="bld-memo-kpi">
                  <span className="bld-stat-label">{t('bld.memo.kpiCorners', { defaultValue: 'Lettres coins' })}</span>
                  <span className="bld-stat-value" data-testid="bld-corner-count">{memo.cornerLetters.length}</span>
                </div>
                <div className="bld-memo-kpi">
                  <span className="bld-stat-label">{t('bld.memo.kpiBreaks', { defaultValue: 'Ruptures de cycle' })}</span>
                  <span className="bld-stat-value" data-testid="bld-break-count">
                    {memo.edges.cycleBreakCount + memo.corners.cycleBreakCount}
                  </span>
                </div>
                <div className="bld-memo-kpi">
                  <span className="bld-stat-label">{t('bld.memo.kpiFlipsTwists', { defaultValue: 'Flips / Twists' })}</span>
                  <span className="bld-stat-value" data-testid="bld-flip-twist-count">
                    {memo.edges.flippedCount} / {memo.corners.twistedCount}
                  </span>
                </div>
              </div>

              {memo.hasParity && (
                <div className="bld-parity-alg-box">
                  <span className="bld-setup-label">{t('bld.memo.parityAlgLabel', { defaultValue: 'Ra-Perm :' })}</span>
                  <code className="bld-setup-code">{BLD_ALGOS.RA_PERM}</code>
                </div>
              )}
            </div>

            <div className="bld-memo-net-wrap">
              <ScrambleNetPreview
                facelets={memo.orientedFacelets}
                cellSize={13}
                ariaLabel={t('bld.memo.netAria', { defaultValue: 'Aperçu 2D orienté du mélange' })}
              />
            </div>
          </div>

          {/* Deux colonnes : Cycles & paires Aretes / Coins */}
          <div className="bld-memo-columns">
            {/* ARETES */}
            <div className="bld-memo-card" data-testid="bld-edges-panel">
              <div className="bld-memo-card-head">
                <h3 className="bld-memo-card-title">
                  {t('bld.memo.edgesTitle', {
                    buffer: memo.buffers.edge.label,
                    defaultValue: `Arêtes · Buffer ${memo.buffers.edge.label}`
                  })}
                </h3>
                <span className="bld-solved-pill">
                  {t('bld.memo.solvedEdgesCount', {
                    count: memo.solvedCount.edges,
                    defaultValue: `${memo.solvedCount.edges}/11 résolues`
                  })}
                </span>
              </div>

              <div className="bld-pairs-block">
                <span className="bld-block-label">{t('bld.memo.letterPairs', { defaultValue: 'Paires de lettres' })}</span>
                {memo.edgePairs.length === 0 ? (
                  <p className="bld-empty-text">
                    {t('bld.memo.noEdgeMoves', { defaultValue: 'Aucune arête à résoudre.' })}
                  </p>
                ) : (
                  <div className="bld-pairs-list" data-testid="bld-edge-pairs">
                    {memo.edgePairs.map((pair, idx) => (
                      <span key={`${pair}-${idx}`} className="bld-pair-chip">{pair}</span>
                    ))}
                  </div>
                )}
              </div>

              {memo.edges.cycles.length > 0 && (
                <div className="bld-cycles-block">
                  <span className="bld-block-label">{t('bld.memo.cyclesBreakdown', { defaultValue: 'Détail des cycles' })}</span>
                  <div className="bld-cycles-list">
                    {memo.edges.cycles.map((cycle, idx) => (
                      <div key={idx} className="bld-cycle-row">
                        <div className="bld-cycle-badges">
                          {cycle.isCycleBreak ? (
                            <span className="bld-cycle-badge is-break">
                              {t('bld.memo.badgeCycleBreak', { defaultValue: 'Cycle Break' })}
                            </span>
                          ) : (
                            <span className="bld-cycle-badge is-main">
                              {t('bld.memo.badgeMainCycle', { defaultValue: 'Cycle principal' })}
                            </span>
                          )}
                          {cycle.isFlip && (
                            <span className="bld-cycle-badge is-flip">
                              {t('bld.memo.badgeFlip', { defaultValue: 'Flip sur place' })}
                            </span>
                          )}
                        </div>
                        <div className="bld-cycle-letters">
                          {cycle.letters.join(' → ')}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* COINS */}
            <div className="bld-memo-card" data-testid="bld-corners-panel">
              <div className="bld-memo-card-head">
                <h3 className="bld-memo-card-title">
                  {t('bld.memo.cornersTitle', {
                    buffer: memo.buffers.corner.label,
                    defaultValue: `Coins · Buffer ${memo.buffers.corner.label}`
                  })}
                </h3>
                <span className="bld-solved-pill">
                  {t('bld.memo.solvedCornersCount', {
                    count: memo.solvedCount.corners,
                    defaultValue: `${memo.solvedCount.corners}/7 résolus`
                  })}
                </span>
              </div>

              <div className="bld-pairs-block">
                <span className="bld-block-label">{t('bld.memo.letterPairs', { defaultValue: 'Paires de lettres' })}</span>
                {memo.cornerPairs.length === 0 ? (
                  <p className="bld-empty-text">
                    {t('bld.memo.noCornerMoves', { defaultValue: 'Aucun coin à résoudre.' })}
                  </p>
                ) : (
                  <div className="bld-pairs-list" data-testid="bld-corner-pairs">
                    {memo.cornerPairs.map((pair, idx) => (
                      <span key={`${pair}-${idx}`} className="bld-pair-chip">{pair}</span>
                    ))}
                  </div>
                )}
              </div>

              {memo.corners.cycles.length > 0 && (
                <div className="bld-cycles-block">
                  <span className="bld-block-label">{t('bld.memo.cyclesBreakdown', { defaultValue: 'Détail des cycles' })}</span>
                  <div className="bld-cycles-list">
                    {memo.corners.cycles.map((cycle, idx) => (
                      <div key={idx} className="bld-cycle-row">
                        <div className="bld-cycle-badges">
                          {cycle.isCycleBreak ? (
                            <span className="bld-cycle-badge is-break">
                              {t('bld.memo.badgeCycleBreak', { defaultValue: 'Cycle Break' })}
                            </span>
                          ) : (
                            <span className="bld-cycle-badge is-main">
                              {t('bld.memo.badgeMainCycle', { defaultValue: 'Cycle principal' })}
                            </span>
                          )}
                          {cycle.isTwist && (
                            <span className="bld-cycle-badge is-twist">
                              {t('bld.memo.badgeTwist', {
                                dir: cycle.twistDirection || '',
                                defaultValue: `Twist ${cycle.twistDirection || ''}`.trim()
                              })}
                            </span>
                          )}
                        </div>
                        <div className="bld-cycle-letters">
                          {cycle.letters.join(' → ')}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Resume d'execution Old Pochmann */}
          <div className="bld-atelier-panel" data-testid="bld-execution-summary">
            <div className="bld-atelier-header">
              <div>
                <h3 className="bld-memo-card-title" style={{ margin: 0 }}>
                  {t('bld.memo.execTitle', { defaultValue: 'Résumé d’exécution Old Pochmann' })}
                </h3>
                <p className="trainer-group-desc" style={{ margin: '0.25rem 0 0' }}>
                  {t('bld.memo.execSubtitle', {
                    defaultValue: 'Ordre standard : Mémo Coins → Mémo Arêtes → Exécution Arêtes (T-Perm) → Parité Ra-Perm → Exécution Coins (Y-Perm mod.)'
                  })}
                </p>
              </div>

              {execution.moves.length > 0 && (
                <button
                  type="button"
                  className="trainer-icon-btn"
                  onClick={() => setShowFullExec(v => !v)}
                >
                  <Play size={14} />
                  <span>
                    {showFullExec
                      ? t('bld.memo.hideSequence', { defaultValue: 'Masquer la séquence' })
                      : t('bld.memo.showSequence', { defaultValue: 'Voir la séquence complète' })}
                  </span>
                </button>
              )}
            </div>

            <div className="bld-exec-steps-grid">
              <div className="bld-exec-step">
                <span className="bld-exec-step-num">1</span>
                <div>
                  <div className="bld-exec-step-title">{t('bld.memo.execStep1', { defaultValue: 'Arêtes (T-Perm + setups)' })}</div>
                  <div className="bld-exec-step-meta">
                    {memo.edgeLetters.length > 0
                      ? `${memo.edgePairs.join(' ')} · ${execution.edgeMoves.length} HTM`
                      : t('bld.memo.none', { defaultValue: 'Aucun' })}
                  </div>
                </div>
              </div>

              <div className="bld-exec-step">
                <span className="bld-exec-step-num">2</span>
                <div>
                  <div className="bld-exec-step-title">{t('bld.memo.execStep2', { defaultValue: 'Parité (Ra-Perm)' })}</div>
                  <div className="bld-exec-step-meta">
                    {memo.hasParity
                      ? `Ra-Perm · ${execution.parityMoves.length} HTM`
                      : t('bld.memo.notRequired', { defaultValue: 'Non requise' })}
                  </div>
                </div>
              </div>

              <div className="bld-exec-step">
                <span className="bld-exec-step-num">3</span>
                <div>
                  <div className="bld-exec-step-title">{t('bld.memo.execStep3', { defaultValue: 'Coins (Y-Perm mod. + setups)' })}</div>
                  <div className="bld-exec-step-meta">
                    {memo.cornerLetters.length > 0
                      ? `${memo.cornerPairs.join(' ')} · ${execution.cornerMoves.length} HTM`
                      : t('bld.memo.none', { defaultValue: 'Aucun' })}
                  </div>
                </div>
              </div>

              <div className="bld-exec-step is-total">
                <span className="bld-exec-step-num">Σ</span>
                <div>
                  <div className="bld-exec-step-title">{t('bld.memo.execTotal', { defaultValue: 'Total exécution' })}</div>
                  <div className="bld-exec-step-meta">{execution.moves.length} HTM</div>
                </div>
              </div>
            </div>

            {showFullExec && execution.fullAlg && (
              <div className="bld-full-exec-box">
                <code>{execution.fullAlg}</code>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
