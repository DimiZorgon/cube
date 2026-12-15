// src/routes/seo.js
// Métadonnées SEO par route (titre, description, robots) + construction du <head>.
// ⚠️ Module "pur" : partagé entre le navigateur (useSeo) et scripts/prerender-meta.mjs.

import { absoluteUrl } from './routeConfig.js';

export const BRAND = 'Cube Studio';

const OG_LOCALES = { fr: 'fr_FR', en: 'en_US' };

const TEXTS = {
  fr: {
    home: {
      title: "Cube Studio | Simulateurs et méthodes du Rubik's Cube",
      description:
        "Utilisez des simulateurs de Rubik’s Cube de 2×2 à 5×5, consultez des méthodes de résolution et entraînez-vous avec des algorithmes interactifs en 3D.",
      rawTitle: true
    },
    play: {
      title: 'Simulateurs de Rubik’s Cube en 3D',
      description: 'Choisissez un simulateur de 2×2 à 5×5 ou utilisez le chronomètre de speedcubing avec scrambles random-state.'
    },
    'game.2x2': {
      title: 'Simulateur de Rubik’s Cube 2×2 en ligne',
      description: 'Résolvez un cube 2×2 dans votre navigateur avec un mélange, un chronomètre et le suivi de votre record personnel.'
    },
    'game.3x3': {
      title: 'Simulateur de Rubik’s Cube 3×3 en ligne',
      description: 'Résolvez un cube 3×3 en 3D avec des commandes tactiles ou au clavier, un mélange et un chronomètre.'
    },
    'game.4x4': {
      title: 'Simulateur de Rubik’s Cube 4×4 en ligne',
      description: 'Résolvez un cube 4×4 en 3D avec les mouvements de tranches, un mélange et un chronomètre.'
    },
    'game.5x5': {
      title: 'Simulateur de Rubik’s Cube 5×5 en ligne',
      description: 'Résolvez un cube 5×5 en 3D avec les mouvements de tranches, un scramble random-state et un chronomètre.'
    },
    smartCube: {
      title: 'Smart Cube GAN – Suivi 3D et chronométrage',
      description: 'Connectez un Smart Cube GAN par Bluetooth pour suivre les mouvements en 3D et consulter les temps et statistiques de résolution.'
    },
    smartCubeReplay: {
      title: 'Relecture 3D Smart Cube',
      description: 'Consultez une résolution Smart Cube en 3D, avec ses étapes CFOP, ses temps F2L et sa séquence de mouvements.'
    },
    timer: {
      title: 'Chronomètre de speedcubing avec scrambles random-state',
      description: 'Chronomètre avec scrambles random-state, inspection de 15 secondes, moyennes ao5 et ao12 et export csTimer pour 2×2 à 5×5.'
    },
    settings: {
      title: 'Paramètres du cube',
      description: 'Personnalisez les couleurs, l’affichage, la taille et la vitesse de rotation du simulateur de Rubik’s Cube.'
    },
    algos: {
      title: 'Guides et méthodes de résolution du Rubik’s Cube',
      description: 'Consultez des guides interactifs pour les cubes 2×2 à 5×5 et les méthodes Ortega, CFOP, résolution à l’aveugle et Yau.'
    },
    'method.simple2x2': {
      name: 'Méthode débutant 2×2',
      title: 'Méthode débutant 2×2 – Résoudre le cube',
      description: 'Apprenez à résoudre un cube 2×2 en trois étapes, avec des démonstrations 3D et des algorithmes interactifs.'
    },
    'method.ortega2x2': {
      name: 'Méthode Ortega 2×2',
      title: 'Méthode Ortega 2×2 – Première face, OLL et PBL',
      description: 'Consultez les étapes de la méthode Ortega pour 2×2 : première face, sept cas OLL et cas PBL, avec démonstrations 3D.'
    },
    'method.ortega2x2.face1': {
      title: 'Ortega 2×2 – Première face',
      description: 'Construisez la première face avec la méthode Ortega, à l’aide de cas expliqués et de démonstrations 3D.'
    },
    'method.ortega2x2.oll': {
      title: 'Ortega 2×2 – Les sept cas OLL',
      description: 'Consultez les sept algorithmes OLL de la méthode Ortega (Sune, Anti-Sune, H, Pi, T, U et L) avec démonstrations 3D.'
    },
    'method.ortega2x2.pbl': {
      title: 'Ortega 2×2 – Cas PBL',
      description: 'Consultez les cas de permutation des deux couches (PBL) de la méthode Ortega avec des démonstrations 3D.'
    },
    'method.simple3x3': {
      name: 'Méthode débutant 3×3',
      title: 'Méthode débutant 3×3 – Résolution couche par couche',
      description: 'Suivez les étapes de résolution d’un cube 3×3 : croix, coins, deuxième couronne et dernière couche, avec des démonstrations 3D.'
    },
    'method.cfop3x3': {
      name: 'Méthode CFOP 3×3',
      title: 'Méthode CFOP pour Rubik’s Cube 3×3',
      description: 'Consultez les algorithmes F2L, OLL, PLL et leurs variantes en deux étapes avec des démonstrations 3D.'
    },
    'method.cfop3x3.f2l': {
      title: 'CFOP – Les 41 algorithmes F2L',
      description: 'Les 41 cas F2L (First Two Layers) de la méthode CFOP avec diagrammes, démonstrations 3D et suivi d’apprentissage.'
    },
    'method.cfop3x3.2look-oll': {
      title: 'CFOP – OLL en 2 étapes (2-look OLL)',
      description: 'Orientez la dernière couche en deux étapes : algorithmes 2-look OLL pour débuter le CFOP, avec démonstrations 3D.'
    },
    'method.cfop3x3.oll': {
      title: 'CFOP – Les 57 algorithmes OLL',
      description: 'Les 57 cas OLL (Orientation of the Last Layer) de la méthode CFOP avec diagrammes et démonstrations 3D.'
    },
    'method.cfop3x3.2look-pll': {
      title: 'CFOP – PLL en 2 étapes (2-look PLL)',
      description: 'Permutez la dernière couche en deux étapes avec 6 algorithmes PLL essentiels, démontrés en 3D.'
    },
    'method.cfop3x3.pll': {
      title: 'CFOP – Les 21 algorithmes PLL',
      description: 'Les 21 cas PLL (Permutation of the Last Layer) de la méthode CFOP avec flèches, diagrammes et démonstrations 3D.'
    },
    'method.blind3x3': {
      name: 'Méthode à l’aveugle 3×3',
      title: 'Résoudre un Rubik’s Cube à l’aveugle',
      description: 'Découvrez la résolution à l’aveugle sur 3×3 : Old Pochmann, notation Speffz, buffers et mouvements de mise en place.'
    },
    'method.blind3x3.guide': {
      title: 'Blindfolded 3x3 – Cours et patron Speffz',
      description: 'Apprenez à résoudre le Rubik’s Cube à l’aveugle : mémorisation Speffz, buffers, parité et patron interactif.'
    },
    'method.blind3x3.algorithms': {
      title: 'Blindfolded 3x3 – Les 3 algorithmes essentiels',
      description: 'T-Perm, Y-Perm modifiée et Ra-Perm : les trois algorithmes nécessaires pour résoudre le 3x3 à l’aveugle.'
    },
    'method.blind3x3.edges-setup': {
      title: 'Blindfolded 3x3 – Setups des arêtes',
      description: 'Tous les setup moves des arêtes vers la cible D pour la méthode à l’aveugle, lettre par lettre (Speffz).'
    },
    'method.blind3x3.corners-setup': {
      title: 'Blindfolded 3x3 – Setups des coins',
      description: 'Tous les setup moves des coins vers la cible P pour la méthode à l’aveugle, lettre par lettre (Speffz).'
    },
    'method.simple4x4': {
      name: 'Méthode débutant 4×4',
      title: 'Méthode débutant 4×4 – Résolution par réduction',
      description: 'Résolvez le 4x4 par réduction : centres, appariement des arêtes, résolution 3x3 et parités OLL/PLL.'
    },
    'method.yau4x4': {
      name: 'Méthode Yau 4×4',
      title: 'Méthode Yau pour Rubik’s Cube 4×4',
      description: 'La méthode Yau pour 4x4 : centres opposés, croix, derniers centres, arêtes 3-2-3 et parités.'
    },
    'method.yau4x4.centers-cross': {
      title: 'Yau 4x4 – Centres opposés et 3 arêtes de croix',
      description: 'Première étape de la méthode Yau : centres opposés et trois arêtes de croix, avec démonstrations 3D.'
    },
    'method.yau4x4.last-centers': {
      title: 'Yau 4x4 – Les 4 derniers centres',
      description: 'Terminez les centres du 4x4 avec la méthode Yau : techniques et algorithmes en 3D.'
    },
    'method.yau4x4.pairing-323': {
      title: 'Yau 4x4 – Appariement des arêtes 3-2-3',
      description: 'Appariez les arêtes du 4x4 avec la technique 3-2-3 de la méthode Yau, démonstrations 3D incluses.'
    },
    'method.yau4x4.oll-parity': {
      title: 'Yau 4x4 – Parité OLL',
      description: 'Algorithmes de parité OLL du 4x4 (Lucas et pure) avec démonstrations 3D.'
    },
    'method.yau4x4.pll-parity': {
      title: 'Yau 4x4 – Parité PLL',
      description: 'Algorithmes de parité PLL du 4x4 (arêtes opposées, adjacentes, coins diagonaux) avec démonstrations 3D.'
    },
    'method.professor5x5': {
      name: 'Méthode Professor 5×5',
      title: 'Méthode Professor 5×5 – Résolution par réduction',
      description: 'Apprenez à résoudre le Rubik’s Cube 5x5 par réduction : centres en barres 1x3, arêtes 3 par 3, parité d’arête et finalisation 3x3.'
    },
    'method.professor5x5.centers': {
      title: 'Professor 5×5 – Construire les six centres',
      description: 'Construisez les 6 centres du 5x5 avec les barres 1x3 et commutateurs (méthode Francocube Cyril).'
    },
    'method.professor5x5.edges': {
      title: 'Professor 5×5 – Appariement des arêtes',
      description: 'Regroupez les 12 arêtes du 5x5 (arête centrale et 2 ailes) avec la technique Slice-Flip-Slice.'
    },
    'method.professor5x5.last-edges': {
      title: 'Professor 5×5 – Les deux dernières arêtes',
      description: 'Résolvez les deux dernières arêtes du 5x5 sans détruire les centres déjà constitués.'
    },
    'method.professor5x5.parity': {
      title: 'Professor 5×5 – Parité de l’arête centrale',
      description: 'Algorithme officiel Francocube Cyril pour retourner l’arête centrale inversée sur le 5x5.'
    },
    'method.professor5x5.reduction-3x3': {
      title: 'Professor 5×5 – Résolution finale en 3×3',
      description: 'Résolvez le 5x5 réduit comme un 3x3 standard avec les méthodes CFOP ou débutant.'
    },
    training: {
      title: 'Entraînement : {{caseName}} – {{methodName}}',
      description: 'Entraînez-vous sur le cas {{caseName}} de la méthode {{methodName}} dans le simulateur 3D.'
    },
    trainingIndexable: {
      title: 'Entraînement : {{caseName}} – {{methodName}}',
      description: 'Entraînez-vous sur le cas {{caseName}} ({{methodName}}) directement sur le Rubik’s Cube 3D.'
    },
    notFound: {
      title: 'Page introuvable',
      description: 'Cette page n’existe pas ou a été déplacée.'
    }
  },
  en: {
    home: {
      title: "Cube Studio | Rubik's Cube simulators and solving methods",
      description:
        "Use 2x2 to 5x5 Rubik’s Cube simulators, explore solving methods, and practise algorithms interactively in 3D.",
      rawTitle: true
    },
    play: {
      title: "3D Rubik's Cube simulators",
      description: "Choose a 2x2 to 5x5 simulator or use the speedcubing timer with random-state scrambles."
    },
    'game.2x2': {
      title: "Online 2x2 Rubik's Cube Simulator",
      description: 'Solve a 2x2 cube in your browser with a scramble, timer, and personal-best tracking.'
    },
    'game.3x3': {
      title: "Online 3x3 Rubik's Cube Simulator",
      description: "Solve a 3x3 cube in 3D with keyboard or touch controls, scrambles, and a timer."
    },
    'game.4x4': {
      title: "Online 4x4 Rubik's Cube simulator",
      description: "Solve a 4x4 cube in 3D with wide moves, scrambles, and a timer."
    },
    'game.5x5': {
      title: "Online 5x5 Rubik's Cube simulator",
      description: "Solve a 5x5 cube in 3D with wide moves, random-state scrambles, and a timer."
    },
    smartCube: {
      title: 'GAN Smart Cube – 3D tracking and timer',
      description: 'Connect a GAN Smart Cube over Bluetooth to track moves in 3D and review solve times and statistics.'
    },
    smartCubeReplay: {
      title: 'Smart Cube 3D replay',
      description: 'Review a Smart Cube solve in 3D, including its CFOP stages, F2L splits, and move sequence.'
    },
    timer: {
      title: 'Speedcubing timer with random-state scrambles',
      description: 'Timer with random-state scrambles, 15-second inspection, ao5 and ao12 averages, and csTimer export for 2x2 to 5x5.'
    },
    settings: {
      title: 'Cube Settings',
      description: "Customise colours, display, size, and turn speed in the Rubik's Cube simulator."
    },
    algos: {
      title: "Rubik's Cube solving guides and methods",
      description: 'Explore interactive guides for 2x2 to 5x5 cubes and the Ortega, CFOP, blindfolded, and Yau methods.'
    },
    'method.simple2x2': {
      name: '2x2 beginner method',
      title: '2x2 beginner method – Solve the cube',
      description: "Learn to solve a 2x2 cube in three steps, with 3D demonstrations and interactive algorithms."
    },
    'method.ortega2x2': {
      name: '2x2 Ortega method',
      title: '2x2 Ortega Method – First Face, OLL and PBL',
      description: 'Follow the Ortega method for 2x2: first face, seven OLL cases, and the PBL cases, with 3D demonstrations.'
    },
    'method.ortega2x2.face1': {
      title: 'Ortega 2x2 – First face',
      description: 'Build the first face with the Ortega method using explained cases and 3D demonstrations.'
    },
    'method.ortega2x2.oll': {
      title: 'Ortega 2x2 – The seven OLL cases',
      description: 'Review the seven OLL algorithms for Ortega (Sune, Anti-Sune, H, Pi, T, U, and L), with 3D demonstrations.'
    },
    'method.ortega2x2.pbl': {
      title: 'Ortega 2x2 – PBL cases',
      description: 'Review the Ortega method’s 2x2 Permutation of Both Layers (PBL) cases with 3D demonstrations.'
    },
    'method.simple3x3': {
      name: '3x3 beginner method',
      title: "3x3 beginner method – Layer-by-layer solving",
      description: "Follow the 3x3 solving steps: cross, corners, second layer, and last layer, with 3D demonstrations."
    },
    'method.cfop3x3': {
      name: '3x3 CFOP method',
      title: 'CFOP method for the 3x3 Rubik’s Cube',
      description: 'Review F2L, OLL, and PLL algorithms, including two-look variants, with 3D demonstrations.'
    },
    'method.cfop3x3.f2l': {
      title: 'CFOP – All 41 F2L Algorithms',
      description: 'All 41 F2L (First Two Layers) cases of the CFOP method with diagrams, 3D demos and progress tracking.'
    },
    'method.cfop3x3.2look-oll': {
      title: 'CFOP – 2-Look OLL',
      description: 'Orient the last layer in two steps: 2-look OLL algorithms to get started with CFOP, with 3D demos.'
    },
    'method.cfop3x3.oll': {
      title: 'CFOP – All 57 OLL Algorithms',
      description: 'All 57 OLL (Orientation of the Last Layer) cases of the CFOP method with diagrams and 3D demos.'
    },
    'method.cfop3x3.2look-pll': {
      title: 'CFOP – 2-Look PLL',
      description: 'Permute the last layer in two steps with 6 essential PLL algorithms, demonstrated in 3D.'
    },
    'method.cfop3x3.pll': {
      title: 'CFOP – All 21 PLL Algorithms',
      description: 'All 21 PLL (Permutation of the Last Layer) cases of the CFOP method with arrows, diagrams and 3D demos.'
    },
    'method.blind3x3': {
      name: '3x3 blindfolded method',
      title: "Solve a Rubik's Cube blindfolded",
      description: 'Explore 3x3 blindfolded solving with Old Pochmann, Speffz notation, buffers, and setup moves.'
    },
    'method.blind3x3.guide': {
      title: 'Blindfolded 3x3 – Course and Speffz Scheme',
      description: "Learn to solve the Rubik's Cube blindfolded: Speffz memorisation, buffers, parity and an interactive scheme."
    },
    'method.blind3x3.algorithms': {
      title: 'Blindfolded 3x3 – The 3 Core Algorithms',
      description: 'T-Perm, modified Y-Perm and Ra-Perm: the three algorithms you need to solve the 3x3 blindfolded.'
    },
    'method.blind3x3.edges-setup': {
      title: 'Blindfolded 3x3 – Edge Setup Moves',
      description: 'Every edge setup move to target D for blindfolded solving, letter by letter (Speffz).'
    },
    'method.blind3x3.corners-setup': {
      title: 'Blindfolded 3x3 – Corner Setup Moves',
      description: 'Every corner setup move to target P for blindfolded solving, letter by letter (Speffz).'
    },
    'method.simple4x4': {
      name: '4x4 beginner method',
      title: '4x4 beginner method – Reduction',
      description: 'Solve the 4x4 by reduction: centres, edge pairing, 3x3 stage and OLL/PLL parities.'
    },
    'method.yau4x4': {
      name: '4x4 Yau method',
      title: 'Yau method for the 4x4 Rubik’s Cube',
      description: 'The Yau method for the 4x4: opposite centres, cross, last centres, 3-2-3 edge pairing and parities.'
    },
    'method.yau4x4.centers-cross': {
      title: 'Yau 4x4 – Opposite Centres and 3 Cross Edges',
      description: 'First step of the Yau method: opposite centres and three cross edges, with 3D demos.'
    },
    'method.yau4x4.last-centers': {
      title: 'Yau 4x4 – Last 4 Centres',
      description: 'Finish the 4x4 centres with the Yau method: techniques and algorithms in 3D.'
    },
    'method.yau4x4.pairing-323': {
      title: 'Yau 4x4 – 3-2-3 Edge Pairing',
      description: 'Pair the 4x4 edges with the Yau 3-2-3 technique, 3D demos included.'
    },
    'method.yau4x4.oll-parity': {
      title: 'Yau 4x4 – OLL Parity',
      description: '4x4 OLL parity algorithms (Lucas and pure) with 3D demos.'
    },
    'method.yau4x4.pll-parity': {
      title: 'Yau 4x4 – PLL Parity',
      description: '4x4 PLL parity algorithms (opposite edges, adjacent edges, diagonal corners) with 3D demos.'
    },
    'method.professor5x5': {
      name: '5x5 Professor method',
      title: '5x5 Professor method – Reduction',
      description: 'Learn to solve the 5x5 Rubik’s Cube using reduction: 1x3 center bars, 3-piece edge pairing, parity and 3x3 stage.'
    },
    'method.professor5x5.centers': {
      title: 'Professor 5x5 – Build the six centers',
      description: 'Build the 6 centers of the 5x5 using 1x3 bars and commutators with 3D demos.'
    },
    'method.professor5x5.edges': {
      title: '5x5 Professor – Edge Pairing',
      description: 'Pair the 12 edges of the 5x5 (center edge and 2 wings) using the Slice-Flip-Slice technique.'
    },
    'method.professor5x5.last-edges': {
      title: 'Professor 5x5 – Last two edges',
      description: 'Solve the last two edges of the 5x5 without breaking completed centers.'
    },
    'method.professor5x5.parity': {
      title: '5x5 Professor – Center Edge Parity',
      description: 'Official algorithm to flip the reversed center edge on the 5x5 Professor Cube.'
    },
    'method.professor5x5.reduction-3x3': {
      title: 'Professor 5x5 – Final 3x3 stage',
      description: 'Finish solving the reduced 5x5 just like a classic 3x3 Rubik’s Cube.'
    },
    training: {
      title: 'Practice: {{caseName}} – {{methodName}}',
      description: "Practise the {{caseName}} case from {{methodName}} in the 3D simulator."
    },
    trainingIndexable: {
      title: 'Practice: {{caseName}} – {{methodName}}',
      description: "Practise the {{caseName}} case ({{methodName}}) directly on the 3D Rubik's Cube."
    },
    notFound: {
      title: 'Page not found',
      description: 'This page does not exist or has been moved.'
    }
  }
};

