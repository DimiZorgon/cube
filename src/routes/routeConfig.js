// src/routes/routeConfig.js
// Source unique de vérité pour les URLs du site.
// ⚠️ Module "pur" (aucun import React / data / three) : il est aussi importé
// par scripts/prerender-meta.mjs côté Node pour générer les pages HTML et le sitemap.

export const SITE_URL = 'https://cube.noullez.com';
export const LANGS = ['fr', 'en'];
export const DEFAULT_LANG = 'fr';

/** Langue déduite de l'URL : FR à la racine, EN sous /en/. */
export function detectLang(pathname) {
  return pathname === '/en' || pathname.startsWith('/en/') ? 'en' : 'fr';
}

/** basename du routeur pour une langue. */
export function basenameFor(lang) {
  return lang === 'en' ? '/en' : '';
}

/** Normalise un chemin interne avec un slash initial et un slash final (ex. '/play/2x2/'). */
export function ensureTrailingSlash(path) {
  if (!path || path === '/') return '/';
  const trimmed = String(path).replace(/^\/+|\/+$/g, '');
  return trimmed ? `/${trimmed}/` : '/';
}

/** Chemin public (avec préfixe de langue et slash final canonique) d'une route interne. */
export function localizedPath(path, lang) {
  const normalized = ensureTrailingSlash(path);
  if (lang !== 'en') return normalized;
  return normalized === '/' ? '/en/' : `/en${normalized}`;
}

/** URL absolue canonique (avec slash final) d'une route interne pour une langue. */
export function absoluteUrl(path, lang) {
  return `${SITE_URL}${localizedPath(path, lang)}`;
}

export const PUZZLES = ['2x2', '3x3', '4x4', '5x5'];
export const DAILY_MODES = ['scramble', 'cross', 'fewest'];

/**
 * Méthodes d'apprentissage.
 * - sections : onglets exposés en sous-route (slug d'URL ↔ id utilisé dans les data).
 * - defaultSection : slug vers lequel on redirige quand l'URL n'a pas de section.
 * - allSectionId : id du filtre « Tout » affiché quand l'URL n'a pas de section.
 */
export const METHODS = [
  { key: 'simple2x2', size: '2x2', slug: 'simple', sections: [] },
  {
    key: 'ortega2x2',
    size: '2x2',
    slug: 'ortega',
    allSectionId: 'ALL',
    sections: [
      { slug: 'face1', id: 'FACE1' },
      { slug: 'oll', id: 'OLL' },
      { slug: 'pbl', id: 'PBL' }
    ]
  },
  { key: 'simple3x3', size: '3x3', slug: 'simple', sections: [] },
  {
    key: 'cfop3x3',
    size: '3x3',
    slug: 'cfop',
    defaultSection: 'f2l',
    sections: [
      { slug: 'f2l', id: 'F2L' },
      { slug: '2look-oll', id: '2-LOOK OLL' },
      { slug: 'oll', id: 'OLL' },
      { slug: '2look-pll', id: '2-LOOK PLL' },
      { slug: 'pll', id: 'PLL' }
    ]
  },
  {
    key: 'blind3x3',
    size: '3x3',
    slug: 'blind',
    defaultSection: 'guide',
    sections: [
      { slug: 'guide', id: 'GUIDE' },
      { slug: 'algorithms', id: 'CORE_ALGOS' },
      { slug: 'edges-setup', id: 'EDGES_SETUP' },
      { slug: 'corners-setup', id: 'CORNERS_SETUP' },
      { slug: 'quiz-speffz', id: 'QUIZ_SPEFFZ' },
      { slug: 'memo', id: 'MEMO' }
    ]
  },
  { key: 'simple4x4', size: '4x4', slug: 'simple', sections: [] },
  {
    key: 'yau4x4',
    size: '4x4',
    slug: 'yau',
    allSectionId: 'ALL',
    sections: [
      { slug: 'centers-cross', id: 'CENTERS_CROSS' },
      { slug: 'last-centers', id: 'LAST_CENTERS' },
      { slug: 'pairing-323', id: 'PAIRING_323' },
      { slug: 'oll-parity', id: 'OLL_PARITY' },
      { slug: 'pll-parity', id: 'PLL_PARITY' }
    ]
  },
  {
    key: 'professor5x5',
    size: '5x5',
    slug: 'professor',
    allSectionId: 'ALL',
    sections: [
      { slug: 'centers', id: 'CENTERS' },
      { slug: 'edges', id: 'EDGES' },
      { slug: 'last-edges', id: 'LAST_EDGES' },
      { slug: 'parity', id: 'PARITY' },
      { slug: 'reduction-3x3', id: 'REDUCTION_3X3' }
    ]
  }
];

