---
title: "Cube Studio · Simulateur 3D, Smart Cube, Daily & Solveur"
date: 2026-12-22
description: "Plateforme 100 % client-side de speedcubing en 3D (2×2 à 5×5) : simulateurs virtuels, chronomètre façon csTimer, Smart Cube GAN Bluetooth (analyse CFOP, lookahead, croix optimale en Web Worker, replay 3D partageable, quiz OLL/PLL), 3 défis Daily déterministes, quiz 2-Sided PLL, solveur visuel 2×2–5×5 et guides d'algorithmes bilingues."
stack:
  - React
  - Three.js
  - Tailwind CSS
  - Zustand
  - React Router
  - Vite
  - Web Bluetooth
  - Web Workers
  - IndexedDB
  - i18next
  - Vitest
  - Playwright
category: Développement Web
featured: true
github: 'https://github.com/DimiZorgon/cube'
website: 'https://cube.noullez.com'
images:
  - '/images/projets/cube/home.png'
  - '/images/projets/cube/simulator-3x3.png'
  - '/images/projets/cube/timer-cstimer.png'
  - '/images/projets/cube/algos-cfop.png'
  - '/images/projets/cube/smart-cube.png'
  - '/images/projets/cube/cube_diagram.png'
---

## Contexte

Création d'une plateforme complète de speedcubing interactive en 3D dans le navigateur, 100 % client-side et pensée mobile-first. L'application réunit des simulateurs virtuels du 2×2 au 5×5, un chronomètre compatible csTimer, l'écosystème Smart Cube GAN en Web Bluetooth (entraînement, quiz OLL/PLL, analytics avancés et replays partageables), trois défis quotidiens déterministes, un solveur visuel multi-tailles (2×2 à 5×5) et des guides d'algorithmes interactifs en français et en anglais.

## Fonctionnalités Clés

- **Simulateurs Virtuels Multi-cubes (2×2 à 5×5)** : Mouvements simples, larges et tranches au clavier, boutons ou swipe tactile, mélanges random-state (`cubing.js`), gestion des centres et parités 4×4/5×5, chronomètre haute précision (`performance.now()`) et historique complet par taille (**HTM / STM**, TPS, pénalités +2/DNF, PB, mo3, ao5, ao12, export JSON/CSV).
- **Smart Cube GAN (Web Bluetooth)** : Hub dédié (Entraînement, Quiz OLL/PLL, Analyse) avec synchronisation 3D temps réel par gyroscope, guide de mélange pas à pas, inspection 15s, batterie et reconnexion par adresse MAC.
- **Analyse CFOP Avancée & Croix Optimale** : Découpage automatique Cross / F2L (4 paires, croix color-neutral sur les 6 faces) / OLL / PLL avec séparation **reconnaissance vs exécution** (lookahead), détection des coups annulés/redondants, pauses, rotations (x/y/z) et regrips, identification automatique des cas OLL/PLL avec statistiques par algorithme, et calcul exact de la **croix blanche optimale** en Web Worker avec lecteur 3D pas à pas.
- **Replay 3D Partageable** : Lecteur 3D isolé et réactif (play/pause, vitesses 0.25x à 2x, pas-à-pas, temps réel ou uniforme), timeline CFOP cliquable, reconstruction annotée copiable et partage direct par URL compressée.
- **Quiz OLL / PLL Smart-Cube & Quiz 2-Sided PLL** : Entraînement ciblé sur Smart Cube avec mélanges neutres Kociemba, chrono auto-start/auto-stop et filtres (maîtrisés, familles, 2-Look), complété par un quiz visuel **2-Sided PLL** (vue 3D caméra verrouillée 2 faces + U, modes QCM 4 choix et grille).
- **Défis Quotidiens Déterministes (Daily)** : 3 défis générés localement par date locale — *Daily Scramble* (Timer & Smart-Cube, suivi 1er essai vs meilleur temps), *Daily Cross* (Cube 3D & Smart-Cube + comparaison croix optimale) et *Daily Less Than X Moves* (mélange masqué de 3 à 6 coups) — avec calendrier mensuel, suivi des streaks et rafraîchissement automatique à minuit.
- **Solveur Visuel Multi-tailles (2×2 à 5×5)** : Saisie interactive des couleurs sur cube 3D ou patron 2D (centres fixes verrouillés sur 3×3/5×5), validation mathématique en temps réel (comptage, orientation/parité coins et arêtes, centres X/T, ailes chirales), résolution en Web Worker en mode **Court** (optimal 2×2, Kociemba 3×3, réduction + Kociemba 4×4/5×5) ou **Pédagogique** (Ortega, CFOP, réduction + CFOP avec parités OLL/PLL) et lecture 3D étape par étape.
- **Chronomètre (Mode csTimer)** : Maintien espace/tactile, moyennes élaguées (mo3, ao5, ao12, ao50, ao100), aperçu 2D du patron de mélange et export JSON compatible csTimer.
- **Sauvegarde Globale de Profil & Exports** : Export/import complet du profil en `.json` et `.json.gz` (CompressionStream) à fusion non destructive (solves Smart-Cube, stats CFOP, historique Daily, algos maîtrisés, sessions virtuelles et chrono, sans écraser les réglages locaux), plus exports CSV analytique et csTimer.
- **Guides d'Algorithmes & Internationalisation (FR / EN)** : Navigation par taille de cube (Simple 2×2–4×4, Ortega, CFOP 119 cas avec statistiques Smart-Cube intégrées, Yau, Professor 5×5, Blindfolded Speffz), démo 3D pas à pas et bascule bilingue dynamique.

## Défis Techniques

- **Solveurs Multi-tailles en Web Workers & WASM** : Validation des invariants algébriques du 2×2 au 5×5, réduction par commutateurs de centres et appariement d'ailes/tredges avec tables mémoïsées, intégration `cubing/search` (Kociemba) avec timeout/annulation et réutilisation du worker chaud (table BFS 331 776 états de la croix optimale).
- **Protocole Bluetooth GAN & Abonnement Exclusif** : Déchiffrement AES des trames Gen2/Gen3/Gen4 (mouvements multiples, gyroscope, facelets, batterie), gestion Windows BLE/GATT, horloge interne 32 bits et système d'abonnement exclusif évitant tout conflit entre l'entraînement libre et le quiz OLL/PLL.
- **Génération Déterministe & Zéro Allocation 3D** : Moteur Daily seeded (FNV-1a + Mulberry32) en Web Worker avec cache borné, quaternions Three.js pré-alloués dans `useFrame`, rendu `frameloop="demand"` sur les vues statiques et `Cubie` mémoïsé avec géométries/matériaux GPU partagés.
- **Moteur CFOP, Replay O(n) & Persistance Sécurisée** : Simulateur par facelets avec détection monotone des phases/paires F2L/cas OLL-PLL, décodage replay linéaire O(n), stockage hybride `IndexedDB` (`idb-keyval`) / `localStorage` avec hydratation dédupliquée, plafond de taille d'import (20 Mo) et protection contre la prototype pollution.
- **Architecture Modulaire, Fiabilité & SEO** : `ErrorBoundary` global, découpage en hooks métier réutilisables (`useSolverController`, `useShareSolve`, `useClipboardCopy`, `useMediaQuery`, `useTodayDateKey`) et helpers de store, code-splitting (*React.lazy*), pré-rendu SEO de 1 166 pages HTML + `sitemap.xml` / `llms.txt`, et qualité validée par *Oxlint* (0 warning), *Vitest* (52 suites, 193 tests) et *Playwright*.
