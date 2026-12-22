// src/pages/SmartCubePage.jsx
import { useState, useEffect, useRef, useMemo } from 'react';
import { Link, useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import * as THREE from 'three';
import { Canvas, useFrame } from '@react-three/fiber';
import { TrackballControls } from '@react-three/drei';
import { AlertTriangle, Sparkles, Clock, Play } from '@getpapillon/papicons';
import { BackButton } from '../components/BackButton';
import { RubiksCube } from '../components/RubiksCube';
import { CubeLighting } from '../components/CubeLighting';
import { MacAddressModal } from '../components/SmartCube/MacAddressModal';
import { SmartCubeAnalyticsPanel } from '../components/SmartCube/SmartCubeAnalyticsPanel';
import { buildSolveAnalysis } from '../utils/smartCube/solveMetrics';
import { useCubeStore } from '../store/useCubeStore';
import {
  useSmartCubeStore,
  CFOP_PHASE_ORDER,
  CFOP_PHASE_NAMES
} from '../store/useSmartCubeStore';
import { loadCachedMac } from '../utils/smartCube/macAddressUtils';
import { playSolveVictorySound } from '../utils/audioSystem';
import { paths } from '../routes/routeConfig';
import { useSeo } from '../routes/useSeo';

const PHASE_BADGE_STYLES = {
  cross: 'border-[#41494c] bg-[#252b2e] text-sky-300',
  f2l: 'border-[#41494c] bg-[#252b2e] text-[#9eb5aa]',
  oll: 'border-[#41494c] bg-[#252b2e] text-amber-300',
  pll: 'border-[#41494c] bg-[#252b2e] text-violet-300'
};

function safeNormalizeQuaternion([x, y, z, w]) {
  if (![x, y, z, w].every(v => typeof v === 'number' && !isNaN(v))) {
    return [0, 0, 0, 1];
  }
  const lenSq = x * x + y * y + z * z + w * w;
  if (lenSq < 0.000001) {
    return [0, 0, 0, 1];
  }
  const inv = 1 / Math.sqrt(lenSq);
  return [x * inv, y * inv, z * inv, w * inv];
}

function mapGanToThreeQuaternion(raw) {
  if (!raw || raw.length < 4) return [0, 0, 0, 1];
  return safeNormalizeQuaternion([raw[0], raw[2], -raw[1], raw[3]]);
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

function formatLiveTimer(ms) {
  if (typeof ms !== 'number' || isNaN(ms) || ms <= 0) return '0.00';
  const totalSeconds = ms / 1000;
  if (totalSeconds < 60) {
    return totalSeconds.toFixed(2);
  }
  const minutes = Math.floor(totalSeconds / 60);
  const remainingSecs = (totalSeconds % 60).toFixed(2).padStart(5, '0');
  return `${minutes}:${remainingSecs}`;
}

function SmartCube3DScene({ controlsRef }) {
  const gyroGroupRef = useRef(null);
  const isGyroActive = useSmartCubeStore(state => state.isGyroActive);
  const gyroQuaternion = useSmartCubeStore(state => state.gyroQuaternion);
  const gyroZeroQuaternion = useSmartCubeStore(state => state.gyroZeroQuaternion);

  useFrame(() => {
    if (!gyroGroupRef.current) return;

    if (isGyroActive && gyroQuaternion) {
      if (controlsRef?.current) {
        controlsRef.current.enabled = false;
      }

      const liveArr = mapGanToThreeQuaternion(gyroQuaternion);
      const qLive = new THREE.Quaternion(...liveArr);

      let qTarget = qLive;
      if (gyroZeroQuaternion) {
        const isResetIdentity = Array.isArray(gyroQuaternion) &&
          gyroQuaternion[0] === 0 &&
          gyroQuaternion[1] === 0 &&
          gyroQuaternion[2] === 0 &&
          gyroQuaternion[3] === 1;

        if (isResetIdentity) {
          qTarget = new THREE.Quaternion(0, 0, 0, 1);
        } else {
          const zeroArr = mapGanToThreeQuaternion(gyroZeroQuaternion);
          const qZero = new THREE.Quaternion(...zeroArr);
          qTarget = qZero.clone().invert().multiply(qLive);
        }
      }

      gyroGroupRef.current.quaternion.slerp(qTarget, 0.3);
    } else {
      if (controlsRef?.current) {
        controlsRef.current.enabled = true;
      }
    }
  });

  return (
    <group ref={gyroGroupRef}>
      <RubiksCube enableSwipe={false} controlsRef={controlsRef} adaptiveSpeed={true} />
    </group>
  );
}

function BluetoothIcon({ className = "w-3.5 h-3.5", ...props }) {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      {...props}
    >
      <path d="m7 7 10 10-5 5V2l5 5L7 17" />
    </svg>
  );
}

function BatteryIcon({ level, isConnected }) {
  const validLevel = typeof level === 'number' && !isNaN(level) ? level : null;
  const strokeColor = !isConnected || validLevel === null ? '#64748b' : validLevel <= 20 ? '#f43f5e' : '#10b981';
  const fillWidth = !isConnected || validLevel === null ? 0 : Math.max(2, Math.round((validLevel / 100) * 12));

  return (
    <svg
      width="18"
      height="11"
      viewBox="0 0 24 14"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0"
      aria-hidden="true"
    >
      <rect x="1" y="1" width="19" height="12" rx="3" stroke={strokeColor} strokeWidth="2" />
      <path d="M22 5V9" stroke={strokeColor} strokeWidth="2" strokeLinecap="round" />
      {fillWidth > 0 && (
        <rect x="3.5" y="3.5" width={fillWidth} height="7" rx="1.5" fill={strokeColor} />
      )}
    </svg>
  );
}

function EyeIcon({ className = "w-3.5 h-3.5", ...props }) {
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
      <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function QuitIcon({ className = "w-3 h-3", ...props }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      {...props}
    >
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  );
}

function ListIcon({ className = "w-4 h-4", ...props }) {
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
      <line x1="8" y1="6" x2="21" y2="6" />
      <line x1="8" y1="12" x2="21" y2="12" />
      <line x1="8" y1="18" x2="21" y2="18" />
      <line x1="3" y1="6" x2="3.01" y2="6" />
      <line x1="3" y1="12" x2="3.01" y2="12" />
      <line x1="3" y1="18" x2="3.01" y2="18" />
    </svg>
  );
}

