// src/utils/solver/formatValidationError.js
// Formatage i18n des codes d'erreur renvoyés par validateCubeStickers.

export function formatValidationError(err, t) {
  const code = err?.code;
  const params = err?.params || {};
  switch (code) {
    case 'UNSUPPORTED_SIZE':
      return t('solver.error.generic', 'Taille de cube non prise en charge.');
    case 'INCOMPLETE':
      return t('solver.error.incomplete', {
        count: params.missing || 0,
        defaultValue: `Saisie incomplète : ${params.missing || 0} facette(s) non coloriée(s).`
      });
    case 'COLOR_COUNT': {
      const details = (params.wrongColors || [])
        .map(w => `${w.face}: ${w.count}/${w.expected}`)
        .join(', ');
      return t('solver.error.colorCount', {
        expected: params.expected,
        details,
        defaultValue: `Nombre de facettes incorrect (${params.expected} attendues par couleur) : ${details}.`
      });
    }
    case 'INVALID_FIXED_CENTERS':
      return t('solver.error.invalidFixedCenters', 'Centres fixes incohérents avec le schéma de couleurs.');
    case 'INVALID_CORNER':
      return t('solver.error.invalidCorner', {
        slot: params.slot || '',
        defaultValue: `Coin impossible détecté (${params.slot || ''}).`
      });
    case 'DUPLICATE_CORNER':
      return t('solver.error.duplicateCorner', {
        slot: params.slot || '',
        defaultValue: `Coin en double détecté (${params.slot || ''}).`
      });
    case 'CORNER_TWIST':
      return t('solver.error.cornerTwist', 'Parité d’orientation des coins invalide (un coin est vrillé).');
    case 'INVALID_EDGE':
      return t('solver.error.invalidEdge', {
        slot: params.slot || '',
        defaultValue: `Arête impossible détectée (${params.slot || ''}).`
      });
    case 'DUPLICATE_EDGE':
      return t('solver.error.duplicateEdge', {
        slot: params.slot || '',
        defaultValue: `Arête en double détectée (${params.slot || ''}).`
      });
    case 'EDGE_FLIP':
      return t('solver.error.edgeFlip', 'Parité d’orientation des arêtes invalide (une arête est retournée).');
    case 'PERM_PARITY':
      return t('solver.error.permParity', 'Parité de permutation invalide (coins/arêtes incohérents).');
    case 'INVALID_CENTERS':
      return t('solver.error.invalidCenters', 'Répartition des 24 centres 4×4 invalide (4 par couleur attendus).');
    case 'INVALID_X_CENTERS':
      return t('solver.error.invalidXCenters', 'Répartition des centres-X 5×5 invalide (4 par couleur attendus).');
    case 'INVALID_T_CENTERS':
      return t('solver.error.invalidTCenters', 'Répartition des centres-T 5×5 invalide (4 par couleur attendus).');
    case 'INVALID_WINGS':
      return t('solver.error.invalidWings', 'Ailes (arêtes latérales) incohérentes ou dupliquées.');
    default:
      return t('solver.error.generic', 'État du cube invalide.');
  }
}
