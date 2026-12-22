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
    expect(absoluteUrl('/play/timer', 'fr')).toBe('https://cube.noullez.com/play/timer/');
    expect(absoluteUrl('/play/timer/', 'en')).toBe('https://cube.noullez.com/en/play/timer/');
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

    const blind = findMethod('3x3', 'blind');
    expect(blind).not.toBeNull();
    expect(blind.key).toBe('blind3x3');
    expect(sectionBySlug(blind, 'quiz-speffz')?.id).toBe('QUIZ_SPEFFZ');
    expect(sectionById(blind, 'QUIZ_SPEFFZ')?.slug).toBe('quiz-speffz');
    expect(sectionBySlug(blind, 'memo')?.id).toBe('MEMO');
    expect(sectionById(blind, 'MEMO')?.slug).toBe('memo');
  });

  it('génère des chemins canoniques avec slash final et liste uniquement les routes piliers indexables', () => {
    const cfop = findMethodByKey('cfop3x3');
    const blind = findMethodByKey('blind3x3');
    expect(paths.home()).toBe('/');
    expect(paths.timer()).toBe('/play/timer/');
    expect(paths.smartCube()).toBe('/play/smart-cube/');
    expect(paths.smartCubeTraining()).toBe('/play/smart-cube/training/');
    expect(paths.smartCubeQuiz()).toBe('/play/smart-cube/quiz/');
    expect(paths.smartCubeAnalytics()).toBe('/play/smart-cube/analytics/');
    expect(paths.twoSidedPllQuiz()).toBe('/algos/3x3/cfop/2-sided-pll/');
    expect(paths.virtual()).toBe('/play/virtual/');
    expect(paths.game('4x4')).toBe('/play/virtual/4x4/');
    expect(paths.daily()).toBe('/play/daily/');
    expect(paths.dailyScramble()).toBe('/play/daily/scramble/');
    expect(paths.dailyCross()).toBe('/play/daily/cross/');
    expect(paths.dailyFewest()).toBe('/play/daily/fewest/');
    expect(paths.algosSize('3x3')).toBe('/algos/3x3/');
    expect(paths.solver()).toBe('/solver/');
    expect(paths.smartCubeReplay(42)).toBe('/smart-cube/replay/42/');
    expect(paths.smartCubeReplay(':solveNum')).toBe('/smart-cube/replay/:solveNum');
    expect(paths.smartCubeReplay()).toBe('/smart-cube/replay/');
    expect(paths.method(cfop, 'pll')).toBe('/algos/3x3/cfop/pll/');
    expect(paths.method(blind, 'quiz-speffz')).toBe('/algos/3x3/blind/quiz-speffz/');
    expect(paths.method(blind, 'memo')).toBe('/algos/3x3/blind/memo/');
    expect(localizedPath(paths.method(blind, 'quiz-speffz'), 'en')).toBe('/en/algos/3x3/blind/quiz-speffz/');
    expect(localizedPath(paths.method(blind, 'memo'), 'en')).toBe('/en/algos/3x3/blind/memo/');
    expect(paths.training(cfop, 'pll t')).toBe('/algos/3x3/cfop/test/pll%20t/');

    const routes = listIndexableRoutes();
    expect(routes.length).toBeGreaterThan(METHODS.length);
    const uniquePaths = new Set(routes.map((r) => r.path));
    expect(uniquePaths.size).toBe(routes.length);
    expect(routes.every((r) => r.path.endsWith('/'))).toBe(true);
    expect(routes.some((r) => r.path === '/settings/')).toBe(false);
    expect(routes.some((r) => r.path === '/algos/3x3/cfop/')).toBe(false);
    expect(routes.some((r) => r.path === '/algos/3x3/cfop/pll/')).toBe(true);
    expect(routes.some((r) => r.path === '/algos/3x3/blind/quiz-speffz/' && r.seoKey === 'method.blind3x3.quiz-speffz')).toBe(true);
    expect(routes.some((r) => r.path === '/algos/3x3/blind/memo/' && r.seoKey === 'method.blind3x3.memo')).toBe(true);
    expect(routes.some((r) => r.path === '/play/virtual/4x4/')).toBe(true);
    expect(routes.some((r) => r.path === '/play/smart-cube/analytics/')).toBe(true);
    expect(routes.some((r) => r.path === '/play/daily/cross/')).toBe(true);
    expect(routes.some((r) => r.path === '/algos/3x3/')).toBe(true);
    expect(routes.some((r) => r.path === '/solver/')).toBe(true);
  });
});
