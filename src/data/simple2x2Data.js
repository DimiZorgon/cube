// src/data/simple2x2Data.js
export const SIMPLE_2X2_STEPS = [
  {
    id: 's2_step1',
    title: 'Étape 1 : Construire la face blanche',
    subtitle: 'Construire le premier étage blanc en alignant les couleurs des côtés',
    explanation: [
      "Le 2×2 se compose de huit coins. Choisissez un coin blanc et placez-le en bas, à l’avant gauche. Repérez sa couleur latérale : le coin adjacent doit présenter cette couleur et le blanc.",
      "Placez le coin blanc à insérer juste au-dessus de son emplacement, à l’avant droite, puis observez l’orientation de son autocollant blanc :"
    ],
    cases: [
      {
        id: 's2_c1_right',
        name: 'Autocollant blanc orienté à droite',
        category: '2x2 Simple - Étape 1',
        alg: "R U R'",
        view: 'iso',
        maskMode: 'first_layer',
        yellowTop: true,
        description: "Effectue R U R' pour insérer le coin dans son emplacement."
      },
      {
        id: 's2_c1_front',
        name: 'Autocollant blanc orienté vers l’avant',
        category: '2x2 Simple - Étape 1',
        alg: "U R U' R'",
        view: 'iso',
        maskMode: 'first_layer',
        yellowTop: true,
        description: "Effectue U R U' R' pour insérer le coin dans son emplacement."
      },
      {
        id: 's2_c1_up',
        name: 'Autocollant blanc orienté vers le haut',
        category: '2x2 Simple - Étape 1',
        alg: "(R U R' U') (R U R' U') (R U R' U')",
        view: 'iso',
        maskMode: 'first_layer',
        yellowTop: true,
        description: "Répète trois fois la séquence R U R' U'."
      }
    ]
  },
  {
    id: 's2_step2',
    title: 'Étape 2 : Orienter les coins jaunes',
    subtitle: 'Mettre toutes les facettes jaunes vers le haut avec une seule formule',
    explanation: [
      "L’algorithme Sune (R U R' U R U2 R') permet d’orienter les coins jaunes vers le haut.",
      "Positionnez le cube avant d’exécuter l’algorithme :\n• Si un seul coin jaune est orienté vers le haut, placez-le à l’avant gauche.\n• Si aucun coin jaune n’est orienté vers le haut, tournez la face supérieure pour placer un autocollant jaune sur le côté gauche.\n• Si deux coins jaunes sont orientés vers le haut, tournez la face supérieure pour placer un autocollant jaune à l’avant gauche."
    ],
    cases: [
      {
        id: 's2_sune',
        name: 'Sune',
        category: '2x2 Simple - Étape 2',
        alg: "(R U R' U) (R U2 R')",
        view: 'top',
        maskMode: 'oll',
        yellowTop: true,
        description: 'Oriente les coins de la dernière couche.'
      }
    ]
  },
  {
    id: 's2_step3',
    title: 'Étape 3 : Permuter les derniers coins',
    subtitle: 'Échanger les 2 derniers coins pour résoudre le cube',
    explanation: [
      "1. Tournez la face supérieure pour aligner autant de couleurs latérales que possible. Repérez deux coins adjacents présentant la même couleur sur leur côté.",
      "2. Placez cette paire à gauche, puis exécutez l’algorithme pour permuter les deux coins de droite. Si aucune paire n’est alignée, exécutez d’abord l’algorithme une fois."
    ],
    cases: [
      {
        id: 's2_niklas_swap',
        name: 'Échange des 2 coins de droite',
        category: '2x2 Simple - Étape 3',
        alg: "(R U R' U') (R' F R2 U') R' U' (R U R' F')",
        view: 'top',
        maskMode: 'full',
        yellowTop: true,
        description: 'Garde la barre résolue à gauche et échange les deux coins de droite.',
        arrows: [{ from: [0, 1], to: [1, 1], bi: true }]
      }
    ]
  }
];