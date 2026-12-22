# TODO

## Refactoring & Architecture (Partie 3)

- [x] Découper `src/pages/SmartCubePage.jsx` (2296 lignes) en sous-composants et hooks.
- [x] Découper `src/store/useSmartCubeStore.js` (2065 lignes) en slices/modules distincts.
- [x] Extraire hooks métier réutilisables (share, timer, replay).
- [x] Ajouter un `ErrorBoundary` React global.
- [x] Afficher feedback d'erreur utilisateur si copie clipboard ou décodage replay échoue.
- [x] Agrandir les cibles tactiles mobiles (`min-h-11`), notamment bouton copie scramble dans `SmartCubeReplayPage.jsx`.
- [x] Remplacer `isMobile` statique dans `SolveReplayPlayer.jsx` par un hook `matchMedia` réactif.

## Optimisation, Qualité & Commentaires (Partie 4)

- [x] **Perf (critique)** : supprimer `moveTimings.slice(0, i + 1)` en boucle (O(n²)) dans `src/utils/smartCube/replayCodec.js:299`.
- [x] **Perf** : éviter le double chargement complet IndexedDB dans `src/pages/SmartCubeReplayPage.jsx:164-174`.
- [x] **Perf** : supprimer `JSON.stringify` / `JSON.parse` inutile dans `src/routes/useSeo.js:77-81`.
- [x] **Duplication** : supprimer les copies de `formatSolveTime` (`SmartCubePage.jsx:115`, `SmartCubeReplayPage.jsx:58`) et réutiliser `formatTimerValue` (`src/utils/timerUtils.js:4`).
- [x] **Duplication** : mutualiser `handleShare` / `handleShareSolve` et ne plus avaler les erreurs silencieusement.
- [x] **UI/Perf** : rendre `isMobile` réactif au redimensionnement dans `src/components/SmartCube/SolveReplayPlayer.jsx:231`.
- [x] **Lisibilité** : alléger `src/components/SmartCube/SolveReplayPlayer.jsx` (852 lignes).
- [x] **Commentaires** : documenter les `useEffect` complexes et la logique de synchronisation d'animation/état.
