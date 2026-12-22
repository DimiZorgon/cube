// src/hooks/useShareSolve.js
// Hook mutualisé de partage d'un lien replay Smart-Cube avec feedback d'erreur utilisateur.
import { useState, useRef, useEffect, useCallback } from 'react';
import { buildReplayShareUrl } from '../utils/smartCube/replayCodec';

export function useShareSolve(language, resetMs = 2000) {
  const [sharedId, setSharedId] = useState(null);
  const [shareError, setShareError] = useState(null);
  const timerRef = useRef(null);

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  const shareSolve = useCallback(async (solve, errorMsg = 'Impossible de copier le lien de partage.') => {
    if (!solve) return false;
    if (timerRef.current) clearTimeout(timerRef.current);
    setShareError(null);

    try {
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const shareUrl = await buildReplayShareUrl(solve, origin, language);
      if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
        throw new Error(errorMsg);
      }
      await navigator.clipboard.writeText(shareUrl);
      const id = solve.id || 'shared';
      setSharedId(id);
      timerRef.current = setTimeout(() => setSharedId(null), resetMs);
      return true;
    } catch (err) {
      setSharedId(null);
      setShareError(err?.message || errorMsg);
      timerRef.current = setTimeout(() => setShareError(null), 3500);
      return false;
    }
  }, [language, resetMs]);

  return { sharedId, shareError, shareSolve };
}
