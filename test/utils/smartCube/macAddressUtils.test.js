import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  STORAGE_KEY_MAC,
  isValidMacAddress,
  formatMacAddress,
  parseMacAddress,
  loadCachedMac,
  saveCachedMac,
  clearCachedMac,
} from '../../../src/utils/smartCube/macAddressUtils.js';

describe('macAddressUtils', () => {
  beforeEach(() => {
    const store = {};
    vi.stubGlobal('localStorage', {
      getItem: vi.fn((k) => store[k] ?? null),
      setItem: vi.fn((k, v) => { store[k] = String(v); }),
      removeItem: vi.fn((k) => { delete store[k]; }),
    });
  });

  it('valide, formate et parse les adresses MAC', () => {
    expect(isValidMacAddress('dc:be:4a:16:14:01')).toBe(true);
    expect(isValidMacAddress('dc-be-4a-16-14-01')).toBe(true);
    expect(isValidMacAddress('dcbe4a161401')).toBe(true);
    expect(isValidMacAddress('invalid')).toBe(false);
    expect(isValidMacAddress(null)).toBe(false);

    expect(formatMacAddress('dc-be-4a-16-14-01')).toBe('DC:BE:4A:16:14:01');
    expect(() => formatMacAddress('bad')).toThrow();
    expect(parseMacAddress('dcbe4a161401')).toEqual([0xdc, 0xbe, 0x4a, 0x16, 0x14, 0x01]);
  });

  it('sauvegarde, charge et supprime la MAC en localStorage', () => {
    expect(loadCachedMac()).toBeNull();

    const saved = saveCachedMac('dc-be-4a-16-14-01');
    expect(saved).toBe('DC:BE:4A:16:14:01');
    expect(localStorage.setItem).toHaveBeenCalledWith(STORAGE_KEY_MAC, 'DC:BE:4A:16:14:01');
    expect(loadCachedMac()).toBe('DC:BE:4A:16:14:01');

    clearCachedMac();
    expect(localStorage.removeItem).toHaveBeenCalledWith(STORAGE_KEY_MAC);
    expect(loadCachedMac()).toBeNull();
  });
});
