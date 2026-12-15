import { describe, it, expect } from 'vitest';

import { findCase, listCases, seoCaseName } from '../../src/routes/caseLookup.js';


describe('findCase', () => {
  it('retrouve un cas CFOP existant avec sa section', () => {
    const result = findCase('cfop3x3', 'pll_t');

    // vérifier le résultat
    expect(result).not.toBeNull();
    expect(result.sectionId).toBe('PLL');
    expect(result.item.id).toBe('pll_t');
  });
});

describe('listCases', () => {
  it('retrouve un cas CFOP existant avec sa section', () => {
    const result = listCases('cfop3x3');
    const notmethodCases = listCases('asimplecase');

    // vérifier le résultat
    expect(result).not.toBeNull();
    expect(notmethodCases.length).toBe(0);
  });
});


describe('seoCaseName', () => {
  it('retrouve un nom de cas CFOP existant avec sa section', () => {
    const result = seoCaseName('cfop3x3', { id: 'pll_t', name: 'T Perm' }, 'PLL');
    const result2 = seoCaseName('cfop3x3', { id: 'pll_h', name: 'H Perm' }, 'PLL');

    // vérifier le résultat
    expect(result).toBe('T Perm (PLL)');
    expect(result2).toBe('H Perm (PLL)');
  });
});
    
