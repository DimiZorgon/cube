// src/utils/storage/profileExport.js
// Export / Import JSON (et Gzip .json.gz) du PROFIL GLOBAL de Cube Studio.
// Distinct de l'export Smart-Cube (src/utils/smartCube/solveExport.js).
// L'import applique exclusivement une fusion intelligente non destructive.

import { get as idbGet, set as idbSet } from 'idb-keyval';
import {
  getDefaultIdbStore,
  IDB_LEARNED_ALGOS_KEY,
  loadSmartCubeSolvesAsync,
  saveSmartCubeSolvesAsync,
  mergeImportedSolves
} from '../smartCube/sessionStorage.js';
import {
  serializeSolveForV3Export,
  readImportedSolvesFile
} from '../smartCube/solveExport.js';
import {
  loadAlgoStatsAsync,
  saveAlgoStatsAsync,
  normalizeAlgoStatsMap,
  mergeAlgoStats
} from './algoStatsStorage.js';
import {
  loadDailyHistoryAsync,
  saveDailyHistoryAsync,
  normalizeDailyHistory,
  mergeDailyHistory
} from './dailyHistoryStorage.js';
import { useLearnedAlgosStore, LEARNED_STORAGE_KEY } from '../../store/useLearnedAlgosStore.js';
import { useAlgoStatsStore } from '../../store/useAlgoStatsStore.js';
import { useDailyHistoryStore } from '../../store/useDailyHistoryStore.js';
import { useSmartCubeStore } from '../../store/useSmartCubeStore.js';
import { useSettingsStore, CUBE_STYLES, COLOR_PRESETS } from '../../store/useSettingsStore.js';
import {
  useVirtualCubeSessionStore,
  VIRTUAL_SESSIONS_STORAGE_KEY
} from '../../store/useVirtualCubeSessionStore.js';

export const PROFILE_EXPORT_VERSION = 1;
export const PROFILE_EXPORT_SOURCE = 'cube-studio-profile';

const SETTINGS_STORAGE_KEY = 'rubiks_settings_v1';
const TIMER_STORAGE_KEY = 'rubiks_cstimer_sessions_v1';
const PUZZLE_KEYS = ['2x2', '3x3', '4x4', '5x5'];
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function isSafeKey(key) {
  return typeof key === 'string' && key.length > 0 && !FORBIDDEN_KEYS.has(key);
}

function safeReadJson(key, fallback) {
  if (typeof localStorage === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function safeWriteJson(key, value) {
  if (typeof localStorage === 'undefined') return { ok: true };
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return { ok: true };
  } catch (error) {
    return { ok: false, error };
  }
}

function readHighScores() {
  const out = {};
  if (typeof localStorage === 'undefined') return out;
  for (const key of PUZZLE_KEYS) {
    try {
      const raw = localStorage.getItem(`rubiksHighScore_${key}`);
      const num = raw !== null ? Number(raw) : NaN;
      if (Number.isFinite(num) && num > 0) {
        out[key] = num;
      }
    } catch {
      // Ignore storage errors
    }
  }
  return out;
}

function normalizeVirtualSessions(raw) {
  const out = { '2x2': [], '3x3': [], '4x4': [], '5x5': [] };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const key of PUZZLE_KEYS) {
    if (Array.isArray(raw[key])) {
      out[key] = raw[key].filter(item => item && typeof item === 'object');
    }
  }
  return out;
}

function normalizeSettings(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const cubeStyle = CUBE_STYLES.includes(raw.cubeStyle)
    ? raw.cubeStyle
    : raw.hollowCube
    ? 'hollow'
    : 'stickerless';
  const colors = { ...COLOR_PRESETS.wca };
  if (raw.colors && typeof raw.colors === 'object' && !Array.isArray(raw.colors)) {
    for (const faceKey of Object.keys(COLOR_PRESETS.wca)) {
      const candidate = raw.colors[faceKey];
      if (typeof candidate === 'string' && HEX_COLOR_RE.test(candidate.trim())) {
        colors[faceKey] = candidate.trim();
      }
    }
  }

  return {
    cubeStyle,
    hollowCube: cubeStyle === 'hollow',
    colors,
    cubeScale: typeof raw.cubeScale === 'number' && Number.isFinite(raw.cubeScale) ? raw.cubeScale : 1,
    turnSpeed: typeof raw.turnSpeed === 'number' && Number.isFinite(raw.turnSpeed) ? raw.turnSpeed : 5.5,
    cameraSpeed: typeof raw.cameraSpeed === 'number' && Number.isFinite(raw.cameraSpeed) ? raw.cameraSpeed : 1,
    soundEnabled: raw.soundEnabled !== undefined ? Boolean(raw.soundEnabled) : true,
    soundVolume: typeof raw.soundVolume === 'number' && Number.isFinite(raw.soundVolume) ? raw.soundVolume : 0.7
  };
}

