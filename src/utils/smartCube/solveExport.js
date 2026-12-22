// src/utils/smartCube/solveExport.js
import { getEffectiveTime } from './wcaStats.js';
import {
  getSolveElapsedMs,
  getSolveTimestamp,
  getSolvePenalty,
  isSolveDnf,
  getSolveMoves,
  getSolveMoveCount,
  getSolveTps,
  getSolvePauses,
  computeSolveFluency,
  getPhaseMoves,
  getPhaseTps
} from './solveMetrics.js';
import { normalizeSolveToV3 } from './sessionStorage.js';

export const EXPORT_VERSION = 3;

const DEFAULT_MAX_IMPORT_BYTES = 50 * 1024 * 1024;
const MAX_RAW_IMPORT_BYTES = 20 * 1024 * 1024;
const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

const CSV_HEADERS = [
  'id',
  'date_iso',
  'time_ms',
  'penalty',
  'effective_ms',
  'moves_count',
  'tps',
  'fluency',
  'pauses_count',
  'pauses_ms',
  'regrips_count',
  'cross_ms',
  'cross_moves',
  'cross_tps',
  'f2l_ms',
  'f2l_moves',
  'f2l_tps',
  'f2l1_ms',
  'f2l2_ms',
  'f2l3_ms',
  'f2l4_ms',
  'oll_ms',
  'oll_moves',
  'oll_tps',
  'oll_rec_ms',
  'pll_ms',
  'pll_moves',
  'pll_tps',
  'pll_rec_ms',
  'scramble',
  'moves'
];

function escapeCsvCell(value) {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function computeFluencyForCsv(solve, pauses) {
  if (typeof solve?.fluency === 'number' && Number.isFinite(solve.fluency)) {
    return solve.fluency;
  }
  const totalMs = getSolveElapsedMs(solve);
  const hasTimingSource = Boolean(solve?.pauses) || (Array.isArray(solve?.moveTimings) && solve.moveTimings.length > 0);
  if (totalMs <= 0 || !hasTimingSource) return '';
  return computeSolveFluency(solve, pauses);
}

export function isGzipSupported() {
  return typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';
}

export function isGzipBytes(bytes) {
  return bytes instanceof Uint8Array && bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
}

export async function compressJsonToGzip(jsonString) {
  if (typeof CompressionStream !== 'function') {
    throw new Error('CompressionStream is not supported in this environment.');
  }
  const rawBytes = textEncoder.encode(String(jsonString ?? ''));
  const stream = new Blob([rawBytes]).stream().pipeThrough(new CompressionStream('gzip'));
  const buffer = await new Response(stream).arrayBuffer();
  return new Uint8Array(buffer);
}

export async function decompressGzipToText(input, maxBytes = DEFAULT_MAX_IMPORT_BYTES) {
  if (typeof DecompressionStream !== 'function') {
    throw new Error('DecompressionStream is not supported in this environment.');
  }
  const bytes = input instanceof Uint8Array
    ? input
    : input instanceof ArrayBuffer
    ? new Uint8Array(input)
    : new Uint8Array(await input.arrayBuffer());

  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  const reader = stream.getReader();
  const chunks = [];
  let totalLength = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalLength += value.length;
      if (totalLength > maxBytes) {
        throw new Error('Fichier compressé trop volumineux.');
      }
      chunks.push(value);
    }
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  }

  const output = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.length;
  }
  return textDecoder.decode(output);
}

