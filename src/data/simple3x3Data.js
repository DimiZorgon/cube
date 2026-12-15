// src/data/simple3x3Data.js
export const SIMPLE_3X3_STEPS = [
  {
    id: 'step1_cross',
    title: 'Étape 1 : Former la marguerite et la croix blanche',
    subtitle: 'Aligner les arêtes blanches avec les centres latéraux',
    explanation: [
      "1. Placez le centre jaune en haut. Repérez les quatre arêtes blanches et placez-les autour de ce centre pour former une marguerite.",
      "2. Pour insérer chaque arête dans la croix, alignez sa couleur latérale avec le centre correspondant, puis tournez cette face de 180° (F2).",
      "3. Répétez l’opération pour les quatre arêtes. La croix blanche doit être alignée avec les centres latéraux. Utilisez les cas ci-dessous si une arête est inversée ou bloquée sur le côté."
    ],
    cases: [
      {
        id: 's3_cross_flip',
        name: 'Réorienter une arête blanche',
        category: 'Étape 1 - Croix',
        alg: "F' U L' U'",
        view: 'iso',
        maskMode: 'cross',
        yellowTop: false,
        description: 'Utilisez ce cas si l’arête blanche est dans le bon emplacement, mais que son autocollant blanc est orienté vers l’avant.'
      },
      {
        id: 's3_cross_insert',
        name: 'Extraire une arête de la deuxième couronne',
        category: 'Étape 1 - Croix',
        alg: "U' R U",
        view: 'iso',
        maskMode: 'cross',
        yellowTop: false,
        description: 'Déplace vers le haut l’arête située à droite sans déplacer celles déjà insérées.'
      }
    ]
  },
  {
    id: 'step2_corners',
    title: 'Étape 2 : Insérer les quatre coins blancs',
    subtitle: 'Compléter la face blanche et aligner la première couronne',
    explanation: [
      "1. Placez la croix blanche en bas. Repérez sur la face supérieure un coin blanc et ses deux autres couleurs. Tournez U pour placer ce coin au-dessus de son emplacement, entre les centres correspondants.",
      "2. Observez l’orientation de l’autocollant blanc — à droite, à l’avant ou vers le haut — puis utilisez l’algorithme d’insertion correspondant :"
    ],
    cases: [
      {
        id: 's3_c1_right',
        name: 'Autocollant blanc orienté à droite',
        category: 'Étape 2 - 1ère Couronne',
        alg: "R U R'",
        view: 'iso',
        maskMode: 'first_layer',
        yellowTop: true,
        description: "Effectue R U R' pour insérer le coin dans son emplacement."
      },
      {
        id: 's3_c1_front',
        name: 'Autocollant blanc orienté vers l’avant',
        category: 'Étape 2 - 1ère Couronne',
        alg: "U R U' R'",
        view: 'iso',
        maskMode: 'first_layer',
        yellowTop: true,
        description: "Effectue U R U' R' pour insérer le coin dans son emplacement."
      },
      {
        id: 's3_c1_up',
        name: 'Autocollant blanc orienté vers le haut',
        category: 'Étape 2 - 1ère Couronne',
        alg: "(R U R' U') (R U R' U') (R U R' U')",
        view: 'iso',
        maskMode: 'first_layer',
        yellowTop: true,
        description: "Répète trois fois la séquence R U R' U'."
      }
    ]
  },
  {
    id: 'step3_belge',
    title: 'Étape 3 : Résoudre la deuxième couronne',
    subtitle: 'Insérer les quatre arêtes dans leurs emplacements',
    explanation: [
      "1. Gardez la face blanche en bas. Repérez sur la face supérieure une arête sans jaune. Tournez U jusqu’à aligner sa couleur avant avec le centre correspondant.",
      "2. Identifiez si la deuxième couleur doit rejoindre l’emplacement de droite ou de gauche. Exécutez l’algorithme correspondant pour insérer l’arête sans déplacer les pièces déjà résolues."
    ],
    cases: [
      {
        id: 's3_belge_droite',
        name: 'Insertion à droite',
        category: 'Étape 3 - 2ème Couronne',
        alg: "(U R U' R') (U' F' U F)",
        view: 'iso',
        maskMode: 'f2l_all',
        yellowTop: true,
        description: "Insère l’arête dans l’emplacement de droite."
      },
      {
        id: 's3_belge_gauche',
        name: 'Insertion à gauche',
        category: 'Étape 3 - 2ème Couronne',
        alg: "(U' L' U L) (U F U' F')",
        view: 'iso',
        maskMode: 'f2l_all',
        yellowTop: true,
        description: "Insère l’arête dans l’emplacement de gauche."
      }
    ]
  },
  {
    id: 'step4_yellow_cross',
    title: 'Étape 4 : Former la croix jaune',
    subtitle: 'Orienter les arêtes de la dernière couche',
    explanation: [
      "Observez uniquement les arêtes jaunes sur la face supérieure, sans tenir compte des coins. Le motif est un point, une forme en L ou une ligne.",
      "Utilisez l’algorithme F (R U R' U') F' :\n1. Tournez la face avant (F).\n2. Exécutez R U R' U'.\n3. Rétablissez la face avant (F').\n\n• Pour la forme en L, placez les arêtes orientées en haut et à gauche.\n• Pour la ligne, placez-la à l’horizontale."
    ],
    cases: [
      {
        id: 's3_yc_line',
        name: 'Depuis la ligne horizontale',
        category: 'Étape 4 - Croix Jaune',
        alg: "F (R U R' U') F'",
        view: 'top',
        maskMode: 'oll',
        yellowTop: true,
        description: 'Placez la ligne à l’horizontale, puis exécutez l’algorithme une fois.'
      },
      {
        id: 's3_yc_l',
        name: 'Depuis la forme en L',
        category: 'Étape 4 - Croix Jaune',
        alg: "F (R U R' U') (R U R' U') F'",
        view: 'top',
        maskMode: 'oll',
        yellowTop: true,
        description: 'Placez la forme en L en haut à gauche, puis exécutez l’algorithme deux fois.'
      },
      {
        id: 's3_yc_dot',
        name: 'Depuis le point',
        category: 'Étape 4 - Croix Jaune',
        alg: "F (R U R' U') F' f (R U R' U') f'",
        view: 'top',
        maskMode: 'oll',
        yellowTop: true,
        description: 'Depuis le point, exécutez l’algorithme deux fois : la première fois pour obtenir la forme en L, puis pour former la croix.'
      }
    ]
  },
  {
    id: 'step5_yellow_edges',
    title: 'Étape 5 : Permuter les arêtes jaunes',
    subtitle: 'Aligner chaque arête jaune avec son centre latéral',
    explanation: [
      "1. Tournez U pour aligner autant d’arêtes que possible avec leurs centres latéraux.",
      "2. Si les deux arêtes correctement alignées sont adjacentes, place-les à l’arrière et à droite. Si elles sont opposées, exécute une première fois l’algorithme depuis n’importe quelle position. Applique ensuite l’algorithme Sune pour permuter les arêtes."
    ],
    cases: [
      {
        id: 's3_chair',
        name: 'Sune avec ajustement final',
        category: 'Étape 5 - Arêtes Jaunes',
        alg: "(R U R' U) (R U2 R') U",
        view: 'top',
        maskMode: 'full',
        yellowTop: true,
        description: 'Permute les deux arêtes avant et gauche sans déplacer celles de l’arrière et de droite.'
      }
    ]
  },
  {
    id: 'step6_yellow_corners_pos',
    title: 'Étape 6 : Positionner les coins jaunes',
    subtitle: 'Placer les coins avant de les orienter',
    explanation: [
      "1. Un coin est correctement placé si ses trois couleurs correspondent aux faces adjacentes, même si son autocollant jaune n’est pas orienté vers le haut.",
      "2. Si un coin est correctement placé, maintenez-le à l’avant droite. Sinon, exécutez l’algorithme une fois depuis n’importe quelle position, puis recommencez avec le coin correctement placé à l’avant droite."
    ],
    cases: [
      {
        id: 's3_friends',
        name: 'Niklas',
        category: 'Étape 6 - Placer les Coins',
        alg: "U R U' L' U R' U' L",
        view: 'top',
        maskMode: 'full',
        yellowTop: true,
        description: 'Fait tourner 3 coins entre eux tout en gardant le coin avant-droit immobile.'
      }
    ]
  },
  {
    id: 'step7_yellow_corners_orient',
    title: 'Étape 7 : Orienter les derniers coins',
    subtitle: 'Terminer la résolution du cube',
    explanation: [
      "Tous les coins sont correctement placés. Orientez-les sur place afin de diriger les autocollants jaunes vers le haut.",
      "Place les deux coins à orienter à droite, puis exécute l’algorithme en deux parties :\n• (R U2 R' U' R U' R')\n• (L' U2 L U L' U L)."
    ],
    cases: [
      {
        id: 's3_double_chair',
        name: 'Orientation des deux derniers coins',
        category: 'Étape 7 - Orienter les Coins',
        alg: "(R U2 R' U' R U' R') (L' U2 L U L' U L)",
        view: 'iso',
        maskMode: 'full',
        yellowTop: true,
        description: 'Oriente les deux coins de droite sans déplacer les autres pièces.'
      }
    ]
  }
];