function normalizeTimerSessions(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  if (Array.isArray(raw.sessions)) {
    return {
      sessions: raw.sessions
        .filter(s => s && typeof s === 'object' && !Array.isArray(s))
        .map(s => ({
          id: typeof s.id === 'string' ? s.id : undefined,
          name: typeof s.name === 'string' ? s.name : undefined,
          solves: Array.isArray(s.solves) ? s.solves.filter(item => item && typeof item === 'object' && !Array.isArray(item)) : []
        }))
    };
  }
  const clean = {};
  for (const [key, list] of Object.entries(raw)) {
    if (!isSafeKey(key) || !Array.isArray(list)) continue;
    clean[key] = list.filter(item => item && typeof item === 'object' && !Array.isArray(item));
  }
  return Object.keys(clean).length > 0 ? clean : null;
}

export function mergeVirtualSessions(existing, incoming) {
  const base = normalizeVirtualSessions(existing);
  const inc = normalizeVirtualSessions(incoming);
  const merged = { '2x2': [], '3x3': [], '4x4': [], '5x5': [] };
  let addedCount = 0;

  for (const key of PUZZLE_KEYS) {
    const baseList = base[key];
    const seen = new Set(baseList.map(s => s?.id).filter(Boolean));
    const additions = [];
    for (const entry of inc[key]) {
      const id = typeof entry.id === 'string' && entry.id.trim() ? entry.id.trim() : null;
      if (id && seen.has(id)) continue;
      if (id) seen.add(id);
      additions.push(entry);
      addedCount += 1;
    }
    const combined = [...baseList, ...additions];
    combined.sort((a, b) => (Number(b?.timestamp) || 0) - (Number(a?.timestamp) || 0));
    merged[key] = combined;
  }

  return { sessions: merged, addedCount };
}

function timerSolveFingerprint(solve) {
  if (!solve || typeof solve !== 'object') return '';
  if (solve.id) return `id:${solve.id}`;
  return `${solve.date ?? solve.timestamp ?? ''}|${solve.time ?? ''}|${solve.scramble ?? ''}`;
}

