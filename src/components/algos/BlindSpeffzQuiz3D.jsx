// src/components/algos/BlindSpeffzQuiz3D.jsx
// Quiz 3D interactif d'identification des lettres Speffz (A-X) sur cube 3x3 oriente.
import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import * as THREE from 'three';
import { Canvas, useThree } from '@react-three/fiber';
import { TrackballControls } from '@react-three/drei';
import { useTranslation } from 'react-i18next';
import { Check, Cross, ChevronRight, Sparkles, Clock } from '@getpapillon/papicons';
import { Cubie } from '../Cubie';
import { CubeLighting } from '../CubeLighting';
import { useSettingsStore, COLOR_PRESETS } from '../../store/useSettingsStore';
import { SOLVED_FACELETS } from '../../utils/cubeMath';
import { stickersToCubies } from '../../utils/solver/cubeStateNxN';
import { SPEFFZ_FACES } from '../../data/blind3x3Data';
import {
  VALID_FACES,
  EDGE_BUFFERS,
  CORNER_BUFFERS,
  DEFAULT_BLD_OPTIONS,
  getValidFrontFaces,
  orientCubeToTopFront,
  getOrientationFaceColors,
  getSpeffzQuizPrompt
} from '../../utils/blind/speffzEngine';

const FACE_COLOR_DEFAULTS = Object.freeze({
  U: { code: 'U', nameKey: 'bld.faceName.U', defaultName: 'Blanc (U)' },
  D: { code: 'D', nameKey: 'bld.faceName.D', defaultName: 'Jaune (D)' },
  F: { code: 'F', nameKey: 'bld.faceName.F', defaultName: 'Vert (F)' },
  B: { code: 'B', nameKey: 'bld.faceName.B', defaultName: 'Bleu (B)' },
  R: { code: 'R', nameKey: 'bld.faceName.R', defaultName: 'Rouge (R)' },
  L: { code: 'L', nameKey: 'bld.faceName.L', defaultName: 'Orange (L)' }
});

// Geometries & materiaux partages pour le marqueur 3D haute visibilite
const MARKER_OUTER_GEO = new THREE.RingGeometry(0.24, 0.35, 32);
const MARKER_INNER_GEO = new THREE.RingGeometry(0.14, 0.24, 32);
const MARKER_CENTER_GEO = new THREE.CircleGeometry(0.10, 24);

const MARKER_OUTER_MAT = new THREE.MeshBasicMaterial({
  color: '#0f172a',
  side: THREE.DoubleSide
});
const MARKER_INNER_MAT = new THREE.MeshBasicMaterial({
  color: '#22d3ee',
  side: THREE.DoubleSide
});
const MARKER_CENTER_MAT = new THREE.MeshBasicMaterial({
  color: '#f59e0b',
  side: THREE.DoubleSide
});

function getNormalRotation(normal) {
  const [nx, ny, nz] = normal;
  if (nx > 0.5) return [0, Math.PI / 2, 0];
  if (nx < -0.5) return [0, -Math.PI / 2, 0];
  if (ny > 0.5) return [-Math.PI / 2, 0, 0];
  if (ny < -0.5) return [Math.PI / 2, 0, 0];
  if (nz < -0.5) return [0, Math.PI, 0];
  return [0, 0, 0];
}

function getCameraPositionForNormal(normal) {
  const [nx, ny, nz] = normal || [0, 1, 0];
  const vx = nx !== 0 ? nx * 3.4 : 1.7;
  const vy = ny !== 0 ? ny * 3.4 : 1.8;
  const vz = nz !== 0 ? nz * 3.4 : 2.1;
  const len = Math.hypot(vx, vy, vz) || 1;
  const dist = 5.6;
  return [(vx / len) * dist, (vy / len) * dist, (vz / len) * dist];
}

function getFaceHex(faceCode, palette) {
  const colors = palette || COLOR_PRESETS.wca;
  switch (faceCode) {
    case 'U': return colors.up || COLOR_PRESETS.wca.up;
    case 'D': return colors.down || COLOR_PRESETS.wca.down;
    case 'F': return colors.front || COLOR_PRESETS.wca.front;
    case 'B': return colors.back || COLOR_PRESETS.wca.back;
    case 'R': return colors.right || COLOR_PRESETS.wca.right;
    case 'L': return colors.left || COLOR_PRESETS.wca.left;
    default: return '#64748b';
  }
}