export async function readImportedSolvesFile(input, maxRawBytes = MAX_RAW_IMPORT_BYTES) {
  if (typeof input === 'string') {
    if (input.length > maxRawBytes) {
      throw new Error('Fichier JSON trop volumineux (max 20 Mo).');
    }
    return input;
  }

  let bytes;
  if (input instanceof Uint8Array) {
    if (input.byteLength > maxRawBytes) {
      throw new Error('Fichier trop volumineux (max 20 Mo).');
    }
    bytes = input;
  } else if (input instanceof ArrayBuffer) {
    if (input.byteLength > maxRawBytes) {
      throw new Error('Fichier trop volumineux (max 20 Mo).');
    }
    bytes = new Uint8Array(input);
  } else if (input && typeof input.arrayBuffer === 'function') {
    if (typeof input.size === 'number' && input.size > maxRawBytes) {
      throw new Error('Fichier trop volumineux (max 20 Mo).');
    }
    const buf = await input.arrayBuffer();
    if (buf.byteLength > maxRawBytes) {
      throw new Error('Fichier trop volumineux (max 20 Mo).');
    }
    bytes = new Uint8Array(buf);
  } else {
    throw new Error('Format de fichier non reconnu.');
  }

  if (isGzipBytes(bytes)) {
    return decompressGzipToText(bytes);
  }
  return textDecoder.decode(bytes);
}

export function serializeSolveForV3Export(solve) {
  const normalized = normalizeSolveToV3(solve);
  if (!normalized || typeof normalized !== 'object') return normalized;
  const { isShared: _dropShared, ...clean } = normalized;

  if (Array.isArray(clean.moveTimings) && clean.moveTimings.length > 0) {
    let prevRelMs = 0;
    clean.moveTimings = clean.moveTimings.map((entry, idx) => {
      const move = entry.move;
      const stepTime = Number(entry.stepTime) || 0;
      const relMs = Number(entry.relMs) || 0;
      const step = idx === 0
        ? Math.max(0, Math.round(stepTime > 0 ? stepTime : relMs))
        : Math.max(0, Math.round(stepTime > 0 ? stepTime : Math.max(0, relMs - prevRelMs)));
      prevRelMs = idx === 0 ? step : prevRelMs + step;
      return [move, step];
    });
  }

  return clean;
}

export function buildFullJsonExport(solves) {
  const safeSolves = Array.isArray(solves) ? solves : [];
  return {
    version: EXPORT_VERSION,
    exportedAt: new Date().toISOString(),
    source: 'cube-smartcube',
    count: safeSolves.length,
    solves: safeSolves.map(serializeSolveForV3Export)
  };
}

export function buildCsvExport(solves) {
  const safeSolves = Array.isArray(solves) ? solves : [];
  const rows = [CSV_HEADERS.join(',')];

  for (const solve of safeSolves) {
    if (!solve || typeof solve !== 'object') continue;
    const ts = getSolveTimestamp(solve);
    const dateIso = ts > 0 ? new Date(ts).toISOString() : '';
    const timeMs = getSolveElapsedMs(solve) || '';
    const penalty = getSolvePenalty(solve);
    const eff = getEffectiveTime(solve);
    const effectiveMs = eff === Infinity ? 'DNF' : eff;
    const splits = solve.splits || {};
    const f2lBreakdown = solve.f2lBreakdown || splits.f2lBreakdown || {};
    const movesStr = getSolveMoves(solve);
    const moveCount = getSolveMoveCount(solve);
    const tps = getSolveTps(solve);
    const pauses = getSolvePauses(solve);

    const row = [
      solve.id ?? '',
      dateIso,
      timeMs,
      penalty,
      effectiveMs,
      moveCount || '',
      tps || '',
      computeFluencyForCsv(solve, pauses),
      pauses?.count ?? '',
      pauses?.totalPauseMs ?? '',
      solve.regrips?.count ?? '',
      splits.cross?.durationMs ?? '',
      splits.cross ? getPhaseMoves(splits.cross) : '',
      splits.cross ? getPhaseTps(splits.cross) : '',
      splits.f2l?.durationMs ?? '',
      splits.f2l ? getPhaseMoves(splits.f2l) : '',
      splits.f2l ? getPhaseTps(splits.f2l) : '',
      f2lBreakdown.f1?.durationMs ?? '',
      f2lBreakdown.f2?.durationMs ?? '',
      f2lBreakdown.f3?.durationMs ?? '',
      f2lBreakdown.f4?.durationMs ?? '',
      splits.oll?.durationMs ?? '',
      splits.oll ? getPhaseMoves(splits.oll) : '',
      splits.oll ? getPhaseTps(splits.oll) : '',
      splits.oll?.recognitionMs ?? '',
      splits.pll?.durationMs ?? '',
      splits.pll ? getPhaseMoves(splits.pll) : '',
      splits.pll ? getPhaseTps(splits.pll) : '',
      splits.pll?.recognitionMs ?? '',
      solve.scramble ?? '',
      movesStr
    ];

    rows.push(row.map(escapeCsvCell).join(','));
  }

  return `\uFEFF${rows.join('\r\n')}`;
}

