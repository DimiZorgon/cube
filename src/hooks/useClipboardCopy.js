// src/hooks/useClipboardCopy.js
// Hook de copie presse-papiers avec nettoyage de timer et feedback d'erreur visible.
import { useState, useRef, useEffect, useCallback } from 'react';

export function useClipboardCopy(resetMs = 1800) {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState(null);
  const timerRef = useRef(null);

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  const copy = useCallback(async (text, errorMsg = 'Impossible de copier dans le presse-papiers.') => {
    if (!text) return false;
    if (timerRef.current) clearTimeout(timerRef.current);
    setError(null);

    try {
      if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
        throw new Error(errorMsg);
      }
      await navigator.clipboard.writeText(text);
      setCopied(true);
      timerRef.current = setTimeout(() => setCopied(false), resetMs);
      return true;
    } catch (err) {
      setCopied(false);
      setError(err?.message || errorMsg);
      timerRef.current = setTimeout(() => setError(null), 3500);
      return false;
    }
  }, [resetMs]);

  return { copied, error, copy };
}