function QuizCameraRig({ focusNormal, focusTrigger, controlsRef }) {
  const { camera } = useThree();

  useEffect(() => {
    if (!focusNormal || focusTrigger === 0) return;
    const pos = getCameraPositionForNormal(focusNormal);
    camera.position.set(pos[0], pos[1], pos[2]);
    camera.up.set(0, 1, 0);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix?.();
    if (controlsRef?.current) {
      controlsRef.current.target?.set(0, 0, 0);
      controlsRef.current.update?.();
    }
  }, [camera, controlsRef, focusNormal, focusTrigger]);

  return null;
}

function SpeffzCubeScene({ cubies, prompt, focusTrigger, cubeScale, cameraSpeed }) {
  const controlsRef = useRef(null);
  const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;

  const markerTransform = useMemo(() => {
    if (!prompt) return null;
    const [cx, cy, cz] = prompt.cubiePosition;
    const [nx, ny, nz] = prompt.normal;
    return {
      position: [cx + nx * 0.512, cy + ny * 0.512, cz + nz * 0.512],
      rotation: getNormalRotation(prompt.normal)
    };
  }, [prompt]);

  return (
    <>
      <CubeLighting />
      <QuizCameraRig
        focusNormal={prompt?.normal}
        focusTrigger={focusTrigger}
        controlsRef={controlsRef}
      />
      <group scale={cubeScale}>
        {cubies.map(data => (
          <Cubie
            key={data.id}
            position={data.position}
            initialPosition={data.initialPosition}
            rotation={data.rotation}
            faceColors={data.faceColors}
          />
        ))}
        {markerTransform && (
          <group position={markerTransform.position} rotation={markerTransform.rotation}>
            <mesh geometry={MARKER_OUTER_GEO} material={MARKER_OUTER_MAT} />
            <mesh geometry={MARKER_INNER_GEO} material={MARKER_INNER_MAT} position={[0, 0, 0.004]} />
            <mesh geometry={MARKER_CENTER_GEO} material={MARKER_CENTER_MAT} position={[0, 0, 0.008]} />
          </group>
        )}
      </group>
      <TrackballControls
        ref={controlsRef}
        noPan
        noZoom
        rotateSpeed={(isMobile ? 2.5 : 6) * cameraSpeed}
      />
    </>
  );
}