export function buildCsTimerExport(solves, sessionName = 'Smart Cube - 3x3x3') {
  const safeSolves = Array.isArray(solves) ? solves : [];
  const entries = safeSolves.map((solve) => {
    const rawTime = Math.round(getSolveElapsedMs(solve));
    const penaltyCode = isSolveDnf(solve) ? -1 : (getSolvePenalty(solve) === '+2' ? 2000 : 0);
    const tsSec = Math.floor((getSolveTimestamp(solve) || Date.now()) / 1000);
    return [[penaltyCode, rawTime], solve?.scramble || '', '', tsSec];
  });

  const nowSec = Math.floor(Date.now() / 1000);
  return {
    session1: entries,
    properties: {
      sessionData: JSON.stringify({
        1: {
          name: sessionName,
          opt: { scrType: '333' },
          rank: 1,
          date: [nowSec, nowSec]
        }
      }),
      session: 1,
      sessionN: 1
    }
  };
}

export function downloadBlobFile(content, filename, mimeType = 'text/plain;charset=utf-8') {
  if (typeof document === 'undefined' || typeof URL === 'undefined' || typeof Blob === 'undefined') {
    return false;
  }
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  try {
    link.click();
  } finally {
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }
  return true;
}

/**
 * Validates and normalizes solves imported from a JSON export (`{ version: 2|3, solves: [...] }` or `[...]`).
 * Always returns canonical v3 internal solve objects.
 * Throws an Error when the JSON is malformed, uses an unsupported future version, or contains no valid solves.
 */
export function parseImportedSolvesJson(rawInput) {
  let parsed = rawInput;
  if (typeof rawInput === 'string') {
    try {
      parsed = JSON.parse(rawInput);
    } catch {
      throw new Error('JSON invalide : impossible de lire le fichier.');
    }
  }

  if (
    parsed &&
    typeof parsed === 'object' &&
    !Array.isArray(parsed) &&
    typeof parsed.version === 'number' &&
    parsed.version > EXPORT_VERSION
  ) {
    throw new Error(`Format JSON v${parsed.version} non pris en charge.`);
  }

  const candidateList = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray(parsed.solves)
    ? parsed.solves
    : null;

  if (!candidateList) {
    throw new Error('Format JSON non reconnu : tableau "solves" attendu.');
  }

  const normalized = [];
  for (const item of candidateList) {
    if (!item || typeof item !== 'object') continue;

    const rawTime = Number(item.elapsedMs ?? item.timeMs);
    if (!Number.isFinite(rawTime) || rawTime <= 0) continue;

    const hasTimings = Array.isArray(item.moveTimings) && item.moveTimings.length > 0;
    const movesStr = getSolveMoves(item);
    const scrambleStr = typeof item.scramble === 'string' ? item.scramble.trim() : '';
    if (!hasTimings && !movesStr && !scrambleStr) continue;

    normalized.push(normalizeSolveToV3(item));
  }

  if (normalized.length === 0) {
    throw new Error('Aucune résolution valide trouvée dans le fichier JSON.');
  }

  return normalized;
}

/**
 * Parses imported solves from a JSON string, JS object, File/Blob, ArrayBuffer, or Uint8Array
 * (auto-detecting Gzip via magic bytes `0x1f 0x8b`).
 */
export async function parseImportedSolvesInput(input) {
  if (
    input &&
    typeof input === 'object' &&
    !(input instanceof Uint8Array) &&
    !(input instanceof ArrayBuffer) &&
    typeof input.arrayBuffer !== 'function'
  ) {
    return parseImportedSolvesJson(input);
  }
  const text = await readImportedSolvesFile(input);
  return parseImportedSolvesJson(text);
}
