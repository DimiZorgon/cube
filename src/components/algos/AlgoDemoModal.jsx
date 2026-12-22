// src/components/algos/AlgoDemoModal.jsx
import React, { useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback } from 'react';
import '../../styles/algoModal.css';
import { useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import {
  Cross,
  ArrowLeftBox,
  ChevronLeft,
  Play,
  Pause,
  ChevronRight,
  Check,
  Plus,
  Globe,
  Sparkles
} from '@getpapillon/papicons';
import { paths } from '../../routes/routeConfig';
import { Cubie } from '../Cubie';
import { CubeLighting } from '../CubeLighting';
import { useSettingsStore } from '../../store/useSettingsStore';
import {
  createCaseCubies,
  parseAlgoTokens,
  getMoveParams,
  applyQuarterTurn,
  invertSingleMove
} from '../../utils/algoParser';
import { CfopAlgoStatsBlock } from './CfopAlgoStatsBlock';

const DICO_AXIS = { x: 0, y: 1, z: 2 };

function AnimatedDemoCube({ cubies, activeAnim, onFinishAnim }) {
  const pivotRefs = useRef({});
  const currentAngle = useRef(0);
  const finishedRef = useRef(false);
  const turnSpeed = useSettingsStore(state => state.turnSpeed);

  // Synchronise la remise à zéro des pivots exactement au moment où React applique les nouvelles positions
  useLayoutEffect(() => {
    currentAngle.current = 0;
    finishedRef.current = false;
    Object.values(pivotRefs.current).forEach(grp => {
      if (grp) grp.rotation.set(0, 0, 0);
    });
  }, [cubies, activeAnim]);

  useFrame((_, delta) => {
    if (!activeAnim || finishedRef.current) return;

    currentAngle.current += turnSpeed * delta;
    const targetAngle = (Math.PI / 2) * activeAnim.quarterTurns;
    const clampedAngle = Math.min(currentAngle.current, targetAngle);
    const rotValue = clampedAngle * -activeAnim.direction;

    for (const c of cubies) {
      const grp = pivotRefs.current[c.id];
      if (!grp) continue;
      const isMoving = activeAnim.value.some(
        v => Math.abs(c.position[DICO_AXIS[activeAnim.axis]] - v) < 0.1
      );
      if (isMoving) {
        grp.rotation[activeAnim.axis] = rotValue;
      } else {
        grp.rotation.set(0, 0, 0);
      }
    }

    if (currentAngle.current >= targetAngle) {
      finishedRef.current = true;
      onFinishAnim();
    }
  });

  return (
    <group>
      {cubies.map(data => (
        <group
          key={data.id}
          ref={el => {
            pivotRefs.current[data.id] = el;
          }}
        >
          <Cubie
            position={data.position}
            initialPosition={data.initialPosition}
            rotation={data.rotation}
            faceColors={data.faceColors}
          />
        </group>
      ))}
    </group>
  );
}

export function AlgoDemoModal({
  algoCase,
  size = 3,
  isLearned = false,
  onToggleLearned,
  onTestAlgo,
  onTestSmartCube,
  onClose
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const handleTestSmartCube = () => {
    if (typeof onTestSmartCube === 'function') {
      onTestSmartCube({ ...algoCase, size });
    } else {
      navigate(paths.smartCubeAlgo(algoCase.id));
    }
  };
  const customColors = useSettingsStore(state => state.colors);
  const allTokens = useMemo(() => parseAlgoTokens(algoCase.alg), [algoCase.alg]);
  const tokens = useMemo(
    () => allTokens.filter(t => !t.isOptional),
    [allTokens]
  );

  const initialCubies = useMemo(
    () =>
      createCaseCubies({
        size,
        alg: algoCase.alg,
        setup: algoCase.setup ?? null,
        yellowTop: algoCase.yellowTop ?? true,
        maskMode: algoCase.maskMode || 'full',
        applySetup: true,
        colors: customColors
      }),
    [algoCase, size, customColors]
  );

  const [cubies, setCubies] = useState(initialCubies);
  const [stepIndex, setStepIndex] = useState(0);
  const [activeMoveHighlight, setActiveMoveHighlight] = useState(-1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [activeAnim, setActiveAnim] = useState(null);

  useEffect(() => {
    setCubies(initialCubies);
    setStepIndex(0);
    setActiveMoveHighlight(-1);
    setIsPlaying(false);
    setActiveAnim(null);
  }, [initialCubies]);

  const triggerStepForward = useCallback(() => {
    if (activeAnim || stepIndex >= tokens.length) {
      if (stepIndex >= tokens.length) setIsPlaying(false);
      return;
    }
    const moveStr = tokens[stepIndex].move;
    const params = getMoveParams(moveStr, size);
    if (!params) return;

    setActiveMoveHighlight(stepIndex);
    setActiveAnim({ ...params, nextStepIndex: stepIndex + 1 });
  }, [activeAnim, stepIndex, tokens, size]);

  const triggerStepBackward = () => {
    if (activeAnim || stepIndex <= 0) return;
    setIsPlaying(false);
    const prevIdx = stepIndex - 1;
    const invMoveStr = invertSingleMove(tokens[prevIdx].move);
    const params = getMoveParams(invMoveStr, size);
    if (!params) return;

    setActiveMoveHighlight(prevIdx);
    setActiveAnim({ ...params, nextStepIndex: prevIdx });
  };

  const handleFinishAnim = useCallback(() => {
    if (!activeAnim) return;
    setCubies(prev => {
      let next = prev;
      for (let i = 0; i < activeAnim.quarterTurns; i++) {
        next = applyQuarterTurn(next, activeAnim.axis, activeAnim.value, activeAnim.direction);
      }
      return next;
    });
    const nextIdx = activeAnim.nextStepIndex;
    setStepIndex(nextIdx);
    setActiveAnim(null);
    if (nextIdx >= tokens.length) {
      setIsPlaying(false);
    }
  }, [activeAnim, tokens.length]);

  useEffect(() => {
    if (isPlaying && !activeAnim) {
      if (stepIndex < tokens.length) {
        const timer = setTimeout(() => {
          triggerStepForward();
        }, 120);
        return () => clearTimeout(timer);
      } else {
        setIsPlaying(false);
      }
    }
  }, [isPlaying, activeAnim, stepIndex, tokens.length, triggerStepForward]);

  const handleReset = () => {
    setIsPlaying(false);
    setActiveAnim(null);
    setCubies(initialCubies);
    setStepIndex(0);
    setActiveMoveHighlight(-1);
  };

  const handlePlayPause = () => {
    if (stepIndex >= tokens.length && !activeAnim) {
      setCubies(initialCubies);
      setStepIndex(0);
      setActiveMoveHighlight(-1);
      setIsPlaying(true);
      return;
    }
    setIsPlaying(prev => !prev);
  };

  const camPos =
    size === 2
      ? [3.4, 3.0, 3.6]
      : size === 4
      ? [5.5, 4.8, 5.8]
      : size === 5
      ? [7.2, 6.2, 7.5]
      : [4.3, 3.8, 4.6];
  const progressPercent = tokens.length > 0 ? Math.round((stepIndex / tokens.length) * 100) : 0;

  return (
    <div className="algo-modal-backdrop" onClick={onClose}>
      <div className="algo-modal-card" onClick={e => e.stopPropagation()}>
        <div className="algo-modal-header">
          <div className="algo-modal-header-titles">
            <span className="algo-modal-badge">{algoCase.category || `Cube ${size}x${size}`}</span>
            <h2 className="algo-modal-title">{algoCase.name}</h2>
          </div>
          <button className="algo-modal-close" onClick={onClose} aria-label={t('common.close')}>
            <Cross size={20} />
          </button>
        </div>

        {algoCase.description && (
          <p className="algo-modal-desc">{algoCase.description}</p>
        )}

        <div className="algo-modal-canvas-wrapper">
          <div className="algo-modal-canvas-topbar">
            <span className="canvas-Interactive-pill">
              <Globe size={14} />
              <span>{t('algo.dragToRotate')}</span>
            </span>
            <span className="canvas-step-pill">
              {t('algo.step', { current: stepIndex, total: tokens.length })}
            </span>
          </div>

          <Canvas camera={{ position: camPos, fov: 48 }}>
            <CubeLighting />
            <AnimatedDemoCube
              cubies={cubies}
              activeAnim={activeAnim}
              onFinishAnim={handleFinishAnim}
            />
            <OrbitControls enablePan={false} enableZoom={false} />
          </Canvas>

          <div className="algo-modal-progress-track">
            <div
              className="algo-modal-progress-fill"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        <div className="algo-formula-tokens">
          {allTokens.map((tok, i) => {
            const isCurrent = i === activeMoveHighlight;
            const isDone = i < stepIndex && !tok.isOptional;
            return (
              <span
                key={i}
                className={`algo-token ${isCurrent ? 'active' : ''} ${isDone ? 'done' : ''} ${
                  tok.isOptional ? 'optional' : ''
                }`}
              >
                {tok.display}
              </span>
            );
          })}
        </div>

        <div className="algo-player-controls">
          <button
            className="player-btn"
            onClick={handleReset}
            title={t('algo.titleBack')}
          >
            <ArrowLeftBox size={16} />
            <span>{t('algo.start')}</span>
          </button>
          <button
            className="player-btn"
            onClick={triggerStepBackward}
            disabled={stepIndex <= 0 || !!activeAnim}
            title={t('algo.titlePrevious')}
          >
            <ChevronLeft size={16} />
            <span>{t('algo.previous')}</span>
          </button>
          <button
            className="player-btn primary"
            onClick={handlePlayPause}
          >
            {isPlaying ? (
              <>
                <Pause size={16} />
                <span>{t('algo.pause')}</span>
              </>
            ) : stepIndex >= tokens.length ? (
              <>
                <ArrowLeftBox size={16} />
                <span>{t('algo.replay')}</span>
              </>
            ) : (
              <>
                <Play size={16} />
                <span>{t('algo.play')}</span>
              </>
            )}
          </button>
          <button
            className="player-btn"
            onClick={() => {
              setIsPlaying(false);
              triggerStepForward();
            }}
            disabled={stepIndex >= tokens.length || !!activeAnim}
            title={t('algo.titleNext')}
          >
            <span>{t('algo.next')}</span>
            <ChevronRight size={16} />
          </button>
        </div>

        {size === 3 && ['OLL', '2-LOOK OLL', 'PLL', '2-LOOK PLL'].includes(algoCase.category) && (
          <div style={{ padding: '0 1.25rem 0.75rem' }}>
            <CfopAlgoStatsBlock caseId={algoCase.id} />
          </div>
        )}

        <div className="algo-modal-footer">
          {onToggleLearned && (
            <button
              className={`learned-toggle-btn ${isLearned ? 'learned' : ''}`}
              onClick={() => onToggleLearned(algoCase.id)}
            >
              {isLearned ? <Check size={18} /> : <Plus size={18} />}
              <span>{isLearned ? t('common.learned') : t('common.markLearned')}</span>
            </button>
          )}
          {onTestAlgo && (
            <button
              className="test-algo-btn"
              onClick={() => onTestAlgo({ ...algoCase, size })}
            >
              <Play size={18} />
              <span>{t('algo.testOnCube')}</span>
            </button>
          )}
          {(onTestSmartCube || size === 3) && (
            <button
              className="test-algo-btn smart-cube"
              style={{ background: '#23333d', borderColor: '#385161', color: '#93c5fd' }}
              onClick={handleTestSmartCube}
              title={t('smartCube.algoTest.testOnSmartCube', 'Tester sur Smart Cube')}
            >
              <Sparkles size={18} />
              <span>{t('smartCube.algoTest.testOnSmartCube', 'Tester sur Smart Cube')}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
