import { describe, it, expect } from 'vitest';
import {
  BRAND,
  SEO_DATA,
  hasSeoEntry,
  methodName,
  buildHead,
} from '../../src/routes/seo.js';

describe('seo', () => {
  it('vérifie la présence des entrées SEO en fr et en', () => {
    expect(BRAND).toBe('Cube Studio');
    expect(SEO_DATA.fr).toBeDefined();
    expect(SEO_DATA.en).toBeDefined();
    expect(hasSeoEntry('home', 'fr')).toBe(true);
    expect(hasSeoEntry('home', 'en')).toBe(true);
    expect(hasSeoEntry('cle_inexistante', 'fr')).toBe(false);
  });

  it('retourne le nom localisé d une méthode ou la clé en fallback', () => {
    expect(methodName('cfop3x3', 'fr')).toContain('CFOP');
    expect(methodName('cfop3x3', 'en')).toContain('CFOP');
    expect(methodName('methode_inconnue', 'fr')).toBe('methode_inconnue');
  });

  it('construit les métadonnées head avec interpolation et noindex', () => {
    const head = buildHead({
      key: 'training',
      lang: 'fr',
      path: '/algos/3x3/cfop/test/pll_t',
      vars: { caseName: 'PLL T', methodName: 'CFOP' },
    });

    expect(head.lang).toBe('fr');
    expect(head.title).toContain('PLL T');
    expect(head.title).toContain('CFOP');
    expect(head.title).toContain(BRAND);
    expect(head.description).toContain('PLL T');
    expect(head.robots).toBe('noindex, follow');

    const homeHead = buildHead({ key: 'home', lang: 'en', path: '/' });
    expect(homeHead.robots).toBe('index, follow');

    const fallbackHead = buildHead({ key: 'unknown_key', lang: 'fr', path: '/404' });
    expect(fallbackHead.title).toContain(SEO_DATA.fr.notFound.title);
  });
});
