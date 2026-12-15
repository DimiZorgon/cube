// src/data/simple4x4Data.js
export const SIMPLE_4X4_STEPS = [
  {
    id: 's4_step1_centers',
    title: 'Étape 1 : Construire les six centres',
    subtitle: 'Assembler les quatre pièces de chaque centre 2×2',
    explanation: [
      "1. Sur un 4×4, les centres ne sont pas fixes. Chaque centre est un bloc 2×2 composé de quatre pièces. Commencez par le centre blanc, puis construisez le centre jaune opposé.",
      "2. Assemblez les pièces centrales par paires : formez deux barres de même couleur, puis réunissez-les.",
      "3. Avec le blanc en bas et le jaune en haut, respectez l’ordre des couleurs latérales : rouge, vert, orange, bleu. Le rouge est opposé à l’orange, et le vert au bleu."
    ],
    cases: [
      {
        id: 's4_center_swap',
        name: 'Insérer une barre sans casser les autres centres',
        category: '4x4 Simple - Étape 1',
        alg: "Rw U2 Rw'",
        view: 'iso',
        maskMode: 'centers',
        yellowTop: true,
        description: "Monte la moitié droite avec la barre (Rw), fais demi-tour en haut (U2) pour échanger avec l'autre barre, et redescends (Rw')."
      },
      {
        id: 's4_center_last',
        name: 'Échanger 2 pièces entre le Haut et Devant',
        category: '4x4 Simple - Étape 1',
        alg: "Rw U Rw' U Rw U2 Rw'",
        view: 'iso',
        maskMode: 'centers',
        yellowTop: true,
        description: 'Variante de Sune avec un mouvement de tranche large (Rw), utilisée pour échanger des pièces centrales.'
      }
    ]
  },
  {
    id: 's4_step2_edges',
    title: 'Étape 2 : Apparier les arêtes',
    subtitle: 'Assembler les arêtes pour réduire le 4×4 à un 3×3',
    explanation: [
      "1. Cherche deux arêtes jumelles (qui ont les 2 mêmes couleurs, par exemple Blanc-Rouge) et place-les sur la face avant : l'une à gauche et l'autre à droite.",
      "2. Si les deux pièces sont sur la MÊME ligne horizontale, il faut d'abord en retourner une sur place avec la petite formule de retournement (`R U R' F R' F' R`).",
      "3. Une fois les pièces décalées (l’une en haut, l’autre en bas), tournez la tranche supérieure (`Uw'`) pour les apparier. Remplacez cette paire par une arête non résolue du haut (`R U R'`), puis rétablissez les centres (`Uw`)."
    ],
    cases: [
      {
        id: 's4_edge_pair_basic',
        name: 'Marier 2 arêtes (Glisser - Sortir - Revenir)',
        category: '4x4 Simple - Étape 2',
        alg: "Uw' (R U R') Uw",
        view: 'iso',
        maskMode: 'edges_4x4',
        yellowTop: true,
        description: "On glisse pour marier la paire (Uw'), on la monte au plafond en la remplaçant par une arête quelconque (R U R'), et on réaligne les centres (Uw)."
      },
      {
        id: 's4_edge_flip',
        name: 'Retourner l’arête de droite + Marier les 2 dernières',
        category: '4x4 Simple - Étape 2',
        alg: "Uw' (R U R' F R' F' R) Uw",
        view: 'iso',
        maskMode: 'edges_4x4',
        yellowTop: true,
        description: "Pour les 2 toutes dernières paires d'arêtes : mettez-les face à face sur la même ligne et lancez cette formule."
      }
    ]
  },
  {
    id: 's4_step3_3x3',
    title: 'Étape 3 : Résoudre le cube réduit',
    subtitle: 'Utiliser uniquement les faces extérieures (R, L, U, D, F, B)',
    explanation: [
      "Une fois les six centres assemblés et les douze arêtes appariées, le 4×4 est réduit à un 3×3.",
      "À partir de cette étape, ne tourne plus les tranches internes (Uw, Rw, etc.) indépendamment. Applique les étapes de résolution du 3×3 :\n• Croix blanche\n• Coins de la première couronne\n• Deuxième couronne\n• Croix jaune et dernière couche. Une parité peut apparaître, comme indiqué à l’étape 4."
    ],
    cases: [
      {
        id: 's4_3x3_belge',
        name: 'Insertion d’arête dans la deuxième couronne',
        category: '4x4 Simple - Étape 3',
        alg: "(U R U' R') (U' F' U F)",
        view: 'iso',
        maskMode: 'f2l_all',
        yellowTop: true,
        description: "Les deux pièces de l'arête voyagent ensemble comme une seule arête de 3x3."
      }
    ]
  },
  {
    id: 's4_step4_parity',
    title: 'Étape 4 : Traiter les cas de parité du 4×4',
    subtitle: 'Corriger l’arête jaune retournée (Parité OLL) ou les 2 arêtes inversées (Parité PLL)',
    explanation: [
      "Le 4×4 peut présenter des configurations de parité qui n’existent pas sur un 3×3 :",
      "• Parité OLL : lors de la formation de la croix jaune, une arête peut rester orientée à l’envers. Place-la devant toi et exécute l’algorithme de parité OLL.\n• Parité PLL : à la fin de la résolution, deux arêtes opposées ou deux coins peuvent rester à échanger. Exécute l’algorithme de parité PLL correspondant."
    ],
    cases: [
      {
        id: 's4_oll_parity',
        name: 'Parité OLL (Retourner 1 seule arête jaune)',
        category: '4x4 Simple - Étape 4',
        alg: "Rw U2 x Rw U2 Rw U2 Rw' U2 Lw U2 Rw' U2 Rw U2 Rw' U2 Rw'",
        view: 'top',
        maskMode: 'oll',
        yellowTop: true,
        description: 'Maintenez l’arête mal orientée à l’avant. L’algorithme alterne les demi-tours U2 avec les mouvements Rw et Lw.'
      },
      {
        id: 's4_pll_parity',
        name: 'Parité PLL (Échanger 2 arêtes opposées)',
        category: '4x4 Simple - Étape 4',
        alg: "2R2 U2 2R2 Uw2 2R2 Uw2",
        view: 'top',
        maskMode: 'full',
        yellowTop: true,
        description: "Échange les deux paires d'arêtes Avant et Arrière (2R2 = tourner uniquement la tranche interne droite 2 fois).",
        arrows: [{ from: [0, 1], to: [2, 1], bi: true }]
      }
    ]
  }
];
