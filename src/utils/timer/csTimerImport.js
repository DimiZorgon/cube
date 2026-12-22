// src/utils/timer/csTimerImport.js
// Parseur et fusion non destructive des exports JSON/TXT csTimer pour SpeedTimer uniquement.

export const SPEED_TIMER_STORAGE_KEY = 'rubiks_cstimer_sessions_v1';

const SUPPORTED_PUZZLE_PREFIXES = Object.freeze([
  ['222', '2x2x2'],
  ['333', '3x3x3'],
  ['444', '4x4x4'],
  ['555', '5x5x5']
]);

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isSafeKey(key) {
  return typeof key === 'string' && key.length > 0 && !FORBIDDEN_KEYS.has(key);
}

/**
 * Résout de manière déterministe l'epoch ms d'un solve SpeedTimer
 * (les solves natifs ont `{ id, time, penalty, scramble, date }` sans `.timestamp`).
 */
export function resolveSolveEpochMs(solve) {
  if (!solve || typeof solve !== 'object') return 0;
  const ts = Number(solve.timestamp);
  if (Number.isFinite(ts) && ts > 0) return ts;

  const idNum = Number(solve.id);
  if (Number.isFinite(idNum) && idNum > 1e11) return idNum;

  if (typeof solve.date === 'string' && solve.date.trim()) {
    const parsed = Date.parse(solve.date);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }

  return 0;
}

/**
 * Infère l'identifiant de puzzle SpeedTimer à partir des métadonnées csTimer (`properties.sessionData`).
 * Si `opt.scrType` est présent et non supporté (ex. `666`, `777`, `pyr`, `sq1`, `skewb`, `minx`, `clock`),
 * retourne `{ puzzleId: null, supported: false, scrType }`.
 */
export function inferPuzzleIdFromSessionMeta(meta, defaultPuzzleId = '3x3x3') {
  const scrTypeRaw = typeof meta?.opt?.scrType === 'string' ? meta.opt.scrType.trim() : '';
  const scrType = scrTypeRaw.toLowerCase();

  if (scrType) {
    for (const [prefix, puzzleId] of SUPPORTED_PUZZLE_PREFIXES) {
      if (scrType.startsWith(prefix)) {
        return { puzzleId, supported: true, scrType: scrTypeRaw };
      }
    }
    return { puzzleId: null, supported: false, scrType: scrTypeRaw };
  }

  const name = typeof meta?.name === 'string' ? meta.name.toLowerCase() : '';
  if (/\b2x2(?:x2)?\b/.test(name)) return { puzzleId: '2x2x2', supported: true, scrType: '' };
  if (/\b4x4(?:x4)?\b/.test(name)) return { puzzleId: '4x4x4', supported: true, scrType: '' };
  if (/\b5x5(?:x5)?\b/.test(name)) return { puzzleId: '5x5x5', supported: true, scrType: '' };
  if (/\b3x3(?:x3)?\b/.test(name)) return { puzzleId: '3x3x3', supported: true, scrType: '' };

  return { puzzleId: defaultPuzzleId, supported: true, scrType: '' };
}

