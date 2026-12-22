// src/components/SettingsPage.jsx
import React, { useState, useRef, useLayoutEffect } from 'react';
import '../styles/menu.css';
import '../styles/trainer.css';
import '../styles/settings.css';
import { useTranslation } from 'react-i18next';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import {
  ArrowLeftBox,
  ArrowDownBox,
  ArrowUpBox,
  Palette,
  Sparkles,
  Grid,
  Globe,
  Play
} from '@getpapillon/papicons';
import { BackButton } from './BackButton';
import { Cubie } from './Cubie';
import { CubeLighting } from './CubeLighting';
import { generateInitialCubies } from '../store/useCubeStore';
import { useSettingsStore, COLOR_PRESETS } from '../store/useSettingsStore';
import { applyQuarterTurn } from '../utils/algoParser';
import { playCubeTurnSound } from '../utils/audioSystem';
import {
  collectCurrentProfileAsync,
  importGlobalProfileMergeAsync
} from '../utils/storage/profileExport';
import { formatLocalDateKey } from '../utils/daily/dailyDate';
import {
  downloadBlobFile,
  compressJsonToGzip,
  isGzipSupported
} from '../utils/smartCube/solveExport';

const DICO_AXIS = { x: 0, y: 1, z: 2 };
const DEMO_MOVES = [
  { axis: 'y', value: [1], direction: 1 },
  { axis: 'x', value: [1], direction: 1 },
  { axis: 'y', value: [1], direction: -1 },
  { axis: 'x', value: [1], direction: -1 }
];

function PreviewCube3D({ cubies, activeTurn, onTurnComplete }) {
  const pivotRefs = useRef({});
  const currentAngle = useRef(0);
  const finishedRef = useRef(false);
  const cubeScale = useSettingsStore(state => state.cubeScale);
  const turnSpeed = useSettingsStore(state => state.turnSpeed);

  useLayoutEffect(() => {
    currentAngle.current = 0;
    finishedRef.current = false;
    Object.values(pivotRefs.current).forEach(grp => {
      if (grp) grp.rotation.set(0, 0, 0);
    });
  }, [cubies, activeTurn]);

  useFrame((_, delta) => {
    if (!activeTurn || finishedRef.current) return;

    currentAngle.current += turnSpeed * delta;
    const targetAngle = Math.PI / 2;
    const t = Math.min(1, currentAngle.current / targetAngle);
    const easedAngle = targetAngle * (1 - (1 - t) ** 3);
    const rotValue = easedAngle * -activeTurn.direction;

    for (const c of cubies) {
      const grp = pivotRefs.current[c.id];
      if (!grp) continue;
      const isMoving = activeTurn.value.some(
        v => Math.abs(c.position[DICO_AXIS[activeTurn.axis]] - v) < 0.1
      );
      if (isMoving) {
        grp.rotation[activeTurn.axis] = rotValue;
      } else {
        grp.rotation.set(0, 0, 0);
      }
    }

    if (currentAngle.current >= targetAngle) {
      finishedRef.current = true;
      onTurnComplete();
    }
  });

  return (
    <group scale={cubeScale}>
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
          />
        </group>
      ))}
    </group>
  );
}

const FACE_ITEMS = [
  { key: 'up', labelKey: 'settings.face.up', defaultLabel: 'Haut (U)' },
  { key: 'down', labelKey: 'settings.face.down', defaultLabel: 'Bas (D)' },
  { key: 'front', labelKey: 'settings.face.front', defaultLabel: 'Avant (F)' },
  { key: 'back', labelKey: 'settings.face.back', defaultLabel: 'Arrière (B)' },
  { key: 'right', labelKey: 'settings.face.right', defaultLabel: 'Droite (R)' },
  { key: 'left', labelKey: 'settings.face.left', defaultLabel: 'Gauche (L)' }
];

