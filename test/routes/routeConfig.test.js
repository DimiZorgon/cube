import { describe, it, expect } from 'vitest';
import {
  SITE_URL,
  LANGS,
  DEFAULT_LANG,
  detectLang,
  basenameFor,
  ensureTrailingSlash,
  localizedPath,
  absoluteUrl,
  PUZZLES,
  METHODS,
  findMethod,
  findMethodByKey,
  sectionBySlug,
  sectionById,
  paths,
  listIndexableRoutes,
} from '../../src/routes/routeConfig.js';

describe('routeConfig', () => {
  it('expose les constantes de langue et de puzzles attendues', () => {
    expect(SITE_URL).toBe('https://cube.noullez.com');
    expect(LANGS).toEqual(['fr', 'en']);
    expect(DEFAULT_LANG).toBe('fr');
    expect(PUZZLES).toEqual(['2x2', '3x3', '4x4', '5x5']);
  });

  it('détecte la langue et construit les chemins localisés et URLs absolues avec slash final', () => {
    expect(detectLang('/')).toBe('fr');
    expect(detectLang('/algos/3x3/cfop/')).toBe('fr');
    expect(detectLang('/en')).toBe('en');
    expect(detectLang('/en/play/')).toBe('en');

    expect(basenameFor('fr')).toBe('');
    expect(basenameFor('en')).toBe('/en');

    expect(ensureTrailingSlash('/')).toBe('/');
    expect(ensureTrailingSlash('/play')).toBe('/play/');
    expect(ensureTrailingSlash('/play///')).toBe('/play/');

    expect(localizedPath('/', 'fr')).toBe('/');
    expect(localizedPath('/', 'en')).toBe('/en/');
    expect(localizedPath('/play', 'fr')).toBe('/play/');
    expect(localizedPath('/play', 'en')).toBe('/en/play/');
    expect(absoluteUrl('/timer', 'fr')).toBe('https://cube.noullez.com/timer/');
    expect(absoluteUrl('/timer/', 'en')).toBe('https://cube.noullez.com/en/timer/');
  });

  it('retrouve les méthodes et sections par taille, slug, clé ou id', () => {
    const cfop = findMethod('3x3', 'cfop');
    expect(cfop).not.toBeNull();
    expect(cfop.key).toBe('cfop3x3');
    expect(findMethodByKey('cfop3x3')).toBe(cfop);
    expect(findMethod('3x3', 'inconnue')).toBeNull();
    expect(findMethodByKey('inconnue')).toBeNull();

    expect(sectionBySlug(cfop, '2look-oll')?.id).toBe('2-LOOK OLL');
    expect(sectionById(cfop, 'PLL')?.slug).toBe('pll');
    expect(sectionBySlug(cfop, 'none')).toBeNull();
  });

  it('génère des chemins canoniques avec slash final et liste uniquement les routes piliers indexables', () => {
    const cfop = findMethodByKey('cfop3x3');
    expect(paths.home()).toBe('/');
    expect(paths.game('4x4')).toBe('/play/4x4/');
    expect(paths.smartCubeReplay(42)).toBe('/smart-cube/replay/42/');
    expect(paths.smartCubeReplay(':solveNum')).toBe('/smart-cube/replay/:solveNum');
    expect(paths.smartCubeReplay()).toBe('/smart-cube/replay/');
    expect(paths.method(cfop, 'pll')).toBe('/algos/3x3/cfop/pll/');
    expect(paths.training(cfop, 'pll t')).toBe('/algos/3x3/cfop/test/pll%20t/');

    const routes = listIndexableRoutes();
    expect(routes.length).toBeGreaterThan(METHODS.length);
    const uniquePaths = new Set(routes.map((r) => r.path));
    expect(uniquePaths.size).toBe(routes.length);
    expect(routes.every((r) => r.path.endsWith('/'))).toBe(true);
    expect(routes.some((r) => r.path === '/settings/')).toBe(false);
    expect(routes.some((r) => r.path === '/algos/3x3/cfop/')).toBe(false);
    expect(routes.some((r) => r.path === '/algos/3x3/cfop/pll/')).toBe(true);
  });
});