export function findMethod(size, slug) {
  return METHODS.find(m => m.size === size && m.slug === slug) || null;
}

export function findMethodByKey(key) {
  return METHODS.find(m => m.key === key) || null;
}

export function methodsForSize(size) {
  return METHODS.filter(m => m.size === size);
}

export function sectionBySlug(method, slug) {
  return method?.sections.find(s => s.slug === slug) || null;
}

export function sectionById(method, id) {
  return method?.sections.find(s => s.id === id) || null;
}

/** Constructeurs de chemins internes (sans préfixe de langue : géré par le basename, avec slash final canonique). */
export const paths = {
  home: () => '/',
  play: () => '/play/',
  timer: () => '/play/timer/',
  smartCube: () => '/play/smart-cube/',
  smartCubeTraining: () => '/play/smart-cube/training/',
  smartCubeQuiz: () => '/play/smart-cube/quiz/',
  smartCubeAnalytics: () => '/play/smart-cube/analytics/',
  twoSidedPllQuiz: () => '/algos/3x3/cfop/2-sided-pll/',
  virtual: () => '/play/virtual/',
  game: size => `/play/virtual/${size}/`,
  daily: () => '/play/daily/',
  dailyMode: mode => `/play/daily/${mode}/`,
  dailyScramble: () => '/play/daily/scramble/',
  dailyCross: () => '/play/daily/cross/',
  dailyFewest: () => '/play/daily/fewest/',
  smartCubeReplay: (solveNum = null) =>
    solveNum !== null && solveNum !== undefined && !String(solveNum).startsWith(':')
      ? `/smart-cube/replay/${encodeURIComponent(String(solveNum))}/`
      : solveNum && String(solveNum).startsWith(':')
      ? `/smart-cube/replay/${solveNum}`
      : '/smart-cube/replay/',
  smartCubeAlgo: caseId =>
    caseId && !caseId.startsWith(':')
      ? `/smart-cube/algo/${encodeURIComponent(caseId)}/`
      : `/smart-cube/algo/${caseId || ''}`,
  settings: () => '/settings/',
  solver: () => '/solver/',
  algos: () => '/algos/',
  algosSize: size => `/algos/${size}/`,
  method: (method, sectionSlug = null) =>
    `/algos/${method.size}/${method.slug}${sectionSlug ? `/${sectionSlug}` : ''}/`,
  training: (method, caseId) =>
    `/algos/${method.size}/${method.slug}/test/${encodeURIComponent(caseId)}/`
};

/**
 * Routes indexables fixes (prérendu des métadonnées + sitemap).
 * Les routes utilitaires (/settings/, /smart-cube/replay/), d'entraînement (/test/:caseId/)
 * et de redirection (/algos/3x3/cfop/ → /f2l/) sont exclues du sitemap pour concentrer le crawl budget.
 */
export function listIndexableRoutes() {
  const routes = [
    { path: paths.home(), seoKey: 'home' },
    { path: paths.play(), seoKey: 'play' },
    { path: paths.timer(), seoKey: 'timer' },
    { path: paths.smartCube(), seoKey: 'smartCube' },
    { path: paths.smartCubeTraining(), seoKey: 'smartCubeTraining' },
    { path: paths.smartCubeQuiz(), seoKey: 'smartCubeQuiz' },
    { path: paths.smartCubeAnalytics(), seoKey: 'smartCubeAnalytics' },
    { path: paths.twoSidedPllQuiz(), seoKey: 'twoSidedPllQuiz' },
    { path: paths.virtual(), seoKey: 'virtual' },
    ...PUZZLES.map(size => ({ path: paths.game(size), seoKey: `game.${size}` })),
    { path: paths.daily(), seoKey: 'daily' },
    ...DAILY_MODES.map(mode => ({ path: paths.dailyMode(mode), seoKey: `daily.${mode}` })),
    { path: paths.algos(), seoKey: 'algos' },
    ...PUZZLES.map(size => ({ path: paths.algosSize(size), seoKey: `algos.${size}` })),
    { path: paths.solver(), seoKey: 'solver' }
  ];

  for (const method of METHODS) {
    if (!method.defaultSection) {
      routes.push({ path: paths.method(method), seoKey: `method.${method.key}` });
    }
    for (const section of method.sections) {
      routes.push({
        path: paths.method(method, section.slug),
        seoKey: `method.${method.key}.${section.slug}`
      });
    }
  }

  return routes;
}