function ConnectionStatusPill({ status }) {
  const { t } = useTranslation();

  const config = useMemo(() => {
    switch (status) {
      case 'connecting':
        return {
          container: 'bg-[#252b2e] border-[#41494c] text-amber-300',
          dot: 'bg-amber-400',
          label: t('smartCube.status.connecting', 'Connexion...')
        };
      case 'connected':
        return {
          container: 'bg-[#252b2e] border-[#385a49] text-[#9eb5aa]',
          dot: 'bg-[#9eb5aa]',
          label: t('smartCube.status.connected', 'Connecté')
        };
      case 'error':
        return {
          container: 'bg-[#252b2e] border-rose-900/60 text-rose-300',
          dot: 'bg-rose-500',
          label: t('smartCube.status.error', 'Erreur')
        };
      case 'disconnected':
      default:
        return {
          container: 'bg-[#252b2e] border-[#394144] text-slate-400',
          dot: 'bg-slate-500',
          label: t('smartCube.status.disconnected', 'Non connecté')
        };
    }
  }, [status, t]);

  return (
    <div
      className={`inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-full text-[11px] sm:text-xs font-semibold border transition-colors shrink-0 ${config.container}`}
      role="status"
    >
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${config.dot}`} />
      <span className="truncate max-w-[68px] min-[390px]:max-w-[95px] sm:max-w-none">{config.label}</span>
    </div>
  );
}

export function SmartCubePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  useSeo('smartCubeTraining');

  const controlsRef = useRef(null);

  const isBluetoothSupported = useMemo(() => {
    return typeof navigator !== 'undefined' && Boolean(navigator.bluetooth);
  }, []);

  const connectionStatus = useSmartCubeStore(state => state.connectionStatus);
  const batteryLevel = useSmartCubeStore(state => state.batteryLevel);
  const timerStatus = useSmartCubeStore(state => state.timerStatus);
  const timerStartTime = useSmartCubeStore(state => state.timerStartTime);
  const wallStartTime = useSmartCubeStore(state => state.wallStartTime);
  const inspectionStartTime = useSmartCubeStore(state => state.inspectionStartTime);
  const elapsedMs = useSmartCubeStore(state => state.elapsedMs);
  const moveCount = useSmartCubeStore(state => state.moveCount);
  const currentTps = useSmartCubeStore(state => state.currentTps);
  const finalTps = useSmartCubeStore(state => state.finalTps);
  const moveHistory = useSmartCubeStore(state => state.moveHistory);
  const scramble = useSmartCubeStore(state => state.scramble);
  const scrambleGenerationStatus = useSmartCubeStore(state => state.scrambleGenerationStatus);
  const scrambleGenerationError = useSmartCubeStore(state => state.scrambleGenerationError);
  const scrambleMoves = useSmartCubeStore(state => state.scrambleMoves);
  const scrambleIndex = useSmartCubeStore(state => state.scrambleIndex);
  const scrambleSubStep = useSmartCubeStore(state => state.scrambleSubStep);
  const scrambleError = useSmartCubeStore(state => state.scrambleError);
  const scrambleTracking = useSmartCubeStore(state => state.scrambleTracking);
  const currentPhase = useSmartCubeStore(state => state.currentPhase);
  const phaseSplits = useSmartCubeStore(state => state.phaseSplits);
  const sessionSolves = useSmartCubeStore(state => state.sessionSolves);

  const connect = useSmartCubeStore(state => state.connect);
  const disconnect = useSmartCubeStore(state => state.disconnect);
  const refreshBattery = useSmartCubeStore(state => state.refreshBattery);
  const newScramble = useSmartCubeStore(state => state.newScramble);
  const startScrambleTracking = useSmartCubeStore(state => state.startScrambleTracking);
  const recalibrateGyro = useSmartCubeStore(state => state.recalibrateGyro);
  const resetSolve = useSmartCubeStore(state => state.resetSolve);

  const isGyroActive = useSmartCubeStore(state => state.isGyroActive);
  const toggleGyroActive = useSmartCubeStore(state => state.toggleGyroActive);

  const isMacModalOpen = useSmartCubeStore(state => state.isMacModalOpen);
  const openMacModal = useSmartCubeStore(state => state.openMacModal);
  const closeMacModal = useSmartCubeStore(state => state.closeMacModal);
  const setMacAddress = useSmartCubeStore(state => state.setMacAddress);
  const clearMac = useSmartCubeStore(state => state.clearMac);
  const macAddress = useSmartCubeStore(state => state.macAddress);
  const errorMessage = useSmartCubeStore(state => state.errorMessage);
  const persistenceError = useSmartCubeStore(state => state.persistenceError);

  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [selectedSolveId, setSelectedSolveId] = useState(null);

  const [liveTickMs, setLiveTickMs] = useState(0);
  const [inspectionElapsedMs, setInspectionElapsedMs] = useState(0);

  // Synchronisation 60fps du chrono sur wallStartTime
  useEffect(() => {
    if (timerStatus !== 'solving') return undefined;
    let animId;
    const updateTick = () => {
      const start = wallStartTime || timerStartTime || Date.now();
      setLiveTickMs(Math.max(1, Date.now() - start));
      animId = requestAnimationFrame(updateTick);
    };
    animId = requestAnimationFrame(updateTick);
    return () => cancelAnimationFrame(animId);
  }, [timerStatus, wallStartTime, timerStartTime]);

  // Synchronisation 60fps de l'inspection WCA 15s
  useEffect(() => {
    if (timerStatus !== 'inspecting') return undefined;
    let animId;
    const start = inspectionStartTime || Date.now();
    const updateInspection = () => {
      setInspectionElapsedMs(Math.max(0, Date.now() - start));
      animId = requestAnimationFrame(updateInspection);
    };
    animId = requestAnimationFrame(updateInspection);
    return () => cancelAnimationFrame(animId);
  }, [timerStatus, inspectionStartTime]);

  const liveDisplayMs = timerStatus === 'solving' ? liveTickMs : elapsedMs;

  // Son de victoire dès que le cube est résolu
  const prevTimerStatus = useRef(timerStatus);
  useEffect(() => {
    if (prevTimerStatus.current === 'solving' && timerStatus === 'solved') {
      try {
        playSolveVictorySound();
      } catch {
        // Fallback sécurisé
      }
    }
    prevTimerStatus.current = timerStatus;
  }, [timerStatus]);

  // Initialisation du cube 3x3 et lancement auto du guide de mélange
  useEffect(() => {
    useCubeStore.getState().initCube(3);
    const st = useSmartCubeStore.getState();
    if (st.timerStatus === 'idle') {
      st.startScrambleTracking(st.scramble, { autoInspect: true });
    }
    return () => {
      const current = useSmartCubeStore.getState();
      if (current.connectionStatus !== 'connected') {
        current.cancelPendingScramble();
      }
    };
  }, []);

  const handleConnectClick = () => {
    if (connectionStatus === 'connected') {
      disconnect();
    } else {
      const cached = loadCachedMac();
      if (!cached) {
        openMacModal();
      } else {
        void connect().catch(() => {});
      }
    }
  };

  const handleSaveMacAndConnect = (mac, remember) => {
    if (!remember) clearMac();
    setMacAddress(mac, remember);
    void connect(null, mac).catch(() => {});
  };

  const handleStartNextGuidedScramble = () => {
    startScrambleTracking(null, { autoInspect: true });
  };

  const handleQuitScramble = () => {
    useCubeStore.getState().initCube(3);
    startScrambleTracking(null, { autoInspect: true });
  };


  const activeScrambleMoves = useMemo(() => {
    if (Array.isArray(scrambleMoves) && scrambleMoves.length > 0) return scrambleMoves;
    if (Array.isArray(scrambleTracking?.expectedMoves) && scrambleTracking.expectedMoves.length > 0) {
      return scrambleTracking.expectedMoves;
    }
    return (scramble || '')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
  }, [scrambleMoves, scrambleTracking, scramble]);

  const activeScrambleIndex = typeof scrambleIndex === 'number'
    ? scrambleIndex
    : (scrambleTracking?.currentMoveIndex ?? 0);

  const visibleScrambleTokens = useMemo(() => {
    const tokens = activeScrambleMoves.map((moveToken, idx) => ({
      moveToken,
      idx
    }));
    if (scrambleError && timerStatus === 'scrambling') {
      return tokens.filter(item => item.idx >= activeScrambleIndex);
    }
    return tokens;
  }, [activeScrambleMoves, scrambleError, timerStatus, activeScrambleIndex]);

  // Le bandeau de mélange s'affiche pendant le mélange, disparaît pendant l'inspection/résolution, et réapparaît une fois résolu
  const showScrambleBanner =
    timerStatus === 'scrambling' ||
    timerStatus === 'idle' ||
    timerStatus === 'solved';

  const inspectionInfo = useMemo(() => {
    const elapsedSec = inspectionElapsedMs / 1000;
    const remainingSec = Math.max(0, 15 - elapsedSec);
    const pct = Math.min(100, Math.max(0, (remainingSec / 15) * 100));
    if (elapsedSec >= 17) {
      return { text: 'DNF', color: 'text-rose-400', bar: 'bg-rose-500', pct: 0 };
    }
    if (elapsedSec >= 15) {
      return { text: '+2', color: 'text-rose-300', bar: 'bg-rose-500', pct: 0 };
    }
    if (elapsedSec >= 12) {
      return { text: `${remainingSec.toFixed(1)}s`, color: 'text-rose-300', bar: 'bg-rose-500', pct };
    }
    if (elapsedSec >= 8) {
      return { text: `${remainingSec.toFixed(1)}s`, color: 'text-amber-300', bar: 'bg-amber-400', pct };
    }
    return { text: `${remainingSec.toFixed(1)}s`, color: 'text-orange-300', bar: 'bg-orange-400', pct };
  }, [inspectionElapsedMs]);

  // Dernière résolution pour l'affichage en bas de l'écran une fois terminé
  const latestSolve = sessionSolves.length > 0 ? sessionSolves[sessionSolves.length - 1] : null;
  const postSolveAnalysis = useMemo(() => {
    return buildSolveAnalysis(latestSolve, moveHistory);
  }, [latestSolve, moveHistory]);


  return (
    <div className="flex flex-col h-[100dvh] w-full bg-[#1b2023] text-[#f0f1ed] overflow-hidden select-none">
      {/* 1. EN-TÊTE MINIMALISTE SUR UNE SEULE LIGNE : Retour + Connecté + Batterie + Déconnecter */}
      <header className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-1.5 sm:gap-2 px-2.5 sm:px-5 min-h-14 py-1.5 bg-[#202629] border-b border-[#394144] shrink-0 z-20">
        <h1 className="sr-only">{t('smartCube.pageTitle', 'Smart Cube GAN Bluetooth 3D')}</h1>
        <BackButton
          onClick={() => navigate(paths.smartCube())}
          label={t('smartCube.title', 'Smart Cube')}
          compactOnMobile
        />

        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-wrap sm:flex-nowrap justify-end">
          <Link
            to={paths.smartCubeQuiz()}
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 min-h-8 rounded-full text-xs font-semibold bg-[#252b2e] border border-[#41494c] text-[#f0f1ed] hover:border-[#9eb5aa] shrink-0"
          >
            <Sparkles size={13} className="text-[#9eb5aa]" />
            <span>{t('smartCube.hub.quiz.short', 'Quiz')}</span>
          </Link>
          <Link
            to={paths.smartCubeAnalytics()}
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 min-h-8 rounded-full text-xs font-semibold bg-[#252b2e] border border-[#41494c] text-[#f0f1ed] hover:border-[#9eb5aa] shrink-0"
          >
            <Clock size={13} className="text-[#9eb5aa]" />
            <span>{t('smartCube.hub.analytics.short', 'Analyse')}</span>
          </Link>
          <ConnectionStatusPill status={connectionStatus} />

          <button
            type="button"
            onClick={() => refreshBattery && refreshBattery()}
            className="inline-flex items-center gap-1.5 px-2.5 min-h-10 sm:min-h-8 rounded-full text-[11px] sm:text-xs font-semibold bg-[#252b2e] border border-[#41494c] text-slate-200 hover:border-[#9eb5aa] cursor-pointer shrink-0"
            title={t('smartCube.telemetry.battery', 'Batterie')}
          >
            <BatteryIcon level={batteryLevel} isConnected={connectionStatus === 'connected'} />
            <span>
              {connectionStatus === 'connected' && typeof batteryLevel === 'number' && !isNaN(batteryLevel)
                ? `${batteryLevel}%`
                : '--%'}
            </span>
          </button>

          <button
            onClick={handleConnectClick}
            disabled={!isBluetoothSupported || connectionStatus === 'connecting'}
            className={`inline-flex items-center gap-1.5 px-3 min-h-10 sm:min-h-8 rounded-full text-[11px] sm:text-xs font-semibold border transition-colors cursor-pointer shrink-0 ${
              connectionStatus === 'connected'
                ? 'bg-[#252b2e] border-[#56615e] text-slate-200 hover:border-rose-400 hover:text-rose-300'
                : 'bg-[#9eb5aa] border-[#9eb5aa] text-[#1b2023] font-bold hover:bg-[#b0c6bc]'
            } ${!isBluetoothSupported ? 'opacity-50 cursor-not-allowed' : ''}`}
          >
            <BluetoothIcon className="w-3.5 h-3.5" />
            <span className="truncate max-w-[85px] min-[390px]:max-w-none">
              {connectionStatus === 'connected'
                ? t('smartCube.action.disconnect', 'Déconnecter')
                : connectionStatus === 'connecting'
                ? t('smartCube.action.connecting', 'Connexion...')
                : t('smartCube.action.connect', 'Connecter cube')}
            </span>
          </button>
        </div>
      </header>

      {persistenceError && (
        <div role="alert" className="mx-3 mt-2 shrink-0 rounded-lg border border-rose-700/60 bg-rose-950/50 px-3 py-2 text-xs text-rose-200">
          {t('smartCube.history.persistenceError', 'Unable to save solve history on this device. Export your solves to avoid losing them.')}
        </div>
      )}

      {/* Alertes compactes si navigateur non supporté ou erreur BLE */}
      {!isBluetoothSupported && (
        <div className="mx-3 mt-2 shrink-0 flex items-center gap-2.5 px-3 py-2 rounded-lg bg-amber-950/70 border border-amber-600/70 text-amber-200 text-xs">
          <AlertTriangle size={16} className="shrink-0 text-amber-400" />
          <div className="truncate">
            <span className="font-semibold text-amber-100 mr-1">
              {t('smartCube.bluetoothUnavailableTitle', 'Navigateur non compatible Web Bluetooth')} :
            </span>
            <span>
              {t('smartCube.bluetoothUnavailableDesc', 'Utilisez Chrome, Edge, Brave ou Bluefy sur iOS.')}
            </span>
          </div>
        </div>
      )}

      {connectionStatus === 'error' && (
        <div className="mx-3 mt-2 shrink-0 flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#2b2123] border border-rose-900/60 text-rose-200 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle size={15} className="text-rose-400 shrink-0" />
            <span className="truncate">{errorMessage || t('smartCube.status.error', 'Erreur Bluetooth')}</span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={openMacModal}
              className="px-2 py-0.5 text-[11px] font-semibold rounded bg-rose-950/80 border border-rose-800 text-rose-200 hover:border-rose-600 cursor-pointer"
            >
              {t('smartCube.action.changeMac', 'MAC')}
            </button>
            <button
              onClick={() => void connect().catch(() => {})}
              className="px-2 py-0.5 text-[11px] font-semibold rounded bg-[#252b2e] border border-[#41494c] hover:border-[#9eb5aa] text-white cursor-pointer"
            >
              {t('common.retry', 'Réessayer')}
            </button>
          </div>
        </div>
      )}

      {/* 2. BANDEAU DE MÉLANGE */}
      {showScrambleBanner && (
        <section className="mx-2.5 sm:mx-auto sm:w-full sm:max-w-2xl mt-2 px-3 py-2.5 rounded-xl bg-[#202629] border border-[#394144] shrink-0 z-10">
          <div className="flex items-center justify-between gap-2 mb-1.5 text-[11px]">
            <div className="flex items-center gap-2">
              <span className="font-bold uppercase tracking-wider text-[#9eb5aa]">
                {t('smartCube.telemetry.scramble', 'Mélange')}
              </span>
              {scrambleGenerationStatus === 'loading' && (
                <span role="status" aria-live="polite">
                  {t('smartCube.scramble.generating', 'Génération du mélange…')}
                </span>
              )}
              {timerStatus === 'scrambling' && (
                <span className="px-1.5 py-0.5 rounded font-mono text-[10px] font-bold bg-[#252b2e] border border-[#41494c] text-slate-300">
                  {activeScrambleIndex}/{activeScrambleMoves.length}
                </span>
              )}
              {timerStatus === 'solved' && (
                <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-[#252b2e] border border-[#385a49] text-[#9eb5aa]">
                  {t('smartCube.scramble.readyBadge', 'Terminé')}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 flex-wrap justify-end">
              {timerStatus === 'scrambling' && (
                <>
                  <button
                    type="button"
                    onClick={handleQuitScramble}
                    disabled={scrambleGenerationStatus === 'loading'}
                    className="inline-flex items-center gap-1 px-2.5 min-h-9 sm:min-h-7 rounded bg-[#252b2e] border border-rose-900/60 text-[11px] font-semibold text-rose-300 hover:border-rose-500 hover:text-rose-200 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    title={t('smartCube.action.quitScrambleDesc', 'Réinitialiser le cube et générer un nouveau mélange')}
                  >
                    <QuitIcon className="w-3 h-3" />
                    <span>{t('smartCube.action.quitScramble', 'Quitter')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => newScramble(scramble, { autoInspect: true })}
                    disabled={!scramble || scrambleGenerationStatus === 'loading'}
                    className="inline-flex items-center gap-1 px-2.5 min-h-9 sm:min-h-7 rounded bg-[#252b2e] border border-[#41494c] text-[11px] font-semibold text-slate-300 hover:border-[#9eb5aa] hover:text-white disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <EyeIcon className="w-3 h-3" />
                    <span>{t('smartCube.action.inspect', 'Passer')}</span>
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={handleStartNextGuidedScramble}
                disabled={scrambleGenerationStatus === 'loading'}
                className="inline-flex items-center gap-1 px-2.5 min-h-9 sm:min-h-7 rounded bg-[#252b2e] border border-[#41494c] hover:border-[#9eb5aa] disabled:opacity-50 disabled:cursor-not-allowed text-[11px] font-semibold text-[#f0f1ed] cursor-pointer"
              >
                <Sparkles size={11} />
                <span>
                  {timerStatus === 'solved'
                    ? t('smartCube.action.nextScramble', 'Mélanger le suivant')
                    : t('smartCube.action.scramble', 'Changer')}
                </span>
              </button>
            </div>
          </div>

          {scrambleGenerationError && (
            <div role="alert" className="mb-1.5 rounded-lg border border-rose-900/70 bg-[#2f2224] px-2.5 py-1 text-xs text-rose-200">
              {t('smartCube.scramble.generationError', 'Impossible de générer le mélange. Réessayez.')}
            </div>
          )}

          {/* Alerte d'erreur si une mauvaise face est tournée */}
          {timerStatus === 'scrambling' && scrambleError && (
            <div className="mb-1.5 flex items-center justify-between gap-2 px-2.5 py-1 rounded-lg bg-[#2f2224] border border-rose-900/70 text-rose-200 text-xs font-medium">
              <span>{t('smartCube.scramble.wrongMove', 'Mauvais mouvement ! Inverse ajouté au mélange :')}</span>
              <span className="px-2 py-0.5 rounded font-mono font-bold bg-rose-900/80 text-white">
                {scrambleError}
              </span>
            </div>
          )}

          {/* Jetons du mélange */}
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1 sm:gap-1.5 select-text">
            {visibleScrambleTokens.map(({ moveToken, idx }) => {
              const isDone = timerStatus === 'scrambling' ? idx < activeScrambleIndex : timerStatus === 'solved';
              const isCurrent = timerStatus === 'scrambling' && idx === activeScrambleIndex;
              const isHalfDone = isCurrent && scrambleSubStep === 1;

              let tokenClass = 'text-slate-300 border-transparent';
              if (isDone) {
                tokenClass = 'text-slate-500 border-transparent';
              } else if (isCurrent) {
                tokenClass = scrambleError
                  ? 'bg-rose-900/60 text-rose-200 border-rose-500/70'
                  : 'bg-[#303a37] text-white border-[#9eb5aa]';
              }

              return (
                <span
                  key={`${moveToken}-${idx}`}
                  className={`inline-flex items-center justify-center min-w-[26px] px-1.5 py-0.5 rounded border font-mono text-xs sm:text-sm font-semibold transition-colors ${tokenClass}`}
                >
                  <span>{moveToken}</span>
                  {isHalfDone && (
                    <span className="ml-0.5 text-[9px] text-amber-200">½</span>
                  )}
                </span>
              );
            })}
          </div>
        </section>
      )}

      {/* 3. ZONE CENTRALE : CUBE VIRTUEL 3D PLEIN ÉCRAN */}
      <div className="flex-1 min-h-0 relative w-full flex items-center justify-center overflow-hidden touch-none">
        {/* Contrôles Gyro & Recentrage flottants très discrets en haut du canvas */}
        <div className="absolute top-2.5 left-3 right-3 z-10 flex items-center justify-between pointer-events-none">
          <button
            type="button"
            onClick={() => toggleGyroActive()}
            className={`pointer-events-auto inline-flex items-center gap-1.5 px-3 min-h-10 sm:min-h-8 rounded-md text-[11px] font-semibold border cursor-pointer transition-colors ${
              isGyroActive
                ? 'bg-[#202629] border-[#385a49] text-[#9eb5aa]'
                : 'bg-[#202629] border-[#394144] text-slate-400'
            }`}
            title={t('smartCube.telemetry.gyroToggle', 'Gyroscope')}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${isGyroActive ? 'bg-[#9eb5aa]' : 'bg-slate-500'}`} />
            <span>
              {t('smartCube.telemetry.gyroToggle', 'Gyro')}: {isGyroActive ? t('smartCube.telemetry.gyroActive', 'Actif') : t('smartCube.telemetry.gyroInactive', 'Inactif')}
            </span>
          </button>

          <div className="flex items-center gap-1.5 pointer-events-auto">
            <button
              type="button"
              onClick={recalibrateGyro}
              className="px-3 min-h-10 sm:min-h-8 rounded-md bg-[#202629] border border-[#394144] hover:border-[#9eb5aa] text-[11px] font-semibold text-[#f0f1ed] cursor-pointer"
              title={t('smartCube.action.recalibrate', 'Recentrer orientation 3D')}
            >
              {t('smartCube.action.recalibrateShort', 'Recentrer')}
            </button>
            {timerStatus !== 'scrambling' && (
              <button
                type="button"
                onClick={resetSolve}
                className="px-3 min-h-10 sm:min-h-8 rounded-md bg-[#202629] border border-[#394144] hover:border-rose-400 text-[11px] font-semibold text-slate-300 cursor-pointer"
              >
                {t('smartCube.action.reset', 'Réinitialiser')}
              </button>
            )}
          </div>
        </div>

        <div
          className="w-full h-full touch-none overflow-hidden"
          role="group"
          aria-label={t('smartCube.view3d', 'Vue 3D temps réel')}
        >
          <Canvas
            role="img"
            aria-label={t('smartCube.view3d', 'Vue 3D temps réel')}
            camera={{ position: [3.8, 4.2, 5.5], fov: 62 }}
          >
            <CubeLighting />
            <SmartCube3DScene controlsRef={controlsRef} />
            <TrackballControls ref={controlsRef} noPan noZoom rotateSpeed={4} />
          </Canvas>
        </div>
      </div>

      {/* 4. ZONE INFÉRIEURE (BOTTOM DOCK) : Timer, Phases CFOP et Bouton "Tous les temps" */}
      <footer className="px-3 pb-3 pt-1.5 sm:px-5 sm:pb-4 shrink-0 z-10 w-full max-w-2xl mx-auto flex flex-col gap-2">
        {/* ÉTAT A : En cours de mélange */}
        {(timerStatus === 'scrambling' || timerStatus === 'idle') && (
          <div className="p-3 rounded-xl bg-[#202629] border border-[#394144] flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 sm:gap-3">
            {!scramble ? (
              scrambleGenerationError ? (
                <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
                  <span className="w-2 h-2 rounded-full bg-rose-400 shrink-0" />
                  <div className="text-xs sm:text-sm font-bold text-rose-200" role="alert">
                    {t('smartCube.scramble.generationError', 'Impossible de générer le mélange. Réessayez.')}
                  </div>
                  <button
                    type="button"
                    onClick={handleStartNextGuidedScramble}
                    disabled={scrambleGenerationStatus === 'loading'}
                    className="px-2.5 py-1 rounded-md bg-[#252b2e] border border-[#9eb5aa] text-[11px] font-bold text-white hover:bg-[#303a37] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {t('common.retry', 'Réessayer')}
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse shrink-0" />
                  <div className="truncate">
                    <div className="text-xs sm:text-sm font-bold text-white">
                      {t('smartCube.scramble.generating', 'Génération du mélange…')}
                    </div>
                    <div className="text-[11px] text-[#94a3b8]">
                      {t('common.loading', 'Chargement en cours…')}
                    </div>
                  </div>
                </div>
              )
            ) : (
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-2 h-2 rounded-full bg-[#9eb5aa] shrink-0" />
                <div className="truncate">
                  <div className="text-xs sm:text-sm font-bold text-white">
                    {t('smartCube.timer.scrambling', 'Effectuez le mélange sur le cube')}
                  </div>
                  <div className="text-[11px] text-[#94a3b8]">
                    {t('smartCube.timer.ready', 'L’inspection démarrera dès la fin du mélange')}
                  </div>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setIsHistoryOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#252b2e] border border-[#41494c] hover:border-[#9eb5aa] text-xs font-semibold text-[#f0f1ed] cursor-pointer shrink-0"
            >
              <ListIcon className="w-3.5 h-3.5 text-[#9eb5aa]" />
              <span>{t('smartCube.history.title', 'Tous les temps')} ({sessionSolves.length})</span>
            </button>
          </div>
        )}

        {/* ÉTAT B : Inspection WCA (15s) ou Mélangé prêt à démarrer */}
        {(timerStatus === 'inspecting' || timerStatus === 'scrambled') && (
          <div className="p-3.5 rounded-xl bg-[#202629] border border-[#394144] flex flex-col items-center gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-300">
              <Clock size={13} />
              <span>
                {timerStatus === 'inspecting'
                  ? t('smartCube.timer.inspecting', 'Inspection WCA')
                  : t('smartCube.timer.scrambled', 'Mélangé — Tournez pour lancer')}
              </span>
            </div>

            <div className={`text-5xl sm:text-6xl font-mono font-extrabold tracking-tight leading-none ${
              timerStatus === 'inspecting' ? inspectionInfo.color : 'text-amber-200'
            }`}>
              {timerStatus === 'inspecting' ? inspectionInfo.text : '0.00'}
            </div>

            {timerStatus === 'inspecting' && (
              <div className="w-full h-1.5 rounded-full bg-[#252b2e] overflow-hidden">
                <div
                  className={`h-full transition-all duration-75 ${inspectionInfo.bar}`}
                  style={{ width: `${inspectionInfo.pct}%` }}
                />
              </div>
            )}

            <div className="w-full flex items-center justify-between pt-1 text-[11px] text-[#94a3b8]">
              <span>{t('smartCube.telemetry.waitingMove', 'Tournez n’importe quelle face pour démarrer')}</span>
              <button
                type="button"
                onClick={() => setIsHistoryOpen(true)}
                className="inline-flex items-center gap-1 font-semibold text-[#9eb5aa] hover:underline cursor-pointer"
              >
                <ListIcon className="w-3.5 h-3.5" />
                <span>{t('smartCube.history.toggle', 'Tous les temps')} ({sessionSolves.length})</span>
              </button>
            </div>
          </div>
        )}

        {/* ÉTAT C : Résolution en cours (Chrono géant + 4 phases CFOP en direct) */}
        {timerStatus === 'solving' && (
          <div className="p-3.5 rounded-xl bg-[#202629] border border-[#394144] flex flex-col gap-2.5">
            <div className="flex items-baseline justify-between gap-2">
              <div className="text-5xl sm:text-6xl font-mono font-extrabold tracking-tight leading-none text-white">
                {formatLiveTimer(liveDisplayMs)}
              </div>
              <div className="flex items-center gap-3 font-mono text-xs sm:text-sm">
                <span className="text-slate-300">
                  <strong className="text-white">{moveCount}</strong> {t('smartCube.telemetry.moves', 'mvt')}
                </span>
                <span className="text-[#9eb5aa] font-bold">
                  {currentTps.toFixed(2)} {t('smartCube.telemetry.liveTps', 'TPS')}
                </span>
              </div>
            </div>

            {/* Barre des 4 phases CFOP en direct */}
            <div className="grid grid-cols-4 gap-1.5">
              {CFOP_PHASE_ORDER.map(phase => {
                const split = phaseSplits?.[phase];
                const isDone = Boolean(split);
                const isCurrent = currentPhase === phase && !isDone;
                return (
                  <div
                    key={phase}
                    className={`px-2 py-1.5 rounded-lg border text-center transition-all ${
                      isDone
                        ? 'bg-[#252b2e] border-[#385a49] text-[#9eb5aa]'
                        : isCurrent
                        ? 'bg-[#252b2e] border-[#9eb5aa] text-white'
                        : 'bg-[#1c2124] border-[#343c3f] text-slate-500'
                    }`}
                  >
                    <div className="text-[10px] font-bold uppercase">{CFOP_PHASE_NAMES[phase]}</div>
                    <div className="text-xs font-mono font-bold mt-0.5">
                      {isDone
                        ? (split.skipped ? t('smartCube.cfop.skipped') : formatSplitSeconds(split.durationMs))
                        : isCurrent
                        ? t('smartCube.cfop.inProgress', '...')
                        : '--'}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ÉTAT D : Cube résolu ! (Temps final + Tableau des 4 phases CFOP façon Cube Station + Bouton Tous les temps) */}
        {timerStatus === 'solved' && (
          <div className="p-3 sm:p-3.5 rounded-xl bg-[#202629] border border-[#394144] flex flex-col gap-2.5">
            {/* Ligne supérieure : Badge Terminé + Temps encadré + Métriques globales */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="px-2 py-0.5 rounded-md bg-[#252b2e] border border-[#385a49] text-[#9eb5aa] text-[11px] font-semibold">
                  {t('smartCube.timer.solved', 'Terminé')}
                </span>
                <div className="px-3 py-1 rounded-lg bg-[#252b2e] border border-[#41494c] text-2xl sm:text-3xl font-mono font-extrabold text-white leading-none">
                  {formatSolveTime(
                    postSolveAnalysis?.totalMs ?? elapsedMs,
                    postSolveAnalysis?.solve?.penalty
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2.5 text-xs font-mono text-slate-300">
                <span>
                  {t('smartCube.telemetry.moves', 'Étapes')} <strong className="text-white">{postSolveAnalysis?.moveCount ?? moveCount}</strong>
                </span>
                <span>
                  {t('smartCube.telemetry.finalTps', 'TPS')} <strong className="text-[#9eb5aa]">{(postSolveAnalysis?.tps ?? finalTps ?? 0).toFixed(2)}</strong>
                </span>
                {postSolveAnalysis && (
                  <span>
                    {t('smartCube.history.colFluency', 'Fluence')} <strong className="text-slate-200">{postSolveAnalysis.fluency}</strong>
                  </span>
                )}
              </div>
            </div>

            {postSolveAnalysis && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {postSolveAnalysis.breakdown.map(item => (
                  <div
                    key={item.phase}
                    className={`p-2 rounded-lg border flex flex-col justify-between ${PHASE_BADGE_STYLES[item.phase]}`}
                  >
                    <div className="flex items-center justify-between text-[10px] font-bold">
                      <span className="px-1.5 py-0.2 rounded bg-black/30 text-white">{item.shortLabel}</span>
                      <span className="font-mono opacity-80">{item.skipped ? '0%' : `${item.pct}%`}</span>
                    </div>
                    <div className="text-xs sm:text-sm font-mono font-extrabold text-white mt-1">
                      {item.skipped ? t('smartCube.cfop.skipped') : formatSplitSeconds(item.durationMs)}
                    </div>
                    <div className="text-[10px] font-mono opacity-85 mt-0.5 flex items-center justify-between">
                      <span>{item.moves}m</span>
                      <span>{item.tps.toFixed(1)}t/s</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => {
                  setSelectedSolveId(null);
                  setIsHistoryOpen(true);
                }}
                className="flex-1 inline-flex items-center justify-center gap-2 min-h-11 sm:min-h-9 py-2 px-3 rounded-lg bg-[#252b2e] border border-[#41494c] hover:border-[#9eb5aa] text-xs font-semibold text-[#f0f1ed] cursor-pointer"
              >
                <ListIcon className="w-4 h-4 text-[#9eb5aa]" />
                <span>{t('smartCube.history.title', 'Tous les temps')} ({sessionSolves.length})</span>
              </button>

              {postSolveAnalysis?.solve && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSolveId(postSolveAnalysis.solve.id);
                    setIsHistoryOpen(true);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 min-h-11 sm:min-h-9 py-2 px-3 rounded-lg bg-[#252b2e] border border-[#41494c] hover:border-[#9eb5aa] text-xs font-semibold text-[#f0f1ed] cursor-pointer"
                >
                  <Play size={13} className="text-[#9eb5aa]" />
                  <span>{t('smartCube.replay.button', 'Détails')}</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleStartNextGuidedScramble}
                disabled={scrambleGenerationStatus === 'loading'}
                className="min-h-11 sm:min-h-9 py-2 px-3.5 rounded-lg bg-[#9eb5aa] hover:bg-[#b0c6bc] disabled:opacity-50 disabled:cursor-not-allowed text-xs font-bold text-[#1b2023] cursor-pointer"
              >
                {t('smartCube.action.scramble', 'Suivant')}
              </button>
            </div>
          </div>
        )}
      </footer>

      {/* 5. MODALE PLEIN ÉCRAN : HISTORIQUE & STATISTIQUES (composant partagé) */}
      {isHistoryOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-stretch sm:items-center justify-center p-0 sm:p-4">
          <SmartCubeAnalyticsPanel
            mode="modal"
            initialSelectedSolveId={selectedSolveId}
            onClose={() => {
              setSelectedSolveId(null);
              setIsHistoryOpen(false);
            }}
            fallbackMoveHistory={moveHistory}
            fallbackScramble={scramble}
          />
        </div>
      )}

      {/* MAC Address Modal */}
      <MacAddressModal
        isOpen={isMacModalOpen}
        initialMac={macAddress ?? (loadCachedMac() || '')}
        onClose={closeMacModal}
        onSaveAndConnect={handleSaveMacAndConnect}
        onForget={clearMac}
      />
    </div>
  );
}

export default SmartCubePage;