export function mergeTimerSessions(existing, incoming) {
  const base = normalizeTimerSessions(existing);
  const inc = normalizeTimerSessions(incoming);
  if (!inc) return { data: base, addedCount: 0 };

  const isLegacySchema = (obj) => Boolean(obj && Array.isArray(obj.sessions));
  const countDictSolves = (dict) => {
    let count = 0;
    for (const val of Object.values(dict)) {
      if (Array.isArray(val)) count += val.length;
    }
    return count;
  };
  const countLegacySolves = (obj) => {
    let count = 0;
    for (const s of obj.sessions) {
      if (Array.isArray(s?.solves)) count += s.solves.length;
    }
    return count;
  };

  if (!base) {
    return {
      data: inc,
      addedCount: isLegacySchema(inc) ? countLegacySolves(inc) : countDictSolves(inc)
    };
  }

  // Legacy { sessions: [{ id, solves }] } schema support
  if (isLegacySchema(base) || isLegacySchema(inc)) {
    const baseSessions = isLegacySchema(base) ? base.sessions : [];
    const incSessions = isLegacySchema(inc) ? inc.sessions : [];
    if (baseSessions.length === 0 && incSessions.length === 0) {
      return { data: base, addedCount: 0 };
    }

    const nextSessions = baseSessions.map(s => ({
      ...s,
      solves: Array.isArray(s?.solves) ? [...s.solves] : []
    }));
    const byId = new Map(nextSessions.map(s => [s.id, s]).filter(([id]) => Boolean(id)));
    let addedCount = 0;

    for (const incSession of incSessions) {
      if (!incSession || typeof incSession !== 'object') continue;
      const target = incSession.id ? byId.get(incSession.id) : null;
      if (!target) {
        const cloned = {
          ...incSession,
          solves: Array.isArray(incSession.solves) ? [...incSession.solves] : []
        };
        nextSessions.push(cloned);
        if (cloned.id) byId.set(cloned.id, cloned);
        addedCount += cloned.solves.length;
        continue;
      }

      const seen = new Set(target.solves.map(timerSolveFingerprint).filter(Boolean));
      for (const solve of Array.isArray(incSession.solves) ? incSession.solves : []) {
        const fp = timerSolveFingerprint(solve);
        if (fp && seen.has(fp)) continue;
        if (fp) seen.add(fp);
        target.solves.push(solve);
        addedCount += 1;
      }
    }

    return {
      data: { ...base, sessions: nextSessions },
      addedCount
    };
  }

  // SpeedTimer dictionary schema: Record<sessionKey, Solve[]> (e.g. { "3x3x3_s1": [...] })
  const merged = {};
  for (const [key, list] of Object.entries(base)) {
    if (!isSafeKey(key)) continue;
    merged[key] = Array.isArray(list) ? [...list] : list;
  }
  let addedCount = 0;

  for (const [key, incList] of Object.entries(inc)) {
    if (!isSafeKey(key) || !Array.isArray(incList)) continue;
    const baseList = Array.isArray(merged[key]) ? merged[key] : [];
    const seen = new Set(baseList.map(timerSolveFingerprint).filter(Boolean));
    const additions = [];
    for (const solve of incList) {
      if (!solve || typeof solve !== 'object') continue;
      const fp = timerSolveFingerprint(solve);
      if (fp && seen.has(fp)) continue;
      if (fp) seen.add(fp);
      additions.push(solve);
      addedCount += 1;
    }
    merged[key] = [...baseList, ...additions];
  }

  return { data: merged, addedCount };
}

export function buildFullProfileExport(profileData = {}) {
  const smartCubeSolves = Array.isArray(profileData.smartCubeSolves)
    ? profileData.smartCubeSolves.map(serializeSolveForV3Export)
    : [];
  const algoStats = normalizeAlgoStatsMap(profileData.algoStats);
  const dailyHistory = normalizeDailyHistory(profileData.dailyHistory);
  const learnedAlgos = Array.isArray(profileData.learnedAlgos)
    ? [...new Set(profileData.learnedAlgos.filter(id => typeof id === 'string' && id.trim()).map(id => id.trim()))]
    : [];
  const virtualSessions = normalizeVirtualSessions(profileData.virtualSessions);
  const timerSessions = normalizeTimerSessions(profileData.timerSessions);
  const settings = normalizeSettings(profileData.settings);
  const highScores = profileData.highScores && typeof profileData.highScores === 'object'
    ? { ...profileData.highScores }
    : {};

  return {
    version: PROFILE_EXPORT_VERSION,
    source: PROFILE_EXPORT_SOURCE,
    exportedAt: new Date().toISOString(),
    settings,
    smartCubeSolves,
    algoStats,
    dailyHistory,
    learnedAlgos,
    virtualSessions,
    timerSessions,
    highScores
  };
}