export function BlindSpeffzQuiz3D() {
  const { t } = useTranslation();
  const customColors = useSettingsStore(state => state.colors);
  const cubeScale = useSettingsStore(state => state.cubeScale);
  const cameraSpeed = useSettingsStore(state => state.cameraSpeed);

  const [pieceMode, setPieceMode] = useState('both'); // 'edges' | 'corners' | 'both'
  const [topFace, setTopFace] = useState(DEFAULT_BLD_OPTIONS.topFace);
  const [frontFace, setFrontFace] = useState(DEFAULT_BLD_OPTIONS.frontFace);
  const [excludeBuffer, setExcludeBuffer] = useState(false);
  const [edgeBuffer, setEdgeBuffer] = useState(DEFAULT_BLD_OPTIONS.edgeBuffer);
  const [cornerBuffer, setCornerBuffer] = useState(DEFAULT_BLD_OPTIONS.cornerBuffer);
  const [autoFocusCamera, setAutoFocusCamera] = useState(true);

  const [prompt, setPrompt] = useState(() =>
    getSpeffzQuizPrompt('both', {
      excludeBuffer: false,
      edgeBuffer: DEFAULT_BLD_OPTIONS.edgeBuffer,
      cornerBuffer: DEFAULT_BLD_OPTIONS.cornerBuffer
    })
  );
  const [focusTrigger, setFocusTrigger] = useState(1);

  const [selectedLetter, setSelectedLetter] = useState(null);
  const [hasAnswered, setHasAnswered] = useState(false);
  const [lastResponseMs, setLastResponseMs] = useState(null);

  const [correctCount, setCorrectCount] = useState(0);
  const [answeredCount, setAnsweredCount] = useState(0);
  const [totalResponseMs, setTotalResponseMs] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);

  const questionStartRef = useRef(0);
  const lastPromptRef = useRef(prompt);

  const validFrontFaces = useMemo(() => getValidFrontFaces(topFace), [topFace]);

  const orientedFaceColors = useMemo(
    () => getOrientationFaceColors(topFace, frontFace),
    [topFace, frontFace]
  );

  const cubies = useMemo(() => {
    const oriented = orientCubeToTopFront(SOLVED_FACELETS, topFace, frontFace);
    return stickersToCubies(3, oriented.split(''), customColors);
  }, [topFace, frontFace, customColors]);

  const loadNextQuestion = useCallback((nextMode, nextExclude, nextEdgeBuf, nextCornerBuf, shouldFocus = autoFocusCamera) => {
    const nextPrompt = getSpeffzQuizPrompt(nextMode, {
      excludeBuffer: nextExclude,
      edgeBuffer: nextEdgeBuf,
      cornerBuffer: nextCornerBuf,
      excludeLetter: lastPromptRef.current
    });
    lastPromptRef.current = nextPrompt;
    setPrompt(nextPrompt);
    setSelectedLetter(null);
    setHasAnswered(false);
    setLastResponseMs(null);
    setElapsedMs(0);
    questionStartRef.current = Date.now();
    if (shouldFocus) {
      setFocusTrigger(v => v + 1);
    }
  }, [autoFocusCamera]);

  // Chronometre live par question
  useEffect(() => {
    if (hasAnswered) return undefined;
    if (!questionStartRef.current) {
      questionStartRef.current = Date.now();
    }
    const timer = setInterval(() => {
      setElapsedMs(Math.max(0, Date.now() - questionStartRef.current));
    }, 50);
    return () => clearInterval(timer);
  }, [hasAnswered, prompt]);

  const handleSubmitLetter = useCallback((letter) => {
    if (hasAnswered || !prompt) return;
    const clean = String(letter || '').trim().toUpperCase();
    if (!clean) return;

    const startedAt = questionStartRef.current || Date.now();
    const responseMs = Math.max(1, Date.now() - startedAt);
    setElapsedMs(responseMs);
    setLastResponseMs(responseMs);
    setSelectedLetter(clean);
    setHasAnswered(true);
    setAnsweredCount(prev => prev + 1);
    setTotalResponseMs(prev => prev + responseMs);

    if (clean === prompt.letter) {
      setCorrectCount(prev => prev + 1);
      setStreak(prev => {
        const next = prev + 1;
        setBestStreak(best => Math.max(best, next));
        return next;
      });
    } else {
      setStreak(0);
    }
  }, [hasAnswered, prompt]);

  const handleNext = useCallback(() => {
    loadNextQuestion(pieceMode, excludeBuffer, edgeBuffer, cornerBuffer, autoFocusCamera);
  }, [loadNextQuestion, pieceMode, excludeBuffer, edgeBuffer, cornerBuffer, autoFocusCamera]);

  const handleResetSession = useCallback(() => {
    setCorrectCount(0);
    setAnsweredCount(0);
    setTotalResponseMs(0);
    setStreak(0);
    setBestStreak(0);
    loadNextQuestion(pieceMode, excludeBuffer, edgeBuffer, cornerBuffer, autoFocusCamera);
  }, [loadNextQuestion, pieceMode, excludeBuffer, edgeBuffer, cornerBuffer, autoFocusCamera]);

  const handleTopFaceChange = (nextTop) => {
    const valid = getValidFrontFaces(nextTop);
    const nextFront = valid.includes(frontFace) ? frontFace : valid[0];
    setTopFace(nextTop);
    setFrontFace(nextFront);
  };

  const handleModeChange = (nextMode) => {
    setPieceMode(nextMode);
    loadNextQuestion(nextMode, excludeBuffer, edgeBuffer, cornerBuffer, autoFocusCamera);
  };

  const handleExcludeBufferToggle = (nextExclude) => {
    setExcludeBuffer(nextExclude);
    loadNextQuestion(pieceMode, nextExclude, edgeBuffer, cornerBuffer, autoFocusCamera);
  };

  // Raccourcis clavier A-X + Entree/Espace pour passer a la question suivante
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (hasAnswered) {
        if (tag !== 'BUTTON' && (e.key === 'Enter' || e.code === 'Space')) {
          e.preventDefault();
          handleNext();
        }
        return;
      }

      if (/^[a-x]$/i.test(e.key)) {
        e.preventDefault();
        handleSubmitLetter(e.key.toUpperCase());
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hasAnswered, handleNext, handleSubmitLetter]);

  const accuracy = answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : 0;
  const avgMs = answeredCount > 0 ? Math.round(totalResponseMs / answeredCount) : 0;
  const isCorrect = hasAnswered && selectedLetter === prompt?.letter;

  const pieceTypeLabel = prompt?.pieceType === 'edge'
    ? t('bld.quiz.pieceEdge', { defaultValue: 'Arête' })
    : t('bld.quiz.pieceCorner', { defaultValue: 'Coin' });

  return (
    <section className="bld-atelier-section" aria-label={t('bld.quiz.title', { defaultValue: 'Quiz Speffz 3D' })}>
      {/* Barre de parametres */}
      <div className="bld-atelier-panel">
        <div className="bld-atelier-header">
          <div>
            <h2 className="trainer-group-header" style={{ border: 'none', margin: 0 }}>
              {t('bld.quiz.title', { defaultValue: 'Quiz Speffz 3D chronométré' })}
            </h2>
            <p className="trainer-group-desc" style={{ margin: '0.25rem 0 0' }}>
              {t('bld.quiz.subtitle', {
                defaultValue: 'Identifiez la lettre Speffz (A–X) du sticker mis en évidence au clic ou au clavier (touches A–X).'
              })}
            </p>
          </div>

          <div className="bld-mode-switch" role="group" aria-label={t('bld.quiz.pieceFilter', { defaultValue: 'Type de pièce' })}>
            {[
              { id: 'edges', label: t('bld.quiz.modeEdges', { defaultValue: 'Arêtes' }) },
              { id: 'corners', label: t('bld.quiz.modeCorners', { defaultValue: 'Coins' }) },
              { id: 'both', label: t('bld.quiz.modeBoth', { defaultValue: 'Les deux' }) }
            ].map(opt => (
              <button
                key={opt.id}
                type="button"
                className={`trainer-tab-btn ${pieceMode === opt.id ? 'active' : ''}`}
                aria-pressed={pieceMode === opt.id}
                onClick={() => handleModeChange(opt.id)}
              >
                {opt.label}
              </button>
            ))}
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
              onChange={e => {
                const next = e.target.value;
                setEdgeBuffer(next);
                if (excludeBuffer) {
                  loadNextQuestion(pieceMode, excludeBuffer, next, cornerBuffer, autoFocusCamera);
                }
              }}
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
              onChange={e => {
                const next = e.target.value;
                setCornerBuffer(next);
                if (excludeBuffer) {
                  loadNextQuestion(pieceMode, excludeBuffer, edgeBuffer, next, autoFocusCamera);
                }
              }}
            >
              {CORNER_BUFFERS.map(b => (
                <option key={b.id} value={b.id}>{b.label}</option>
              ))}
            </select>
          </label>
        </div>

        <div className="bld-toggles-row">
          <label className="bld-checkbox-label">
            <input
              type="checkbox"
              checked={excludeBuffer}
              onChange={e => handleExcludeBufferToggle(e.target.checked)}
            />
            <span>{t('bld.quiz.excludeBuffer', { defaultValue: 'Exclure le buffer' })}</span>
          </label>

          <label className="bld-checkbox-label">
            <input
              type="checkbox"
              checked={autoFocusCamera}
              onChange={e => setAutoFocusCamera(e.target.checked)}
            />
            <span>{t('bld.quiz.autoFocus', { defaultValue: 'Orienter la caméra vers le sticker' })}</span>
          </label>

          <button
            type="button"
            className="trainer-icon-btn"
            onClick={() => setFocusTrigger(v => v + 1)}
          >
            {t('bld.quiz.focusSticker', { defaultValue: 'Centrer la vue' })}
          </button>

          <button
            type="button"
            className="trainer-icon-btn"
            onClick={handleResetSession}
          >
            {t('bld.quiz.resetSession', { defaultValue: 'Réinitialiser' })}
          </button>
        </div>
      </div>

      {/* Statistiques en direct */}
      <div className="bld-quiz-stats-bar">
        <div className="bld-quiz-stat">
          <span className="bld-stat-label">
            <Clock size={14} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
            {t('bld.quiz.stopwatch', { defaultValue: 'Chrono' })}
          </span>
          <span className="bld-stat-value accent" data-testid="speffz-stopwatch">
            {(elapsedMs / 1000).toFixed(2)} s
          </span>
        </div>

        <div className="bld-quiz-stat">
          <span className="bld-stat-label">{t('bld.quiz.score', { defaultValue: 'Score' })}</span>
          <span className="bld-stat-value" data-testid="speffz-score">
            {correctCount} / {answeredCount}
          </span>
        </div>

        <div className="bld-quiz-stat">
          <span className="bld-stat-label">{t('bld.quiz.accuracy', { defaultValue: 'Précision' })}</span>
          <span className="bld-stat-value" data-testid="speffz-accuracy">{accuracy}%</span>
        </div>

        <div className="bld-quiz-stat">
          <span className="bld-stat-label">{t('bld.quiz.avgTime', { defaultValue: 'Temps moyen' })}</span>
          <span className="bld-stat-value" data-testid="speffz-avg-time">
            {answeredCount > 0 ? `${(avgMs / 1000).toFixed(2)} s` : '—'}
          </span>
        </div>

        <div className="bld-quiz-stat">
          <span className="bld-stat-label">{t('bld.quiz.streak', { defaultValue: 'Série' })}</span>
          <span className="bld-stat-value streak" data-testid="speffz-streak">
            {streak} <small>({t('bld.quiz.best', { defaultValue: 'Record' })} : {bestStreak})</small>
          </span>
        </div>
      </div>

      {/* Zone principale : Cube 3D + Grille A-X */}
      <div className="bld-quiz-workspace">
        <div className="bld-quiz-cube-card">
          <div className="bld-quiz-cube-meta">
            <span className="bld-piece-pill">
              <Sparkles size={14} />
              <span>{pieceTypeLabel}</span>
            </span>
            <span className="bld-orient-hint">
              {t('bld.quiz.dragHint', { defaultValue: 'Glissez pour inspecter les 6 faces' })}
            </span>
          </div>

          <div
            className="bld-quiz-canvas-wrap"
            role="region"
            aria-label={t('bld.quiz.cube3dAria', { defaultValue: 'Cube 3D Speffz interactif' })}
          >
            <Canvas camera={{ position: [3.9, 3.3, 4.2], fov: 42 }}>
              <SpeffzCubeScene
                cubies={cubies}
                prompt={prompt}
                focusTrigger={focusTrigger}
                cubeScale={cubeScale}
                cameraSpeed={cameraSpeed}
              />
            </Canvas>
          </div>

          {hasAnswered && prompt && (
            <div
              role="status"
              className={`bld-quiz-feedback ${isCorrect ? 'is-correct' : 'is-wrong'}`}
            >
              <div className="bld-feedback-main">
                {isCorrect ? <Check size={18} /> : <Cross size={18} />}
                <span>
                  {isCorrect
                    ? t('bld.quiz.feedbackCorrect', {
                        letter: prompt.letter,
                        pieceType: pieceTypeLabel,
                        pos: prompt.pos,
                        ms: lastResponseMs,
                        defaultValue: `Correct ! Lettre ${prompt.letter} — ${pieceTypeLabel} ${prompt.pos} (${lastResponseMs} ms)`
                      })
                    : t('bld.quiz.feedbackWrong', {
                        chosen: selectedLetter,
                        letter: prompt.letter,
                        pieceType: pieceTypeLabel,
                        pos: prompt.pos,
                        defaultValue: `Incorrect (${selectedLetter}) — bonne réponse : ${prompt.letter} (${pieceTypeLabel} ${prompt.pos})`
                      })}
                </span>
              </div>
              <button
                type="button"
                className="algo-quiz-primary-btn"
                onClick={handleNext}
              >
                <span>{t('bld.quiz.next', { defaultValue: 'Suivant' })}</span>
                <ChevronRight size={16} />
              </button>
            </div>
          )}
        </div>

        <div className="bld-quiz-grid-card">
          <div className="bld-grid-title">
            {t('bld.quiz.chooseLetter', { defaultValue: 'Choisissez la lettre (A–X)' })}
          </div>
          <div className="bld-speffz-faces-grid">
            {SPEFFZ_FACES.map(face => {
              const colorCode = orientedFaceColors[face.id];
              const swatchHex = getFaceHex(colorCode, customColors);
              return (
                <div key={face.id} className="bld-speffz-face-group">
                  <div className="bld-speffz-face-label">
                    <span
                      className="bld-face-swatch"
                      style={{ backgroundColor: swatchHex }}
                    />
                    <span>{face.id}</span>
                  </div>
                  <div className="bld-speffz-letter-row">
                    {face.letters.map(letter => {
                      const isTarget = hasAnswered && prompt?.letter === letter;
                      const isChosenWrong = hasAnswered && selectedLetter === letter && prompt?.letter !== letter;
                      const btnClass = [
                        'bld-letter-btn',
                        isTarget ? 'is-correct' : '',
                        isChosenWrong ? 'is-wrong' : ''
                      ].filter(Boolean).join(' ');
                      return (
                        <button
                          key={letter}
                          type="button"
                          className={btnClass}
                          disabled={hasAnswered}
                          onClick={() => handleSubmitLetter(letter)}
                          aria-label={t('bld.quiz.letterButton', {
                            letter,
                            defaultValue: `Lettre ${letter}`
                          })}
                        >
                          {letter}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