function parseSessionDataObject(rawSessionData) {
  if (!rawSessionData) return {};
  if (typeof rawSessionData === 'string') {
    try {
      const parsed = JSON.parse(rawSessionData);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  if (typeof rawSessionData === 'object' && !Array.isArray(rawSessionData)) {
    return rawSessionData;
  }
  return {};
}

function formatShortTime(timestampMs) {
  if (!timestampMs || !Number.isFinite(timestampMs) || timestampMs <= 0) return '';
  try {
    return new Date(timestampMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function buildSolveFingerprint(solve) {
  const epochMs = resolveSolveEpochMs(solve);
  const timestampSec = epochMs > 0 ? Math.floor(epochMs / 1000) : 0;
  const time = Number(solve?.time) || 0;
  const scramble = typeof solve?.scramble === 'string' ? solve.scramble.trim() : '';
  return `${timestampSec}|${time}|${scramble}`;
}

/**
 * Parse un export csTimer (JSON string/TXT ou objet déjà parsé).
 * Retourne les sessions prêtes pour SpeedTimer (`{puzzleId}_s{sessionId}`), triées du plus récent au plus ancien.
 */
export function parseCsTimerExport(rawInput, { defaultPuzzleId = '3x3x3' } = {}) {
  let payload = rawInput;
  if (typeof rawInput === 'string') {
    const cleaned = rawInput.replace(/^\uFEFF/, '').trim();
    if (!cleaned) {
      throw new Error('Empty csTimer import payload');
    }
    try {
      payload = JSON.parse(cleaned);
    } catch (error) {
      throw new Error(`Invalid csTimer JSON: ${error?.message || 'parse failed'}`);
    }
  }

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('Invalid csTimer export object');
  }

  const sessionEntries = Object.entries(payload)
    .filter(([key, val]) => /^session(\d+)$/.test(key) && Array.isArray(val))
    .map(([key, val]) => ({
      key,
      sessionNum: key.slice('session'.length),
      items: val
    }))
    .sort((a, b) => Number(a.sessionNum) - Number(b.sessionNum));

  if (sessionEntries.length === 0) {
    throw new Error('No csTimer session arrays found');
  }

  const sessionDataMap = parseSessionDataObject(payload?.properties?.sessionData);

  const sessions = {};
  const sessionMeta = {};
  let totalParsedSolves = 0;
  let invalidSolvesCount = 0;
  let skippedUnsupportedSessions = 0;
  let skippedUnsupportedSolves = 0;

  for (const { sessionNum, items } of sessionEntries) {
    const meta = sessionDataMap[sessionNum] || sessionDataMap[Number(sessionNum)] || null;
    const inference = inferPuzzleIdFromSessionMeta(meta, defaultPuzzleId);

    if (!inference.supported || !inference.puzzleId) {
      skippedUnsupportedSessions += 1;
      skippedUnsupportedSolves += items.length;
      continue;
    }

    const sessionKey = `${inference.puzzleId}_s${sessionNum}`;
    const parsedSolves = [];

    items.forEach((entry, idx) => {
      if (!Array.isArray(entry) || !Array.isArray(entry[0])) {
        invalidSolvesCount += 1;
        return;
      }

      const penaltyCode = Number(entry[0][0]);
      const timeMs = Math.round(Number(entry[0][1]));
      if (!Number.isFinite(timeMs) || timeMs <= 0) {
        invalidSolvesCount += 1;
        return;
      }

      const penalty = penaltyCode === -1 ? 'DNF' : penaltyCode > 0 ? '+2' : null;
      const scramble = typeof entry[1] === 'string' ? entry[1].trim() : '';
      const rawTsSec = Number(entry[3]);
      const timestampSec =
        Number.isFinite(rawTsSec) && rawTsSec > 0 ? Math.floor(rawTsSec) : 0;
      const timestampMs = timestampSec > 0 ? timestampSec * 1000 : 0;

      const solveId = `cst_${sessionKey}_${timestampSec}_${timeMs}_${idx}`;
      const solve = {
        id: solveId,
        time: timeMs,
        penalty,
        scramble,
        date: formatShortTime(timestampMs),
        ...(timestampMs > 0 ? { timestamp: timestampMs } : {})
      };

      parsedSolves.push(solve);
    });

    totalParsedSolves += parsedSolves.length;
    const existingBucket = sessions[sessionKey] || [];
    const combined = [...existingBucket, ...parsedSolves];
    combined.sort((a, b) => resolveSolveEpochMs(b) - resolveSolveEpochMs(a));
    sessions[sessionKey] = combined;

    sessionMeta[sessionKey] = {
      puzzleId: inference.puzzleId,
      sessionId: sessionNum,
      name: typeof meta?.name === 'string' ? meta.name : '',
      scrType: inference.scrType
    };
  }

  return {
    sessions,
    sessionMeta,
    totalParsedSolves,
    invalidSolvesCount,
    skippedUnsupportedSessions,
    skippedUnsupportedSolves
  };
}

/**
 * Fusionne de manière non destructive et idempotente les sessions importées
 * avec la carte existante de `rubiks_cstimer_sessions_v1`.
 */
export function mergeCsTimerSessions(
  existingAllSessions,
  importedSessionsOrResult,
  { defaultPuzzleId = '3x3x3' } = {}
) {
  const skippedUnsupportedSessions =
    Number(importedSessionsOrResult?.skippedUnsupportedSessions) || 0;
  const rawIncoming =
    importedSessionsOrResult &&
    typeof importedSessionsOrResult === 'object' &&
    importedSessionsOrResult.sessions &&
    typeof importedSessionsOrResult.sessions === 'object' &&
    !Array.isArray(importedSessionsOrResult.sessions)
      ? importedSessionsOrResult.sessions
      : importedSessionsOrResult;

  const nextSessions = {};
  if (existingAllSessions && typeof existingAllSessions === 'object' && !Array.isArray(existingAllSessions)) {
    for (const [key, list] of Object.entries(existingAllSessions)) {
      if (!isSafeKey(key) || !Array.isArray(list)) continue;
      nextSessions[key] = list.map(item => (item && typeof item === 'object' ? { ...item } : item));
    }
  }

  let addedCount = 0;
  let skippedCount = 0;
  const importedSessionKeys = [];

  if (!rawIncoming || typeof rawIncoming !== 'object' || Array.isArray(rawIncoming)) {
    return {
      sessions: nextSessions,
      addedCount,
      skippedCount,
      skippedUnsupportedSessions,
      importedSessionKeys
    };
  }

  for (const [rawKey, incomingList] of Object.entries(rawIncoming)) {
    if (!isSafeKey(rawKey) || !Array.isArray(incomingList)) continue;

    const sessionMatch = rawKey.match(/^session(\d+)$/);
    const targetKey = sessionMatch ? `${defaultPuzzleId}_s${sessionMatch[1]}` : rawKey;
    if (!isSafeKey(targetKey)) continue;

    const existingList = Array.isArray(nextSessions[targetKey]) ? nextSessions[targetKey] : [];
    const seenIds = new Set();
    const existingFingerprintCounts = new Map();

    for (const item of existingList) {
      if (!item || typeof item !== 'object') continue;
      if (item.id !== undefined && item.id !== null) {
        seenIds.add(String(item.id));
      }
      const fp = buildSolveFingerprint(item);
      existingFingerprintCounts.set(fp, (existingFingerprintCounts.get(fp) || 0) + 1);
    }

    const mergedList = [...existingList];
    let addedToThisSession = 0;

    for (const incoming of incomingList) {
      if (!incoming || typeof incoming !== 'object') continue;
      const incomingId = incoming.id !== undefined && incoming.id !== null ? String(incoming.id) : '';
      const fp = buildSolveFingerprint(incoming);
      const fpCount = existingFingerprintCounts.get(fp) || 0;

      if ((incomingId && seenIds.has(incomingId)) || fpCount > 0) {
        if (fpCount > 0) {
          existingFingerprintCounts.set(fp, fpCount - 1);
        }
        skippedCount += 1;
        continue;
      }

      if (incomingId) seenIds.add(incomingId);
      mergedList.push({ ...incoming });
      addedCount += 1;
      addedToThisSession += 1;
    }

    mergedList.sort((a, b) => resolveSolveEpochMs(b) - resolveSolveEpochMs(a));
    nextSessions[targetKey] = mergedList;

    if (addedToThisSession > 0 || incomingList.length > 0) {
      importedSessionKeys.push(targetKey);
    }
  }

  return {
    sessions: nextSessions,
    addedCount,
    skippedCount,
    skippedUnsupportedSessions,
    importedSessionKeys
  };
}

/**
 * Helper complet : parse un fichier/chaîne csTimer puis fusionne avec les sessions existantes.
 */
export function importCsTimerToSessions(existingAllSessions, rawInput, options = {}) {
  const parsed = parseCsTimerExport(rawInput, options);
  const merged = mergeCsTimerSessions(existingAllSessions, parsed, options);
  return {
    ...merged,
    sessionMeta: parsed.sessionMeta,
    totalParsedSolves: parsed.totalParsedSolves,
    invalidSolvesCount: parsed.invalidSolvesCount,
    skippedUnsupportedSolves: parsed.skippedUnsupportedSolves
  };
}