export async function collectCurrentProfileAsync(customStore = null) {
  const store = customStore || getDefaultIdbStore();
  const readLearned = async () => {
    if (customStore) {
      try {
        const raw = await idbGet(IDB_LEARNED_ALGOS_KEY, customStore);
        return Array.isArray(raw) ? raw : [];
      } catch {
        return [];
      }
    }
    return useLearnedAlgosStore.getState().hydrate(store);
  };
  const [smartCubeResult, algoStats, dailyHistory, learnedHydrated] = await Promise.all([
    loadSmartCubeSolvesAsync(store),
    loadAlgoStatsAsync(store),
    loadDailyHistoryAsync(store),
    readLearned()
  ]);

  const localSettings = safeReadJson(SETTINGS_STORAGE_KEY, null);
  const settingsState = useSettingsStore.getState();
  const settings = localSettings || {
    cubeStyle: settingsState.cubeStyle,
    hollowCube: settingsState.hollowCube,
    colors: settingsState.colors,
    cubeScale: settingsState.cubeScale,
    turnSpeed: settingsState.turnSpeed,
    cameraSpeed: settingsState.cameraSpeed,
    soundEnabled: settingsState.soundEnabled,
    soundVolume: settingsState.soundVolume
  };

  const localLearned = safeReadJson(LEARNED_STORAGE_KEY, []);
  const learnedAlgos = [...new Set([...(Array.isArray(learnedHydrated) ? learnedHydrated : []), ...(Array.isArray(localLearned) ? localLearned : [])])];

  const virtualSessions = safeReadJson(
    VIRTUAL_SESSIONS_STORAGE_KEY,
    useVirtualCubeSessionStore.getState().sessions
  );
  const timerSessions = safeReadJson(TIMER_STORAGE_KEY, null);
  const highScores = readHighScores();

  return buildFullProfileExport({
    settings,
    smartCubeSolves: smartCubeResult.solves || [],
    algoStats,
    dailyHistory,
    learnedAlgos,
    virtualSessions,
    timerSessions,
    highScores
  });
}

export function parseImportedProfileJson(rawInput) {
  let parsed = rawInput;
  if (typeof rawInput === 'string') {
    try {
      parsed = JSON.parse(rawInput);
    } catch {
      throw new Error('JSON invalide : impossible de lire le fichier de profil.');
    }
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Format de profil non reconnu : objet JSON attendu.');
  }

  if (parsed.source !== PROFILE_EXPORT_SOURCE) {
    throw new Error('Ce fichier n’est pas un export de profil global Cube Studio.');
  }

  if (typeof parsed.version !== 'number' || parsed.version > PROFILE_EXPORT_VERSION) {
    throw new Error(`Version de profil v${parsed.version} non prise en charge.`);
  }

  return {
    version: parsed.version,
    source: parsed.source,
    exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : null,
    settings: normalizeSettings(parsed.settings),
    smartCubeSolves: Array.isArray(parsed.smartCubeSolves) ? parsed.smartCubeSolves : [],
    algoStats: normalizeAlgoStatsMap(parsed.algoStats),
    dailyHistory: normalizeDailyHistory(parsed.dailyHistory),
    learnedAlgos: Array.isArray(parsed.learnedAlgos)
      ? parsed.learnedAlgos.filter(id => typeof id === 'string' && id.trim()).map(id => id.trim())
      : [],
    virtualSessions: normalizeVirtualSessions(parsed.virtualSessions),
    timerSessions: normalizeTimerSessions(parsed.timerSessions),
    highScores: parsed.highScores && typeof parsed.highScores === 'object' ? parsed.highScores : {}
  };
}

export async function parseImportedProfileInput(input) {
  if (
    input &&
    typeof input === 'object' &&
    !(input instanceof Uint8Array) &&
    !(input instanceof ArrayBuffer) &&
    typeof input.arrayBuffer !== 'function'
  ) {
    return parseImportedProfileJson(input);
  }
  const text = await readImportedSolvesFile(input);
  return parseImportedProfileJson(text);
}

/**
 * Importe un profil global en fusion intelligente non destructive uniquement.
 */
