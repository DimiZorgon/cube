// src/routes/seo.js
// Métadonnées SEO par route (titre, description, robots, JSON-LD) + construction du <head>.
// ⚠️ Module "pur" : partagé entre le navigateur (useSeo) et scripts/prerender-meta.mjs.

import { SITE_URL, absoluteUrl, paths } from './routeConfig.js';

export const BRAND = 'Cube Studio';
export const OG_IMAGE_URL = `${SITE_URL}/og-cover.png`;

const OG_LOCALES = { fr: 'fr_FR', en: 'en_US' };

const BREADCRUMB_LABELS = {
  fr: {
    home: 'Accueil',
    play: 'Simulateurs 3D',
    smartCube: 'Smart Cube',
    virtual: 'Simulation virtuelle',
    daily: 'Défis Daily',
    algos: 'Méthodes & Algorithmes'
  },
  en: {
    home: 'Home',
    play: '3D Simulators',
    smartCube: 'Smart Cube',
    virtual: 'Virtual Simulation',
    daily: 'Daily Challenges',
    algos: 'Solving Methods'
  }
};

const TEXTS = {
  fr: {
    home: {
      title: "Simulateur Rubik's Cube 3D Gratuit (2×2 à 5×5) | Cube Studio",
      description:
        "Simulateur Rubik’s Cube 3D virtuel gratuit (2×2 Pocket Cube au 5×5) : chrono speedcubing, Smart Cube GAN Bluetooth et guides CFOP, Ortega, Yau.",
      rawTitle: true
    },
    play: {
      title: 'Simulateur Rubik’s Cube Virtuel 3D – 2×2 à 5×5 en ligne',
      description:
        'Choisissez un simulateur Rubik’s Cube 3D gratuit (2×2 Pocket Cube, 3×3, 4×4, 5×5), connectez un Smart Cube GAN ou lancez le chronomètre random-state.'
    },
    'game.2x2': {
      title: 'Simulateur Rubik’s Cube 2×2 (Pocket Cube) 3D en ligne',
      description:
        'Jouez gratuitement au Pocket Cube 2×2 en 3D dans votre navigateur : mélanges random-state, chronomètre intégré, contrôles clavier/tactile et record personnel.'
    },
    'game.3x3': {
      title: 'Simulateur Rubik’s Cube 3×3 Virtuel 3D en ligne gratuit',
      description:
        'Résolvez un Rubik’s Cube 3×3 virtuel en 3D gratuitement avec contrôles tactiles ou clavier, mélanges random-state, chronomètre et suivi de vos records.'
    },
    'game.4x4': {
      title: 'Simulateur Rubik’s Cube 4×4 (Revenge) 3D gratuit',
      description:
        'Résolvez un Rubik’s Cube 4×4 (Rubik’s Revenge) en 3D dans votre navigateur avec mouvements de tranches, mélanges random-state et chronomètre.'
    },
    'game.5x5': {
      title: 'Simulateur Rubik’s Cube 5×5 (Professor) 3D gratuit',
      description:
        'Résolvez un Rubik’s Cube 5×5 (Professor’s Cube) en 3D avec mouvements de tranches, scramble random-state, contrôles clavier/tactile et chronomètre.'
    },
    smartCube: {
      title: 'Smart Cube GAN Bluetooth – Suivi 3D, CFOP & Chronomètre',
      description:
        'Connectez votre Smart Cube GAN en Web Bluetooth : entraînement guidé, drills CFOP, analyse avancée, replay 3D et export csTimer.'
    },
    smartCubeTraining: {
      title: 'Entraînement Smart Cube GAN – Chronomètre & CFOP 3D',
      description:
        'Lancez une résolution guidée sur Smart Cube GAN en Web Bluetooth : suivi 3D temps réel, découpage CFOP/F2L, détection de pauses et replay.'
    },
    smartCubeQuiz: {
      title: 'Quiz OLL & PLL Smart Cube – Scrambles neutres Kociemba',
      description:
        'Entraînez vos algorithmes OLL et PLL au chronomètre sur Smart Cube GAN : filtres par maîtrise, familles, 2-Look et mélanges neutres.'
    },
    twoSidedPllQuiz: {
      title: 'Quiz 2-Sided PLL Recognition – 3×3 CFOP 3D',
      description:
        'Entraînez la reconnaissance des 21 PLL en ne voyant que deux faces latérales adjacentes et la face U, en QCM ou grille complète.'
    },
    smartCubeAnalytics: {
      title: 'Analyse Smart Cube – Statistiques, Tendances & Replays 3D',
      description:
        'Consultez vos statistiques Smart Cube détaillées : historique des résolutions, moyennes Ao5/Ao12/Ao100, tendances, distribution et replays 3D.'
    },
    virtual: {
      title: 'Simulation virtuelle 3D – Cubes 2×2 à 5×5',
      description:
        'Choisissez un cube virtuel 3D interactif (2×2 Pocket Cube, 3×3, 4×4 Revenge ou 5×5 Professor) avec mélanges random-state et chronomètre.'
    },
    daily: {
      title: 'Défis Daily Rubik’s Cube – 3 challenges quotidiens',
      description:
        'Relevez 3 défis Rubik’s Cube quotidiens déterministes : Daily Scramble, Daily Cross et Daily Less Than X Moves avec suivi local.'
    },
    'daily.scramble': {
      title: 'Daily Scramble 3×3 – Mélange quotidien',
      description:
        'Résolvez le mélange 3×3 du jour au chronomètre ou sur Smart Cube GAN et comparez votre premier essai à votre meilleur temps.'
    },
    'daily.cross': {
      title: 'Daily Cross – Croix blanche quotidienne',
      description:
        'Construisez la croix blanche du mélange quotidien en un minimum de coups sur cube virtuel 3D ou Smart Cube GAN.'
    },
    'daily.fewest': {
      title: 'Daily Less Than X Moves – Résolution courte',
      description:
        'Résolvez un cube virtuel 3×3 mélangé de 3 à 6 coups masqués en respectant la limite de mouvements du jour.'
    },
    'algos.2x2': {
      title: 'Méthodes & Algorithmes 2×2 (Pocket Cube)',
      description:
        'Apprenez le Pocket Cube 2×2 avec la méthode débutant ou Ortega (OLL et PBL) et démonstrations 3D interactives.'
    },
    'algos.3x3': {
      title: 'Méthodes & Algorithmes 3×3 (Simple, CFOP, Blind)',
      description:
        'Maîtrisez le Rubik’s Cube 3×3 : méthode débutant, CFOP complet (F2L, OLL, PLL) et Old Pochmann à l’aveugle.'
    },
    'algos.4x4': {
      title: 'Méthodes & Algorithmes 4×4 (Simple, Yau)',
      description:
        'Apprenez à résoudre le Rubik’s Cube 4×4 avec la réduction débutant ou la méthode Yau et ses parités OLL/PLL.'
    },
    'algos.5x5': {
      title: 'Méthodes & Algorithmes 5×5 (Professor)',
      description:
        'Découvrez la résolution du Rubik’s Cube 5×5 Professor : centres en barres, arêtes Slice-Flip-Slice et parité.'
    },
    solver: {
      title: 'Solveur Rubik’s Cube 3D multi-tailles (2×2 à 5×5)',
      description:
        'Saisissez les couleurs de votre cube 2×2 à 5×5 en 3D pour valider sa résolubilité et suivre la solution pas à pas.'
    },
    smartCubeReplay: {
      title: 'Relecture 3D Smart Cube',
      description:
        'Consultez une résolution Smart Cube en 3D, avec ses étapes CFOP, ses temps F2L et sa séquence de mouvements.'
    },
    timer: {
      title: 'Chronomètre Rubik’s Cube – Scrambles Random-State',
      description:
        'Chronomètre de speedcubing gratuit pour 2×2 à 5×5 : scrambles random-state, inspection 15s, statistiques Ao5/Ao12/Ao100, aperçu 2D et export csTimer.'
    },
    settings: {
      title: 'Paramètres du cube',
      description:
        'Personnalisez les couleurs, l’affichage, la taille et la vitesse de rotation du simulateur de Rubik’s Cube.'
    },
    algos: {
      title: 'Méthodes & Algorithmes Rubik’s Cube (2×2 à 5×5)',
      description:
        'Apprenez à résoudre les Rubik’s Cubes 2×2 Pocket Cube à 5×5 avec nos guides 3D interactifs : méthode débutant, Ortega, CFOP (F2L, OLL, PLL), Blind et Yau.'
    },
    'method.simple2x2': {
      name: 'Méthode débutant 2×2 (Pocket Cube)',
      title: 'Résoudre le 2×2 Pocket Cube – Méthode débutant 3D',
      description:
        'Apprenez comment résoudre un Rubik’s Cube 2×2 (Pocket Cube) facilement en 3 étapes avec démonstrations 3D interactives et algorithmes débutant.'
    },
    'method.ortega2x2': {
      name: 'Méthode Ortega 2×2 (Pocket Cube)',
      title: 'Méthode Ortega 2×2 (Pocket Cube) – Algorithmes OLL & PBL',
      description:
        'Maîtrisez le Pocket Cube 2×2 avec la méthode de speedcubing Ortega : première face, 7 algorithmes OLL et 5 cas PBL avec démonstrations 3D.'
    },
    'method.ortega2x2.face1': {
      title: 'Méthode Ortega 2×2 (Pocket Cube) – Première face rapide',
      description:
        'Construisez la première face du Pocket Cube 2×2 efficacement avec la méthode Ortega grâce aux cas expliqués et démonstrations 3D.'
    },
    'method.ortega2x2.oll': {
      title: 'Ortega 2×2 (Pocket Cube) – Les 7 algorithmes OLL en 3D',
      description:
        'Apprenez les 7 algorithmes OLL de la méthode Ortega sur 2×2 Pocket Cube (Sune, Anti-Sune, H, Pi, T, U, L) avec animations 3D.'
    },
    'method.ortega2x2.pbl': {
      title: 'Ortega 2×2 (Pocket Cube) – Les 5 algorithmes PBL en 3D',
      description:
        'Apprenez tous les algorithmes PBL (Permutation of Both Layers) de la méthode Ortega sur 2×2 Pocket Cube avec démonstrations 3D.'
    },
    'method.simple3x3': {
      name: 'Méthode débutant 3×3',
      title: 'Résoudre le Rubik’s Cube 3×3 – Méthode débutant 3D',
      description:
        'Tutoriel étape par étape pour résoudre le Rubik’s Cube 3×3 facilement : croix blanche, coins, belge (2e couronne) et dernière couche en 3D.'
    },
    'method.cfop3x3': {
      name: 'Méthode CFOP 3×3',
      title: 'Méthode CFOP (Fridrich) Rubik’s Cube 3×3 – F2L, OLL, PLL',
      description:
        'Guide complet de la méthode CFOP (Fridrich) pour Rubik’s Cube 3×3 : les 41 F2L, 57 OLL, 21 PLL et variantes 2-Look avec démonstrations 3D.'
    },
    'method.cfop3x3.f2l': {
      title: 'Méthode CFOP 3×3 – Les 41 algorithmes F2L & Guide 3D',
      description:
        'Apprenez la méthode CFOP (Fridrich) sur Rubik’s Cube 3×3 : les 41 cas F2L (First Two Layers), OLL et PLL avec diagrammes, quiz et démos 3D.'
    },
    'method.cfop3x3.2look-oll': {
      title: 'Méthode CFOP – 2-Look OLL (OLL en 2 étapes) en 3D',
      description:
        'Orientez la dernière couche du Rubik’s Cube 3×3 en 2 étapes : les 10 algorithmes 2-Look OLL essentiels pour débuter la méthode CFOP en 3D.'
    },
    'method.cfop3x3.oll': {
      title: 'Méthode CFOP – Les 57 algorithmes OLL complets en 3D',
      description:
        'Liste complète des 57 algorithmes OLL (Orientation of the Last Layer) de la méthode CFOP 3×3 avec schémas de reconnaissance, quiz et démos 3D.'
    },
    'method.cfop3x3.2look-pll': {
      title: 'Méthode CFOP – 2-Look PLL (PLL en 2 étapes) en 3D',
      description:
        'Permutez la dernière couche du Rubik’s Cube 3×3 en 2 étapes avec les 6 algorithmes 2-Look PLL essentiels de la méthode CFOP, démontrés en 3D.'
    },
    'method.cfop3x3.pll': {
      title: 'Méthode CFOP – Les 21 algorithmes PLL complets en 3D',
      description:
        'Liste complète des 21 algorithmes PLL (Permutation of the Last Layer) de la méthode CFOP 3×3 avec flèches, diagrammes, quiz et démos 3D.'
    },
    'method.blind3x3': {
      name: 'Méthode à l’aveugle 3×3',
      title: 'Rubik’s Cube 3×3 à l’aveugle (Blind Old Pochmann)',
      description:
        'Apprenez le Rubik’s Cube 3×3 à l’aveugle (3BLD) : méthode Old Pochmann, mémorisation Speffz, buffers, parité et setups en 3D.'
    },
    'method.blind3x3.guide': {
      title: 'Rubik’s Cube à l’aveugle (3BLD) – Guide Speffz',
      description:
        'Cours complet pour résoudre le Rubik’s Cube 3×3 à l’aveugle : méthode Old Pochmann, patron Speffz interactif, buffers, cycles et parité.'
    },
    'method.blind3x3.algorithms': {
      title: 'Blindfolded 3×3 – Les 3 algorithmes Old Pochmann',
      description:
        'T-Perm, Y-Perm modifiée et Ra-Perm : maîtrisez les 3 seuls algorithmes nécessaires pour résoudre le Rubik’s Cube 3×3 à l’aveugle.'
    },
    'method.blind3x3.edges-setup': {
      title: 'Blindfolded 3×3 – Table des setups d’arêtes (Speffz)',
      description:
        'Tous les setup moves des arêtes vers la cible D en méthode Old Pochmann pour le 3×3 à l’aveugle, lettre par lettre (notation Speffz).'
    },
    'method.blind3x3.corners-setup': {
      title: 'Blindfolded 3×3 – Table des setups de coins (Speffz)',
      description:
        'Tous les setup moves des coins vers la cible P en méthode Old Pochmann pour le 3×3 à l’aveugle, lettre par lettre (notation Speffz).'
    },
    'method.blind3x3.quiz-speffz': {
      title: 'Blindfolded 3×3 – Quiz Speffz 3D chronométré',
      description:
        'Entraînez-vous à identifier instantanément les lettres Speffz (A–X) sur un cube 3D interactif orientable pour le 3×3 à l’aveugle (3BLD).'
    },
    'method.blind3x3.memo': {
      title: 'Blindfolded 3×3 – Calculateur de mémo Old Pochmann',
      description:
        'Générez automatiquement la mémo 3BLD (cycles d’arêtes, cycles de coins, ruptures de cycle, flips/twists et parité Ra-Perm) depuis n’importe quel mélange.'
    },
    'method.simple4x4': {
      name: 'Méthode débutant 4×4',
      title: 'Résoudre le Rubik’s Cube 4×4 – Méthode débutant',
      description:
        'Apprenez à résoudre le Rubik’s Cube 4×4 par réduction : les 6 centres, appariement des arêtes, phase 3×3 et algorithmes de parité OLL/PLL en 3D.'
    },
    'method.yau4x4': {
      name: 'Méthode Yau 4×4',
      title: 'Méthode Yau 4×4 – Arêtes 3-2-3 & Parités OLL/PLL',
      description:
        'Maîtrisez la méthode de speedcubing Yau sur 4×4 : centres opposés, 3 arêtes de croix, derniers centres, pairing 3-2-3 et parités en 3D.'
    },
    'method.yau4x4.centers-cross': {
      title: 'Méthode Yau 4×4 – Centres opposés et 3 arêtes de croix',
      description:
        'Première étape de la méthode Yau sur Rubik’s Cube 4×4 : résoudre deux centres opposés puis placer trois arêtes de croix avec démos 3D.'
    },
    'method.yau4x4.last-centers': {
      title: 'Méthode Yau 4×4 – Résoudre les 4 derniers centres',
      description:
        'Terminez les 4 derniers centres du 4×4 sans casser vos 3 arêtes de croix en méthode Yau grâce aux algorithmes et animations 3D.'
    },
    'method.yau4x4.pairing-323': {
      title: 'Méthode Yau 4×4 – Appariement des arêtes 3-2-3 en 3D',
      description:
        'Maîtrisez l’appariement des arêtes 3-2-3 (edge pairing) de la méthode Yau pour accélérer vos résolutions de Rubik’s Cube 4×4.'
    },
    'method.yau4x4.oll-parity': {
      title: 'Parité OLL 4×4 – Algorithmes Lucas & Pure en 3D (Yau)',
      description:
        'Apprenez l’algorithme de parité OLL du Rubik’s Cube 4×4 (Lucas parity et pure parity) avec démonstration interactive en 3D.'
    },
    'method.yau4x4.pll-parity': {
      title: 'Parité PLL 4×4 – Algorithmes arêtes & coins (Yau)',
      description:
        'Résolvez tous les cas de parité PLL sur Rubik’s Cube 4×4 (arêtes opposées, adjacentes, coins diagonaux) avec démonstrations 3D.'
    },
    'method.professor5x5': {
      name: 'Méthode Professor 5×5',
      title: 'Résoudre le 5×5 Professor – Méthode réduction 3D',
      description:
        'Apprenez à résoudre le Rubik’s Cube 5×5 par réduction : centres en barres 1×3, arêtes Slice-Flip-Slice, parité d’arête et phase 3×3 en 3D.'
    },
    'method.professor5x5.centers': {
      title: 'Rubik’s Cube 5×5 – Construire les 6 centres (barres 1×3)',
      description:
        'Résolvez les 6 centres du Rubik’s Cube 5×5 avec la technique des barres 1×3 et les commutateurs de fin de centre en 3D.'
    },
    'method.professor5x5.edges': {
      title: 'Rubik’s Cube 5×5 – Arêtes Slice-Flip-Slice en 3D',
      description:
        'Regroupez les arêtes du 5×5 (arête centrale + 2 ailes) efficacement grâce à la technique Slice-Flip-Slice démontrée en 3D.'
    },
    'method.professor5x5.last-edges': {
      title: 'Rubik’s Cube 5×5 – Résoudre les 2 dernières arêtes',
      description:
        'Apprenez les algorithmes pour terminer les deux dernières arêtes du Rubik’s Cube 5×5 sans détruire les centres déjà résolus.'
    },
    'method.professor5x5.parity': {
      title: 'Parité 5×5 – Algorithme d’arête inversée en 3D',
      description:
        'Corrigez la parité d’arête du Rubik’s Cube 5×5 (aile/arête centrale retournée) avec l’algorithme illustré pas à pas en 3D.'
    },
    'method.professor5x5.reduction-3x3': {
      title: 'Rubik’s Cube 5×5 – Finalisation comme un 3×3',
      description:
        'Terminez la résolution de votre Rubik’s Cube 5×5 réduit exactement comme un cube 3×3 classique (méthode débutant ou CFOP).'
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
      title: "Free 3D Virtual Rubik's Cube Simulator (2x2–5x5) | Cube Studio",
      description:
        "Free 3D virtual Rubik's Cube simulator online (2x2 Pocket Cube to 5x5) with random-state speed timer, GAN Smart Cube Bluetooth, and CFOP guides.",
      rawTitle: true
    },
    play: {
      title: "3D Virtual Rubik's Cube Simulator – 2x2 to 5x5",
      description:
        "Play a free 3D virtual Rubik's Cube (2x2 Pocket Cube, 3x3, 4x4 Revenge, 5x5 Professor), connect a GAN Smart Cube, or train with our speed timer."
    },
    'game.2x2': {
      title: "2x2 Pocket Cube 3D Simulator – Free Online Cube",
      description:
        "Play the 2x2 Pocket Cube online in 3D for free. Virtual 2x2 simulator with random-state scrambles, speed timer, keyboard/touch controls, and PB tracking."
    },
    'game.3x3': {
      title: "3x3 Virtual Rubik's Cube Simulator Online – Free 3D Cube",
      description:
        "Solve a free 3D virtual 3x3 Rubik's Cube online with keyboard or touch controls, random-state scrambles, built-in timer, and personal-best tracking."
    },
    'game.4x4': {
      title: "4x4 Rubik's Cube Simulator Online – Free 3D Revenge Cube",
      description:
        "Play a free 3D virtual 4x4 Rubik's Cube (Rubik's Revenge) simulator online with wide slice moves, random-state scrambles, and a built-in speed timer."
    },
    'game.5x5': {
      title: "5x5 Professor's Cube 3D Simulator – Free Online",
      description:
        "Solve a free 3D virtual 5x5 Professor's Cube online in your browser with wide slice moves, random-state scrambles, and a built-in timer."
    },
    smartCube: {
      title: 'GAN Smart Cube Timer & 3D Bluetooth Tracker Online',
      description:
        'Connect your GAN Smart Cube via Web Bluetooth for guided training, CFOP drills, deep analytics, 3D replay, and csTimer export.'
    },
    smartCubeTraining: {
      title: 'GAN Smart Cube Training – Live 3D Timer & CFOP',
      description:
        'Run guided solves on your GAN Smart Cube via Web Bluetooth with live 3D tracking, CFOP/F2L splits, pause detection, and replay.'
    },
    smartCubeQuiz: {
      title: 'OLL & PLL Smart Cube Quiz – Neutral Kociemba Scrambles',
      description:
        'Drill OLL and PLL execution on your GAN Smart Cube with mastery filters, 2-Look presets, family filters, and neutral scrambles.'
    },
    twoSidedPllQuiz: {
      title: '2-Sided PLL Recognition Quiz – 3x3 CFOP 3D',
      description:
        'Train 2-sided PLL recognition from just two adjacent side faces plus the U layer, in multiple-choice or full-grid mode.'
    },
    smartCubeAnalytics: {
      title: 'Smart Cube Analytics – Stats, Trends & 3D Replays',
      description:
        'Inspect detailed Smart Cube stats: solve history, Ao5/Ao12/Ao100 averages, trend charts, time distribution, and 3D replays.'
    },
    virtual: {
      title: "Virtual 3D Rubik's Cube Simulator – 2x2 to 5x5",
      description:
        "Pick an interactive 3D virtual cube (2x2 Pocket Cube, 3x3, 4x4 Revenge, or 5x5 Professor) with random-state scrambles and timer."
    },
    daily: {
      title: "Daily Rubik's Cube Challenges – 3 Modes Every Day",
      description:
        "Play 3 deterministic daily Rubik's Cube challenges: Daily Scramble, Daily Cross, and Daily Less Than X Moves with local tracking."
    },
    'daily.scramble': {
      title: 'Daily Scramble 3x3 – Daily Cube Challenge',
      description:
        'Solve today’s 3x3 scramble on the speed timer or GAN Smart Cube and compare your first attempt against your best.'
    },
    'daily.cross': {
      title: 'Daily Cross – Daily White Cross Challenge',
      description:
        'Build the white cross for today’s scramble in as few moves as possible on the 3D virtual cube or GAN Smart Cube.'
    },
    'daily.fewest': {
      title: 'Daily Less Than X Moves – Short Solve Challenge',
      description:
        'Solve a hidden 3-to-6-move 3D virtual 3x3 scramble within the daily move target.'
    },
    'algos.2x2': {
      title: '2x2 Pocket Cube Methods & Algorithms',
      description:
        'Learn the 2x2 Pocket Cube with the Beginner method or Ortega (OLL and PBL) and interactive 3D demonstrations.'
    },
    'algos.3x3': {
      title: "3x3 Rubik's Cube Methods (Beginner, CFOP, Blind)",
      description:
        "Master the 3x3 Rubik's Cube with Beginner guide, full CFOP Method (F2L, OLL, PLL), and Old Pochmann blindfolded solving."
    },
    'algos.4x4': {
      title: "4x4 Rubik's Cube Methods & Algorithms (Simple, Yau)",
      description:
        "Solve the 4x4 Rubik's Cube with beginner reduction or the Yau speedcubing method and OLL/PLL parity algorithms."
    },
    'algos.5x5': {
      title: "5x5 Professor's Cube Methods & Algorithms",
      description:
        "Solve the 5x5 Professor's Cube by reduction: 1x3 centre bars, Slice-Flip-Slice edges, and parity algorithms in 3D."
    },
    solver: {
      title: "3D Multi-Size Rubik's Cube Solver (2x2 to 5x5)",
      description:
        "Paint your 2x2 to 5x5 cube stickers in 3D to validate solvability and play back a step-by-step solution."
    },
    smartCubeReplay: {
      title: 'Smart Cube 3D replay',
      description:
        'Review a Smart Cube solve in 3D, including its CFOP stages, F2L splits, and move sequence.'
    },
    timer: {
      title: "Free Online Speedcubing Timer – WCA Scrambles",
      description:
        "Free Rubik's Cube timer with random-state scrambles (2x2 Pocket Cube to 5x5), 15s inspection, Ao5/Ao12/Ao100 stats, 2D net preview, and csTimer export."
    },
    settings: {
      title: 'Cube Settings',
      description:
        "Customise colours, display, size, and turn speed in the Rubik's Cube simulator."
    },
    algos: {
      title: "Rubik's Cube Methods & Algorithms (CFOP, 2x2–5x5)",
      description:
        "Interactive 3D Rubik's Cube tutorials and algorithm sheets from 2x2 Pocket Cube to 5x5: Beginner guides, Ortega, CFOP Method (F2L, OLL, PLL), 3BLD, and Yau."
    },
    'method.simple2x2': {
      name: '2x2 Pocket Cube beginner method',
      title: 'Solve a 2x2 Pocket Cube – Beginner Method (3D)',
      description:
        "Learn how to solve a 2x2 Pocket Cube (2x2 Rubik's Cube) in 3 easy steps with interactive 3D demonstrations and beginner-friendly algorithms."
    },
    'method.ortega2x2': {
      name: '2x2 Pocket Cube Ortega method',
      title: 'Ortega Method (2x2 Pocket Cube) – OLL & PBL (3D)',
      description:
        'Master the 2x2 Pocket Cube with the Ortega speedcubing method: first face tips, all 7 OLL cases, and 5 PBL algorithms with interactive 3D animations.'
    },
    'method.ortega2x2.face1': {
      title: 'Ortega Method (2x2 Pocket Cube) – Fast First Face Guide',
      description:
        'Learn how to build an efficient first face on the 2x2 Pocket Cube for the Ortega method with explained cases and 3D demos.'
    },
    'method.ortega2x2.oll': {
      title: '2x2 Pocket Cube OLL – 7 Ortega Algorithms (3D)',
      description:
        'Learn all 7 Ortega OLL algorithms for the 2x2 Pocket Cube (Sune, Anti-Sune, H, Pi, T, U, and L) with recognition diagrams and 3D animations.'
    },
    'method.ortega2x2.pbl': {
      title: '2x2 Pocket Cube PBL – 5 Ortega Algorithms (3D)',
      description:
        'Master all 5 Permutation of Both Layers (PBL) algorithms in the 2x2 Pocket Cube Ortega method with interactive 3D demonstrations.'
    },
    'method.simple3x3': {
      name: '3x3 beginner method',
      title: "How to Solve a 3x3 Rubik's Cube – Beginner Guide",
      description:
        "Step-by-step 3D tutorial on how to solve a 3x3 Rubik's Cube for beginners: white cross, first corners, second layer, and last layer algorithms."
    },
    'method.cfop3x3': {
      name: '3x3 CFOP method',
      title: "CFOP Method (Fridrich) 3x3 – F2L, OLL & PLL",
      description:
        "Complete CFOP method (Fridrich) guide for the 3x3 Rubik's Cube: all 41 F2L, 57 OLL, and 21 PLL algorithms plus 2-Look variants with interactive 3D demos."
    },
    'method.cfop3x3.f2l': {
      title: 'CFOP Method (3x3) – 41 F2L Algorithms & 3D Guide',
      description:
        "Master the 3x3 CFOP method (Fridrich): all 41 F2L (First Two Layers) cases plus 2-Look OLL, Full OLL, and PLL algorithms with diagrams, quiz, and 3D demos."
    },
    'method.cfop3x3.2look-oll': {
      title: 'CFOP Method – 2-Look OLL (10 Cases, 3D Demos)',
      description:
        'Learn 2-Look OLL for the 3x3 CFOP method: orient the last layer in two easy steps using 10 essential algorithms with interactive 3D animations.'
    },
    'method.cfop3x3.oll': {
      title: 'CFOP Method – All 57 OLL Algorithms (3D Demos)',
      description:
        'Complete sheet of all 57 OLL (Orientation of the Last Layer) algorithms for the 3x3 CFOP method, with top-face diagrams, recognition quiz, and 3D demos.'
    },
    'method.cfop3x3.2look-pll': {
      title: 'CFOP Method – 2-Look PLL (6 Cases, 3D Demos)',
      description:
        'Learn 2-Look PLL for the 3x3 CFOP method: permute the last layer in two steps using 6 essential PLL algorithms with interactive 3D demonstrations.'
    },
    'method.cfop3x3.pll': {
      title: 'CFOP Method – All 21 PLL Algorithms (3D Demos)',
      description:
        'Complete list of all 21 PLL (Permutation of the Last Layer) algorithms for the 3x3 CFOP method, with arrow diagrams, recognition quiz, and 3D demos.'
    },
    'method.blind3x3': {
      name: '3x3 blindfolded method',
      title: "Solve a 3x3 Blindfolded (3BLD Old Pochmann)",
      description:
        'Learn 3x3 blindfolded (3BLD) solving step by step with Old Pochmann, interactive Speffz letter scheme, buffers, parity, and setup moves.'
    },
    'method.blind3x3.guide': {
      title: '3x3 Blindfolded (3BLD) – Old Pochmann & Speffz',
      description:
        "Complete tutorial on solving the 3x3 Rubik's Cube blindfolded: Old Pochmann method, interactive Speffz memorisation net, buffers, cycles, and parity."
    },
    'method.blind3x3.algorithms': {
      title: '3x3 Blindfolded (3BLD) – 3 Old Pochmann Algs',
      description:
        'Learn the T-Perm, modified Y-Perm, and Ra-Perm: the only three algorithms required to solve a 3x3 Rubik’s Cube blindfolded.'
    },
    'method.blind3x3.edges-setup': {
      title: '3x3 Blindfolded (3BLD) – Speffz Edge Setup Moves Table',
      description:
        'Complete A–X Speffz edge setup moves to target D for 3x3 blindfolded Old Pochmann solving, with interactive 3D previews.'
    },
    'method.blind3x3.corners-setup': {
      title: '3x3 Blindfolded (3BLD) – Speffz Corner Setup Moves Table',
      description:
        'Complete A–X Speffz corner setup moves to target P for 3x3 blindfolded Old Pochmann solving, with interactive 3D previews.'
    },
    'method.blind3x3.quiz-speffz': {
      title: '3x3 Blindfolded (3BLD) – Timed 3D Speffz Quiz',
      description:
        'Practise rapid Speffz lettering identification (A–X) on an interactive 3D cube with custom orientations for 3x3 blindfolded (3BLD).'
    },
    'method.blind3x3.memo': {
      title: '3x3 Blindfolded (3BLD) – Old Pochmann Memo Calculator',
      description:
        'Automatically compute 3BLD memo from any scramble: edge and corner cycles, letter pairs, cycle breaks, flips/twists, and Ra-Perm parity.'
    },
    'method.simple4x4': {
      name: '4x4 beginner method',
      title: "How to Solve a 4x4 Cube – Beginner Reduction (3D)",
      description:
        "Learn how to solve the 4x4 Rubik's Cube (Rubik's Revenge) by reduction: 6 centres, edge pairing, 3x3 stage, and OLL/PLL parity algorithms in 3D."
    },
    'method.yau4x4': {
      name: '4x4 Yau method',
      title: "Yau Method (4x4) – 3-2-3 Pairing & Parities",
      description:
        "Master the 4x4 Rubik's Cube with the Yau speedcubing method: opposite centres, 3 cross edges, last 4 centres, 3-2-3 edge pairing, and OLL/PLL parities in 3D."
    },
    'method.yau4x4.centers-cross': {
      title: 'Yau Method (4x4) – Centres & 3 Cross Edges',
      description:
        'Step 1 of the 4x4 Yau method: solve two opposite centres and pair three cross edges early with interactive 3D demonstrations.'
    },
    'method.yau4x4.last-centers': {
      title: 'Yau Method (4x4) – Solving the Last 4 Centres in 3D',
      description:
        'Finish the remaining 4 centres on the 4x4 cube without disturbing your 3 cross edges using Yau half-turn techniques and 3D demos.'
    },
    'method.yau4x4.pairing-323': {
      title: 'Yau Method (4x4) – 3-2-3 Edge Pairing Tutorial in 3D',
      description:
        'Master 3-2-3 edge pairing in the 4x4 Yau method for fast, lookahead-friendly edge reduction with interactive 3D animations.'
    },
    'method.yau4x4.oll-parity': {
      title: '4x4 OLL Parity Algorithm – Lucas & Pure Parity in 3D',
      description:
        'Learn the best 4x4 Rubik’s Cube OLL parity algorithms (Lucas parity and pure single-edge flip) with step-by-step 3D animations.'
    },
    'method.yau4x4.pll-parity': {
      title: '4x4 PLL Parity – Opposite & Adjacent Swaps (3D)',
      description:
        'Learn all 4x4 Rubik’s Cube PLL parity algorithms (opposite edges, adjacent edges, diagonal corners) with interactive 3D demonstrations.'
    },
    'method.professor5x5': {
      name: '5x5 Professor method',
      title: "Solve a 5x5 Professor's Cube – Reduction (3D)",
      description:
        "Learn how to solve the 5x5 Rubik's Cube (Professor's Cube) by reduction: 1x3 centre bars, Slice-Flip-Slice edge pairing, edge parity, and 3x3 finish in 3D."
    },
    'method.professor5x5.centers': {
      title: "5x5 Professor's Cube – Building All 6 Centres (1x3 Bars)",
      description:
        'Build all 6 centres of the 5x5 Rubik’s Cube using 1x3 centre bars and last-two-centres commutators with interactive 3D demos.'
    },
    'method.professor5x5.edges': {
      title: "5x5 Professor's Cube – Slice-Flip-Slice Pairing",
      description:
        'Pair the first 10 trefoil edges of the 5x5 Rubik’s Cube (midges and wings) using the fast Slice-Flip-Slice technique in 3D.'
    },
    'method.professor5x5.last-edges': {
      title: "5x5 Professor's Cube – Last Two Edges Algorithms in 3D",
      description:
        'Solve the last two edges of the 5x5 Rubik’s Cube cleanly without breaking solved centres using interactive 3D algorithms.'
    },
    'method.professor5x5.parity': {
      title: '5x5 Edge Parity – Flip Reversed Wing/Midge (3D)',
      description:
        'Fix single-edge parity on the 5x5 Professor’s Cube with the fastest wing-flip parity algorithm demonstrated step by step in 3D.'
    },
    'method.professor5x5.reduction-3x3': {
      title: "5x5 Professor's Cube – Final 3x3 Stage Guide",
      description:
        'Finish solving your reduced 5x5 Professor’s Cube just like a standard 3x3 Rubik’s Cube using beginner or CFOP algorithms.'
    },
    training: {
      title: 'Practice: {{caseName}} – {{methodName}}',
      description: 'Practise the {{caseName}} case from {{methodName}} in the 3D simulator.'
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

/**
 * Clés non indexables :
 * - pages éphémères ou d'erreur (training, notFound, smartCubeReplay)
 * - écrans utilitaires ou d'entraînement par cas unitaire (settings, trainingIndexable)
 *   exclus du sitemap pour concentrer le crawl budget sur les pages piliers.
 */
const NOINDEX_KEYS = new Set([
  'training',
  'trainingIndexable',
  'notFound',
  'smartCubeReplay',
  'settings'
]);

const interpolate = (text, vars) =>
  text.replace(/\{\{(\w+)\}\}/g, (_, name) => (vars[name] ?? '').toString());

export function hasSeoEntry(key, lang = 'fr') {
  return Boolean(TEXTS[lang]?.[key]);
}

/** Nom lisible d'une méthode (utilisé dans le titre des pages d'entraînement). */
export function methodName(methodKey, lang) {
  return TEXTS[lang]?.[`method.${methodKey}`]?.name || methodKey;
}

/** Sérialise un objet JSON-LD de manière sûre pour injection dans une balise <script>. */
export function serializeJsonLd(data) {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

function buildBreadcrumbNode({ key, lang, canonical, baseTitle }) {
  const labels = BREADCRUMB_LABELS[lang] || BREADCRUMB_LABELS.fr;
  const items = [
    { name: labels.home, item: absoluteUrl(paths.home(), lang) }
  ];

  if (key === 'play') {
    items.push({ name: labels.play, item: canonical });
  } else if (key === 'smartCube' || key === 'virtual' || key === 'daily' || key === 'timer') {
    items.push({ name: labels.play, item: absoluteUrl(paths.play(), lang) });
    items.push({ name: baseTitle, item: canonical });
  } else if (key === 'smartCubeTraining' || key === 'smartCubeQuiz' || key === 'smartCubeAnalytics') {
    items.push({ name: labels.play, item: absoluteUrl(paths.play(), lang) });
    items.push({ name: labels.smartCube, item: absoluteUrl(paths.smartCube(), lang) });
    items.push({ name: baseTitle, item: canonical });
  } else if (key === 'twoSidedPllQuiz') {
    items.push({ name: labels.algos, item: absoluteUrl(paths.algos(), lang) });
    items.push({ name: '3x3', item: absoluteUrl(paths.algosSize('3x3'), lang) });
    items.push({ name: 'CFOP', item: absoluteUrl('/algos/3x3/cfop', lang) });
    items.push({ name: baseTitle, item: canonical });
  } else if (key.startsWith('game.')) {
    items.push({ name: labels.play, item: absoluteUrl(paths.play(), lang) });
    items.push({ name: labels.virtual, item: absoluteUrl(paths.virtual(), lang) });
    items.push({ name: baseTitle, item: canonical });
  } else if (key.startsWith('daily.')) {
    items.push({ name: labels.play, item: absoluteUrl(paths.play(), lang) });
    items.push({ name: labels.daily, item: absoluteUrl(paths.daily(), lang) });
    items.push({ name: baseTitle, item: canonical });
  } else if (key === 'algos' || key === 'solver') {
    items.push({ name: key === 'algos' ? labels.algos : baseTitle, item: canonical });
  } else if (key.startsWith('algos.')) {
    items.push({ name: labels.algos, item: absoluteUrl(paths.algos(), lang) });
    items.push({ name: baseTitle, item: canonical });
  } else if (key.startsWith('method.')) {
    const sizeMatch = key.match(/^method\.[a-z]+(\dx\d)/);
    items.push({ name: labels.algos, item: absoluteUrl(paths.algos(), lang) });
    if (sizeMatch) {
      items.push({ name: sizeMatch[1], item: absoluteUrl(paths.algosSize(sizeMatch[1]), lang) });
    }
    items.push({ name: baseTitle, item: canonical });
  } else {
    return null;
  }

  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((entry, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: entry.name,
      item: entry.item
    }))
  };
}

/** Construit le graphe Schema.org JSON-LD adapté au type de route indexable. */
export function buildJsonLd({ key, lang, canonical, title, baseTitle, description, noindex }) {
  if (noindex) return null;

  const graph = [];

  if (key === 'home') {
    graph.push({
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#website`,
      name: BRAND,
      url: canonical,
      inLanguage: lang
    });
  }

  if (
    key === 'home' ||
    key === 'play' ||
    key === 'virtual' ||
    key === 'daily' ||
    key.startsWith('daily.') ||
    key.startsWith('game.') ||
    key === 'smartCube' ||
    key === 'smartCubeTraining' ||
    key === 'smartCubeQuiz' ||
    key === 'smartCubeAnalytics' ||
    key === 'twoSidedPllQuiz' ||
    key === 'timer' ||
    key === 'solver'
  ) {
    graph.push({
      '@type': 'WebApplication',
      name: key === 'home' ? BRAND : baseTitle,
      headline: title,
      description,
      url: canonical,
      inLanguage: lang,
      applicationCategory: 'GameApplication',
      operatingSystem: 'Any',
      browserRequirements: 'Requires HTML5 / WebGL',
      isAccessibleForFree: true,
      image: OG_IMAGE_URL,
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'EUR'
      }
    });
  } else if (key === 'algos' || key.startsWith('algos.') || key.startsWith('method.')) {
    const isCollection = key === 'algos' || key.startsWith('algos.');
    graph.push({
      '@type': isCollection ? 'CollectionPage' : 'LearningResource',
      name: baseTitle,
      headline: title,
      description,
      url: canonical,
      inLanguage: lang,
      isAccessibleForFree: true,
      learningResourceType: isCollection ? undefined : 'Interactive Guide',
      image: OG_IMAGE_URL,
      isPartOf: {
        '@type': 'WebSite',
        '@id': `${SITE_URL}/#website`,
        name: BRAND
      }
    });
  }

  const breadcrumb = buildBreadcrumbNode({ key, lang, canonical, baseTitle });
  if (breadcrumb) {
    graph.push(breadcrumb);
  }

  if (graph.length === 0) return null;

  return {
    '@context': 'https://schema.org',
    '@graph': graph
  };
}

/**
 * Construit les données du <head> d'une route.
 * @param {object} p
 * @param {string} p.key   clé SEO (ex. 'method.cfop3x3.pll')
 * @param {string} p.lang  'fr' | 'en'
 * @param {string} p.path  chemin interne sans préfixe de langue (ex. '/algos/3x3/cfop/pll/')
 * @param {object} [p.vars] variables d'interpolation
 */
export function buildHead({ key, lang, path, vars = {} }) {
  const entry = TEXTS[lang]?.[key] || TEXTS[lang]?.notFound;
  const baseTitle = interpolate(entry.title, vars);
  const title = entry.rawTitle ? baseTitle : `${baseTitle} | ${BRAND}`;
  const description = interpolate(entry.description, vars);
  const noindex = NOINDEX_KEYS.has(key);
  const canonical = absoluteUrl(path, lang);

  return {
    lang,
    title,
    description,
    robots: noindex ? 'noindex, follow' : 'index, follow',
    canonical,
    alternates: {
      fr: absoluteUrl(path, 'fr'),
      en: absoluteUrl(path, 'en'),
      'x-default': absoluteUrl(path, 'en')
    },
    ogLocale: OG_LOCALES[lang],
    ogUrl: canonical,
    ogImage: OG_IMAGE_URL,
    jsonLd: buildJsonLd({
      key,
      lang,
      canonical,
      title,
      baseTitle,
      description,
      noindex
    })
  };
}
