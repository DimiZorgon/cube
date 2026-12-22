// src/hooks/useTodayDateKey.js
// Clé de date locale YYYY-MM-DD réactive au passage de minuit et au retour d'onglet.
import { useState, useEffect } from 'react';
import { formatLocalDateKey } from '../utils/daily/dailyDate';

export function useTodayDateKey() {
  const [todayKey, setTodayKey] = useState(() => formatLocalDateKey());

  useEffect(() => {
    let timerId = null;

    const scheduleNextMidnight = () => {
      const now = new Date();
      const nextMidnight = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
        0,
        0,
        1
      );
      const delayMs = Math.max(1000, nextMidnight.getTime() - now.getTime());
      timerId = setTimeout(() => {
        setTodayKey(formatLocalDateKey());
        scheduleNextMidnight();
      }, delayMs);
    };

    const syncIfChanged = () => {
      const current = formatLocalDateKey();
      setTodayKey((prev) => (prev === current ? prev : current));
    };

    scheduleNextMidnight();

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', syncIfChanged);
    }

    return () => {
      if (timerId) clearTimeout(timerId);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', syncIfChanged);
      }
    };
  }, []);

  return todayKey;
}