export function SettingsPage({ onBack }) {
  const { t } = useTranslation();

  const cubeStyle = useSettingsStore(state => state.cubeStyle);
  const colors = useSettingsStore(state => state.colors);
  const cubeScale = useSettingsStore(state => state.cubeScale);
  const turnSpeed = useSettingsStore(state => state.turnSpeed);
  const cameraSpeed = useSettingsStore(state => state.cameraSpeed);
  const soundEnabled = useSettingsStore(state => state.soundEnabled);
  const soundVolume = useSettingsStore(state => state.soundVolume);

  const setCubeStyle = useSettingsStore(state => state.setCubeStyle);
  const setFaceColor = useSettingsStore(state => state.setFaceColor);
  const applyColorPreset = useSettingsStore(state => state.applyColorPreset);
  const setCubeScale = useSettingsStore(state => state.setCubeScale);
  const setTurnSpeed = useSettingsStore(state => state.setTurnSpeed);
  const setCameraSpeed = useSettingsStore(state => state.setCameraSpeed);
  const setSoundEnabled = useSettingsStore(state => state.setSoundEnabled);
  const setSoundVolume = useSettingsStore(state => state.setSoundVolume);
  const resetSettings = useSettingsStore(state => state.resetSettings);

  const [previewCubies, setPreviewCubies] = useState(() => generateInitialCubies(3));
  const [turnQueue, setTurnQueue] = useState([]);
  const [profileStatus, setProfileStatus] = useState(null);
  const [isProfileBusy, setIsProfileBusy] = useState(false);
  const profileInputRef = useRef(null);

  const handleExportProfile = async (gzip = false) => {
    if (isProfileBusy) return;
    setIsProfileBusy(true);
    setProfileStatus(null);
    try {
      const payload = await collectCurrentProfileAsync();
      const jsonStr = JSON.stringify(payload);
      const stamp = formatLocalDateKey();
      if (gzip && isGzipSupported()) {
        const gzBytes = await compressJsonToGzip(jsonStr);
        downloadBlobFile(gzBytes, `cube-studio-profile-${stamp}.json.gz`, 'application/gzip');
      } else {
        downloadBlobFile(jsonStr, `cube-studio-profile-${stamp}.json`, 'application/json');
      }
      setProfileStatus({
        type: 'success',
        text: t('settings.profile.exportSuccess', { defaultValue: 'Profil global exporté.' })
      });
    } catch (err) {
      setProfileStatus({
        type: 'error',
        text: err?.message || t('settings.profile.exportError', { defaultValue: 'Échec de l’export du profil.' })
      });
    } finally {
      setIsProfileBusy(false);
    }
  };

  const handleImportProfile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsProfileBusy(true);
    setProfileStatus(null);
    try {
      const res = await importGlobalProfileMergeAsync(file);
      const baseText = t('settings.profile.importSuccess', {
        smartCube: res.smartCubeAdded,
        algos: res.algoStatsAdded,
        daily: res.dailyDatesMerged,
        learned: res.learnedAdded,
        defaultValue: `Fusion réussie : +${res.smartCubeAdded} solves Smart-Cube, +${res.algoStatsAdded} stats CFOP, ${res.dailyDatesMerged} jours Daily, +${res.learnedAdded} algos maîtrisés.`
      });
      const hasWarnings = Array.isArray(res.warnings) && res.warnings.length > 0;
      setProfileStatus({
        type: hasWarnings ? 'error' : 'success',
        text: hasWarnings
          ? `${baseText} (Stockage saturé : ${res.warnings.join(', ')})`
          : baseText
      });
    } catch (err) {
      setProfileStatus({
        type: 'error',
        text: err?.message || t('settings.profile.importError', { defaultValue: 'Échec de l’import du profil.' })
      });
    } finally {
      setIsProfileBusy(false);
    }
  };

  const activeTurn = turnQueue.length > 0 ? turnQueue[0] : null;

  const handleTestRotation = () => {
    if (turnQueue.length > 0) return;
    playCubeTurnSound();
    setTurnQueue([...DEMO_MOVES]);
  };

  const handleTurnComplete = () => {
    if (!activeTurn) return;
    playCubeTurnSound();
    setPreviewCubies(prev =>
      applyQuarterTurn(prev, activeTurn.axis, activeTurn.value, activeTurn.direction)
    );
    setTurnQueue(prev => prev.slice(1));
  };

  const isPresetActive = (presetKey) => {
    const preset = COLOR_PRESETS[presetKey];
    if (!preset) return false;
    return Object.keys(preset).every(
      k => (colors[k] || '').toLowerCase() === preset[k].toLowerCase()
    );
  };

  return (
    <div className="trainer-page settings-page">
      <header className="trainer-topbar">
        <BackButton onClick={onBack} label={t('common.backHome')} />

        <div className="trainer-topbar-actions">
          <button className="trainer-icon-btn settings-reset-btn" onClick={resetSettings}>
            <ArrowLeftBox size={16} />
            <span>{t('settings.reset', { defaultValue: 'Par défaut' })}</span>
          </button>
        </div>
      </header>

      <div className="menu-header-block settings-header-block">
        <span className="menu-eyebrow">
          {t('settings.eyebrow', { defaultValue: 'Personnalisation' })}
        </span>
        <h1 className="main-menu-title">
          {t('settings.title', { defaultValue: 'Paramètres du cube' })}
        </h1>
        <p className="main-menu-subtitle">
          {t('settings.subtitle', {
            defaultValue: 'Ajustez les couleurs, le rendu visuel, les vitesses et les effets sonores de votre cube.'
          })}
        </p>
      </div>

      <main className="settings-content">
        {/* Colonne Gauche : Aperçu 3D interactif */}
        <section className="settings-preview-card">
          <div className="settings-preview-topbar">
            <span className="canvas-Interactive-pill">
              <Globe size={14} />
              <span>{t('algo.dragToRotate', { defaultValue: 'Glissez pour orienter' })}</span>
            </span>
            <button
              type="button"
              className="settings-test-turn-btn"
              onClick={handleTestRotation}
              disabled={turnQueue.length > 0}
            >
              <Play size={14} />
              <span>{t('settings.testTurn', { defaultValue: 'Tester la vitesse' })}</span>
            </button>
          </div>

          <div className="settings-canvas-box">
            <Canvas camera={{ position: [5.8, 4.8, 6.2], fov: 48 }}>
              <CubeLighting />
              <PreviewCube3D
                cubies={previewCubies}
                activeTurn={activeTurn}
                onTurnComplete={handleTurnComplete}
              />
              <OrbitControls enablePan={false} enableZoom={false} />
            </Canvas>
          </div>

          <p className="settings-preview-caption">
            {t('settings.previewCaption', {
              defaultValue: 'Ces réglages s’appliquent aux modes Jouer, Entraînement et Démo 3D.'
            })}
          </p>
        </section>

        {/* Colonne Droite : Contrôles */}
        <section className="settings-controls-card">
          {/* 1. Style Visuel (Plein vs Creux / Stickers seuls) */}
          <div className="settings-group">
            <div className="settings-group-header">
              <Grid size={18} className="settings-group-icon" />
              <div>
                <h2 className="settings-group-title">
                  {t('settings.visual.title', { defaultValue: 'Visuel du Cube' })}
                </h2>
                <p className="settings-group-desc">
                  {t('settings.visual.desc', {
                    defaultValue: 'Affichez le cœur noir classique ou uniquement les stickers pour voir les faces opposées.'
                  })}
                </p>
              </div>
            </div>

            <div className="settings-segmented-control">
              <button
                type="button"
                className={`settings-segment-btn ${cubeStyle === 'stickerless' ? 'active' : ''}`}
                onClick={() => setCubeStyle('stickerless')}
              >
                <Palette size={16} />
                <span>{t('settings.visual.stickerless', { defaultValue: 'Stickerless' })}</span>
              </button>
              <button
                type="button"
                className={`settings-segment-btn ${cubeStyle === 'stickered' ? 'active' : ''}`}
                onClick={() => setCubeStyle('stickered')}
              >
                <Grid size={16} />
                <span>{t('settings.visual.stickered', { defaultValue: 'Stickered' })}</span>
              </button>
              <button
                type="button"
                className={`settings-segment-btn ${cubeStyle === 'hollow' ? 'active' : ''}`}
                onClick={() => setCubeStyle('hollow')}
              >
                <Sparkles size={16} />
                <span>{t('settings.visual.hollow', { defaultValue: 'Sans noyau' })}</span>
              </button>
            </div>
          </div>

          {/* 2. Taille, Vitesse & Caméra */}
          <div className="settings-group">
            <div className="settings-slider-row">
              <div className="settings-slider-label-row">
                <span className="settings-slider-label">
                  {t('settings.scale.label', { defaultValue: 'Taille du cube' })}
                </span>
                <span className="settings-slider-value">{Math.round(cubeScale * 100)}%</span>
              </div>
              <input
                type="range"
                className="settings-range-input"
                min="0.5"
                max="2.0"
                step="0.05"
                value={cubeScale}
                onChange={e => setCubeScale(parseFloat(e.target.value))}
              />
              <div className="settings-slider-ticks">
                <span>50%</span>
                <span>100%</span>
                <span>200%</span>
              </div>
            </div>

            <div className="settings-slider-row">
              <div className="settings-slider-label-row">
                <span className="settings-slider-label">
                  {t('settings.speed.label', { defaultValue: 'Vitesse de rotation' })}
                </span>
                <span className="settings-slider-value">{turnSpeed.toFixed(1)}</span>
              </div>
              <input
                type="range"
                className="settings-range-input"
                min="2"
                max="12"
                step="0.5"
                value={turnSpeed}
                onChange={e => setTurnSpeed(parseFloat(e.target.value))}
              />
              <div className="settings-slider-ticks">
                <span>{t('settings.speed.slow', { defaultValue: 'Lent' })}</span>
                <span>{t('settings.speed.normal', { defaultValue: 'Standard (5.5)' })}</span>
                <span>{t('settings.speed.fast', { defaultValue: 'Rapide' })}</span>
              </div>
            </div>

            <div className="settings-slider-row">
              <div className="settings-slider-label-row">
                <span className="settings-slider-label">
                  {t('settings.cameraSpeed.label', { defaultValue: 'Vitesse de la caméra' })}
                </span>
                <span className="settings-slider-value">{cameraSpeed.toFixed(1)}x</span>
              </div>
              <input
                type="range"
                className="settings-range-input"
                min="0.5"
                max="2.5"
                step="0.1"
                value={cameraSpeed}
                onChange={e => setCameraSpeed(parseFloat(e.target.value))}
              />
              <div className="settings-slider-ticks">
                <span>0.5x</span>
                <span>1.0x (Standard)</span>
                <span>2.5x</span>
              </div>
            </div>
          </div>

          {/* 3. Audio & Effets Sonores */}
          <div className="settings-group">
            <div className="settings-group-header">
              <Sparkles size={18} className="settings-group-icon" />
              <div>
                <h2 className="settings-group-title">
                  {t('settings.audio.title', { defaultValue: 'Effets Sonores' })}
                </h2>
                <p className="settings-group-desc">
                  {t('settings.audio.desc', {
                    defaultValue: 'Rotations mécaniques du cube, bips de chronomètre et sons de victoire.'
                  })}
                </p>
              </div>
            </div>

            <div className="settings-segmented-control" style={{ marginBottom: '1rem' }}>
              <button
                type="button"
                className={`settings-segment-btn ${soundEnabled ? 'active' : ''}`}
                onClick={() => {
                  setSoundEnabled(true);
                  playCubeTurnSound();
                }}
              >
                <span>{t('settings.audio.enabled', { defaultValue: 'Activés' })}</span>
              </button>
              <button
                type="button"
                className={`settings-segment-btn ${!soundEnabled ? 'active' : ''}`}
                onClick={() => setSoundEnabled(false)}
              >
                <span>{t('settings.audio.disabled', { defaultValue: 'Muet' })}</span>
              </button>
            </div>

            {soundEnabled && (
              <div className="settings-slider-row">
                <div className="settings-slider-label-row">
                  <span className="settings-slider-label">
                    {t('settings.audio.volume', { defaultValue: 'Volume des sons' })}
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                    <span className="settings-slider-value">{Math.round(soundVolume * 100)}%</span>
                    <button
                      type="button"
                      className="settings-test-turn-btn"
                      style={{ padding: '0.2rem 0.5rem', fontSize: '0.78rem' }}
                      onClick={playCubeTurnSound}
                    >
                      {t('settings.audio.test', { defaultValue: 'Tester' })}
                    </button>
                  </div>
                </div>
                <input
                  type="range"
                  className="settings-range-input"
                  min="0.1"
                  max="1"
                  step="0.05"
                  value={soundVolume}
                  onChange={e => setSoundVolume(parseFloat(e.target.value))}
                />
              </div>
            )}
          </div>

          {/* 4. Couleurs du Cube */}
          <div className="settings-group">
            <div className="settings-group-header">
              <Palette size={18} className="settings-group-icon" />
              <div>
                <h2 className="settings-group-title">
                  {t('settings.colors.title', { defaultValue: 'Couleurs du Cube' })}
                </h2>
                <p className="settings-group-desc">
                  {t('settings.colors.desc', {
                    defaultValue: 'Choisissez une palette rapide ou personnalisez chaque face.'
                  })}
                </p>
              </div>
            </div>

            <div className="settings-presets-row">
              <button
                type="button"
                className={`settings-preset-pill ${isPresetActive('wca') ? 'active' : ''}`}
                onClick={() => applyColorPreset('wca')}
              >
                {t('settings.preset.wca', { defaultValue: 'WCA Standard' })}
              </button>
              <button
                type="button"
                className={`settings-preset-pill ${isPresetActive('pastel') ? 'active' : ''}`}
                onClick={() => applyColorPreset('pastel')}
              >
                {t('settings.preset.pastel', { defaultValue: 'Pastel' })}
              </button>
              <button
                type="button"
                className={`settings-preset-pill ${isPresetActive('neon') ? 'active' : ''}`}
                onClick={() => applyColorPreset('neon')}
              >
                {t('settings.preset.neon', { defaultValue: 'Néon' })}
              </button>
            </div>

            <div className="settings-colors-grid">
              {FACE_ITEMS.map(item => (
                <label key={item.key} className="settings-color-item">
                  <span className="settings-color-face-name">
                    {t(item.labelKey, { defaultValue: item.defaultLabel })}
                  </span>
                  <div className="settings-color-picker-wrap">
                    <input
                      type="color"
                      className="settings-color-input"
                      value={colors[item.key]}
                      onChange={e => setFaceColor(item.key, e.target.value)}
                    />
                    <span className="settings-color-hex">{colors[item.key].toUpperCase()}</span>
                  </div>
                </label>
              ))}
            </div>
          </div>

          {/* 5. Profil Global (Export / Import non destructif) */}
          <div className="settings-group">
            <div className="settings-group-header">
              <ArrowDownBox size={18} className="settings-group-icon" />
              <div>
                <h2 className="settings-group-title">
                  {t('settings.profile.title', { defaultValue: 'Sauvegarde du profil global' })}
                </h2>
                <p className="settings-group-desc">
                  {t('settings.profile.desc', {
                    defaultValue: 'Exportez tout votre profil (réglages, solves Smart-Cube, stats CFOP, historique Daily, algos maîtrisés, sessions virtual et chrono). L’import fusionne sans jamais écraser vos données.'
                  })}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="settings-preset-pill"
                disabled={isProfileBusy}
                onClick={() => handleExportProfile(false)}
              >
                <ArrowDownBox size={14} />
                <span>{t('settings.profile.exportJson', { defaultValue: 'Exporter profil (.json)' })}</span>
              </button>
              <button
                type="button"
                className="settings-preset-pill"
                disabled={isProfileBusy}
                onClick={() => handleExportProfile(true)}
              >
                <ArrowDownBox size={14} />
                <span>{t('settings.profile.exportGz', { defaultValue: 'Exporter compressé (.json.gz)' })}</span>
              </button>
              <input
                ref={profileInputRef}
                type="file"
                accept="application/json,.json,application/gzip,.gz,.json.gz"
                className="hidden"
                aria-label={t('settings.profile.importLabel', { defaultValue: 'Fichier de profil JSON' })}
                onChange={handleImportProfile}
              />
              <button
                type="button"
                className="settings-preset-pill active"
                disabled={isProfileBusy}
                onClick={() => profileInputRef.current?.click()}
              >
                <ArrowUpBox size={14} />
                <span>{t('settings.profile.import', { defaultValue: 'Importer & fusionner' })}</span>
              </button>
            </div>

            {profileStatus && (
              <div
                role={profileStatus.type === 'error' ? 'alert' : 'status'}
                aria-live="polite"
                className={`mt-3 px-3 py-2 rounded-lg border text-xs font-semibold ${
                  profileStatus.type === 'error'
                    ? 'bg-rose-950/50 border-rose-700/60 text-rose-200'
                    : 'bg-emerald-950/50 border-emerald-700/60 text-emerald-200'
                }`}
              >
                {profileStatus.text}
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
