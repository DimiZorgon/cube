// src/data/professor5x5Data.js
// Méthode de réduction du 5x5 (Professor's Cube) inspirée de la référence Francocube (Cyril).
export const PROFESSOR_SECTIONS = [
  { id: 'ALL', label: '5×5 : vue d’ensemble' },
  { id: 'CENTERS', label: '1. Six centres' },
  { id: 'EDGES', label: '2. Appariement des arêtes' },
  { id: 'LAST_EDGES', label: '3. Deux dernières arêtes' },
  { id: 'PARITY', label: '4. Parité du 5×5' },
  { id: 'REDUCTION_3X3', label: '5. Réduction en 3×3' }
];

export const PROFESSOR_DATA = [
  {
    section: 'CENTERS',
    group: 'Étape 1 : Construire les six centres en barres 1×3',
    description:
      "Chaque centre du 5×5 comprend neuf pièces : une pièce centrale fixe, quatre coins et quatre arêtes. Assemblez trois barres 1×3 pour chaque face, en commençant par la barre centrale.",
    cases: [
      {
        id: 'prof_center_bar',
        name: 'Insérer une barre de centre (Rw U2 Rw\')',
        category: 'Centres 5x5',
        alg: "Rw U2 Rw'",
        view: 'iso',
        maskMode: 'centers',
        yellowTop: true,
        description: "Déplacez la barre latérale vers la face supérieure avec Rw, décalez-la avec U2, puis restaurez la tranche avec Rw'."
      },
      {
        id: 'prof_center_swap',
        name: 'Échange de pièces de centre (Rw-Sune)',
        category: 'Centres 5x5',
        alg: "Rw U Rw' U Rw U2 Rw'",
        view: 'iso',
        maskMode: 'centers',
        yellowTop: true,
        description: "Échange des pièces entre les centres supérieur (U) et avant (F) sans déplacer les centres opposés."
      },
      {
        id: 'prof_center_comm',
        name: 'Commutateur 1x1 de coin de centre',
        category: 'Centres 5x5',
        alg: "Rw U' Lw' U Rw' U' Lw",
        view: 'iso',
        maskMode: 'centers',
        yellowTop: true,
        description: "Échange une pièce de coin de centre isolée entre le centre supérieur et un centre latéral."
      }
    ]
  },
  {
    section: 'EDGES',
    group: 'Étape 2 : Assembler les douze arêtes par groupes de trois',
    description:
      'Chaque arête du 5×5 comprend trois pièces : une arête centrale et deux ailes. La technique Slice-Flip-Slice permet d’apparier les ailes à leur pièce centrale.',
    cases: [
      {
        id: 'prof_edge_pair',
        name: 'Apparier une aile latérale avec le centre',
        category: 'Arêtes 5x5',
        alg: "Uw' (R U R') Uw",
        view: 'iso',
        maskMode: 'edges_4x4',
        yellowTop: true,
        description: "Tournez Uw' pour apparier l’aile à l’arête centrale, déplacez la paire vers le haut avec R U R', puis rétablissez les centres avec Uw."
      },
      {
        id: 'prof_edge_flip',
        name: 'Formule de retournement d\'arête sur place',
        category: 'Arêtes 5x5',
        alg: "R U R' F R' F' R",
        view: 'iso',
        maskMode: 'edges_4x4',
        yellowTop: true,
        description: "Retourne l’arête de droite sur place afin d’aligner ses couleurs avec celles de l’arête opposée avant l’appariement."
      }
    ]
  },
  {
    section: 'LAST_EDGES',
    group: 'Étape 3 : Résoudre les deux dernières arêtes',
    description:
      'Après l’appariement de dix arêtes, résolvez les deux dernières en les plaçant face à face sur la face avant.',
    cases: [
      {
        id: 'prof_last_edge_wings',
        name: 'Échange direct des deux ailes opposées',
        category: 'Dernières arêtes',
        alg: "Uw' (R U R' F R' F' R) Uw",
        view: 'iso',
        maskMode: 'edges_4x4',
        yellowTop: true,
        description: "Placez les deux arêtes incomplètes sur les tranches gauche et droite, puis appliquez le retournement avant de réaligner les centres."
      },
      {
        id: 'prof_last_edge_inner',
        name: 'Échange d\'aile via tranche interne (2R)',
        category: 'Dernières arêtes',
        alg: "2R U2 2R U2 F2 2R F2 2R' U2 2R2",
        view: 'iso',
        maskMode: 'edges_4x4',
        yellowTop: true,
        description: "Permute deux ailes entre les positions avant gauche et avant droite à l’aide de la tranche 2R."
      }
    ]
  },
  {
    section: 'PARITY',
    group: 'Étape 4 : Parité du 5×5 — arête centrale inversée',
    description:
      "Sur le 5×5, la parité concerne uniquement l’orientation d’une arête centrale : ses deux ailes sont orientées, mais la pièce centrale est retournée. Utilisez l’algorithme correspondant.",
    cases: [
      {
        id: 'prof_parity_edge',
        name: 'Parité Arête Centrale Francocube Cyril',
        category: 'Parité 5x5',
        alg: "Rw U2 x Rw U2 Rw U2 Rw' U2 Lw U2 3Rw' U2 Rw U2 Rw' U2 Rw'",
        view: 'iso',
        maskMode: 'edges_4x4',
        yellowTop: true,
        description: "Placez l’arête concernée en position supérieure avant (UF). L’algorithme retourne la pièce centrale de 180° sans déplacer les ailes ni les centres."
      }
    ]
  },
  {
    section: 'REDUCTION_3X3',
    group: 'Étape 5 : Résoudre le cube réduit en 3×3',
    description:
      'Une fois les six centres construits et les douze arêtes assemblées, résolvez le 5×5 réduit comme un 3×3 (croix, F2L, OLL et PLL).',
    cases: [
      {
        id: 'prof_3x3_sune',
        name: 'Orientation finale (Sune)',
        category: 'Étape 3x3',
        alg: "R U R' U R U2 R'",
        view: 'top',
        maskMode: 'oll',
        yellowTop: true,
        description: 'Appliquez les algorithmes OLL et PLL habituels pour terminer la résolution.'
      }
    ]
  }
];