export async function importGlobalProfileMergeAsync(rawInput, customStore = null) {
  const profile = await parseImportedProfileInput(rawInput);
  const store = customStore || getDefaultIdbStore();
  const warnings = [];

  // 1. Smart-Cube solves
  const existingSmart = await loadSmartCubeSolvesAsync(store);
  const mergedSmart = mergeImportedSolves(
    existingSmart.solves,
    profile.smartCubeSolves,
    existingSmart.nextSolveNumber
  );
  await saveSmartCubeSolvesAsync(mergedSmart.solves, mergedSmart.nextSolveNumber, store);
  if (!customStore) {
    useSmartCubeStore.setState({
      sessionSolves: mergedSmart.solves,
      nextSolveNumber: mergedSmart.nextSolveNumber,
      isHistoryHydrated: true
    });
  }

  // 2. CFOP algo stats
  const existingAlgoStats = await loadAlgoStatsAsync(store);
  const mergedAlgoStats = mergeAlgoStats(existingAlgoStats, profile.algoStats);
  await saveAlgoStatsAsync(mergedAlgoStats.statsByCase, store);
  if (!customStore) {
    useAlgoStatsStore.setState({
      statsByCase: mergedAlgoStats.statsByCase,
      isHydrated: true
    });
  }

  // 3. Daily history
  const existingDaily = await loadDailyHistoryAsync(store);
  const mergedDaily = mergeDailyHistory(existingDaily, profile.dailyHistory);
  await saveDailyHistoryAsync(mergedDaily.historyByDate, store);
  if (!customStore) {
    useDailyHistoryStore.setState({
      historyByDate: mergedDaily.historyByDate,
      isHydrated: true
    });
  }

  // 4. Learned algos (union merge; avoid mutating global store when customStore is passed)
  let learnedAdded = 0;
  if (customStore) {
    let existingIdbLearned = [];
    try {
      const rawIdb = await idbGet(IDB_LEARNED_ALGOS_KEY, customStore);
      if (Array.isArray(rawIdb)) existingIdbLearned = rawIdb;
    } catch {
      existingIdbLearned = [];
    }
    const existingLocalLearned = safeReadJson(LEARNED_STORAGE_KEY, []);
    const baseSet = new Set([
      ...(Array.isArray(existingLocalLearned) ? existingLocalLearned : []),
      ...existingIdbLearned
    ].filter(id => typeof id === 'string' && id.trim()).map(id => id.trim()));
    const nextLearned = [...baseSet];
    for (const id of profile.learnedAlgos) {
      if (!baseSet.has(id)) {
        baseSet.add(id);
        nextLearned.push(id);
        learnedAdded += 1;
      }
    }
    const learnedWrite = safeWriteJson(LEARNED_STORAGE_KEY, nextLearned);
    if (!learnedWrite.ok) warnings.push('learnedAlgos');
    try {
      await idbSet(IDB_LEARNED_ALGOS_KEY, nextLearned, customStore);
    } catch {
      warnings.push('learnedAlgos');
    }
  } else {
    learnedAdded = await useLearnedAlgosStore.getState().mergeLearnedIdsAsync(profile.learnedAlgos, store);
  }

  // 5. Virtual cube sessions
  const existingVirtual = safeReadJson(VIRTUAL_SESSIONS_STORAGE_KEY, {});
  const mergedVirtual = mergeVirtualSessions(existingVirtual, profile.virtualSessions);
  const virtualWrite = safeWriteJson(VIRTUAL_SESSIONS_STORAGE_KEY, mergedVirtual.sessions);
  if (!virtualWrite.ok) warnings.push('virtualSessions');
  if (!customStore) {
    useVirtualCubeSessionStore.setState({ sessions: mergedVirtual.sessions });
  }

  // 6. High scores (keep lowest valid timeMs)
  if (typeof localStorage !== 'undefined') {
    for (const key of PUZZLE_KEYS) {
      const incVal = Number(profile.highScores[key]);
      if (!Number.isFinite(incVal) || incVal <= 0) continue;
      const existingRaw = localStorage.getItem(`rubiksHighScore_${key}`);
      const existingVal = existingRaw !== null ? Number(existingRaw) : NaN;
      if (!existingRaw || Number.isNaN(existingVal) || incVal < existingVal) {
        try {
          localStorage.setItem(`rubiksHighScore_${key}`, String(incVal));
        } catch {
          if (!warnings.includes('highScores')) warnings.push('highScores');
        }
      }
    }
  }

  // 7. Speed timer sessions
  const existingTimer = safeReadJson(TIMER_STORAGE_KEY, null);
  const mergedTimer = mergeTimerSessions(existingTimer, profile.timerSessions);
  if (mergedTimer.data) {
    const timerWrite = safeWriteJson(TIMER_STORAGE_KEY, mergedTimer.data);
    if (!timerWrite.ok) warnings.push('timerSessions');
  }

  // 8. Local settings are never overwritten on profile import (non-destructive merge)

  return {
    smartCubeAdded: mergedSmart.addedCount,
    smartCubeSkipped: mergedSmart.skippedCount,
    algoStatsAdded: mergedAlgoStats.addedCount,
    dailyDatesMerged: mergedDaily.mergedDates,
    learnedAdded,
    virtualAdded: mergedVirtual.addedCount,
    timerAdded: mergedTimer.addedCount,
    warnings
  };
}
