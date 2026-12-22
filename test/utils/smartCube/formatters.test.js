import { describe, it, expect } from 'vitest';
import { getCfopCaseDisplayName } from '../../../src/utils/smartCube/formatters.js';

describe('getCfopCaseDisplayName', () => {
  it('résout les noms lisibles des OLL et PLL à partir des identifiants', () => {
    expect(getCfopCaseDisplayName('foll_27')).toBe('Sune');
    expect(getCfopCaseDisplayName('oll_26')).toBe('Antisune');
    expect(getCfopCaseDisplayName('foll_36')).toBe('Wario');
    expect(getCfopCaseDisplayName('pll_t')).toBe('T');
    expect(getCfopCaseDisplayName('pll_ua')).toBe('Ua');
  });

  it('utilise la traduction i18n si fournie et retombe proprement sur un fallback', () => {
    const fakeT = (key) => (key === 'data.case.foll_27.name' ? 'Sune (FR)' : key);
    expect(getCfopCaseDisplayName('foll_27', fakeT)).toBe('Sune (FR)');
    expect(getCfopCaseDisplayName('foll_999')).toBe('#999');
    expect(getCfopCaseDisplayName('')).toBe('');
  });
});
