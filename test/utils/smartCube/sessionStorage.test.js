import { describe, it, expect, beforeEach } from 'vitest';
import {
  SESSIONS_STORAGE_KEY,
  IDB_DB_NAME,
  IDB_STORE_NAME,
  IDB_SOLVES_KEY,
  IDB_COUNTER_KEY,
  IDB_MIGRATED_KEY,
  sanitizeSolveEntry,
  assignMissingSolveNumbers,
  mergeImportedSolves,
  loadSmartCubeSolves,
  saveSmartCubeSolves,
  loadSmartCubeSolvesAsync,
  saveSmartCubeSolvesAsync,
  getSmartCubeSolveByNumberAsync,
} from '../../../src/utils/smartCube/sessionStorage.js';