export const SEO_DATA = TEXTS;

/** Clés non indexables (pages éphémères ou d'erreur). */
const NOINDEX_KEYS = new Set(['training', 'notFound', 'smartCubeReplay']);

const interpolate = (text, vars) =>
  text.replace(/\{\{(\w+)\}\}/g, (_, name) => (vars[name] ?? '').toString());

export function hasSeoEntry(key, lang = 'fr') {
  return Boolean(TEXTS[lang]?.[key]);
}

/** Nom lisible d'une méthode (utilisé dans le titre des pages d'entraînement). */
export function methodName(methodKey, lang) {
  return TEXTS[lang]?.[`method.${methodKey}`]?.name || methodKey;
}

/**
 * Construit les données du <head> d'une route.
 * @param {object} p
 * @param {string} p.key   clé SEO (ex. 'method.cfop3x3.pll')
 * @param {string} p.lang  'fr' | 'en'
 * @param {string} p.path  chemin interne sans préfixe de langue (ex. '/algos/3x3/cfop/pll')
 * @param {object} [p.vars] variables d'interpolation
 */
export function buildHead({ key, lang, path, vars = {} }) {
  const entry = TEXTS[lang]?.[key] || TEXTS[lang]?.notFound;
  const baseTitle = interpolate(entry.title, vars);
  const title = entry.rawTitle ? baseTitle : `${baseTitle} | ${BRAND}`;
  const description = interpolate(entry.description, vars);
  const noindex = NOINDEX_KEYS.has(key);

  return {
    lang,
    title,
    description,
    robots: noindex ? 'noindex, follow' : 'index, follow',
    canonical: absoluteUrl(path, lang),
    alternates: {
      fr: absoluteUrl(path, 'fr'),
      en: absoluteUrl(path, 'en'),
      'x-default': absoluteUrl(path, 'fr')
    },
    ogLocale: OG_LOCALES[lang],
    ogUrl: absoluteUrl(path, lang)
  };
}

