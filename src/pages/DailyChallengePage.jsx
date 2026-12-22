// src/pages/DailyChallengePage.jsx
// Écran d'un défi Daily (/play/daily/:mode) : scramble, cross ou fewest.
import React, { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { BackButton } from '../components/BackButton';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { NotFoundPage } from './NotFoundPage';
import { DailyScrambleView } from '../components/Daily/DailyScrambleView';
import { DailyCrossView } from '../components/Daily/DailyCrossView';
import { DailyFewestView } from '../components/Daily/DailyFewestView';
import { formatLocalDateKey } from '../utils/daily/dailyDate';
import { generateDailyModeInWorker } from '../utils/daily/dailyChallengeClient';
import { useDailyHistoryStore } from '../store/useDailyHistoryStore';
import { DAILY_MODES, paths } from '../routes/routeConfig';
import { useSeo } from '../routes/useSeo';
import '../styles/daily.css';

export function DailyChallengePage() {
  const { mode } = useParams();
  const { t } = useTranslation();
  const isValid = Boolean(mode && DAILY_MODES.includes(mode));
  useSeo(isValid ? `daily.${mode}` : 'notFound');

  const todayKey = useMemo(() => formatLocalDateKey(), []);
  const historyByDate = useDailyHistoryStore(state => state.historyByDate);
  const isHydrated = useDailyHistoryStore(state => state.isHydrated);
  const hydrate = useDailyHistoryStore(state => state.hydrate);

  const [challenge, setChallenge] = useState(null);
  const [isLoading, setIsLoading] = useState(isValid);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!isHydrated) {
      void hydrate();
    }
  }, [isHydrated, hydrate]);

  useEffect(() => {
    if (!isValid) return undefined;
    let cancelled = false;
    setIsLoading(true);
    setError(null);
    setChallenge(null);

    generateDailyModeInWorker(todayKey, mode)
      .then((res) => {
        if (cancelled) return;
        setChallenge(res);
        setIsLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err : new Error(String(err || 'Error')));
        setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isValid, todayKey, mode]);

  if (!isValid) return <NotFoundPage />;

  const dayRecord = historyByDate?.[todayKey] || null;
  const viewProps = {
    dateKey: todayKey,
    challenge,
    isLoading,
    error,
    dayRecord
  };

  return (
    <main className="daily-challenge-page">
      <BackButton to={paths.daily()} label={t('app.daily.back')} className="menu-top-back-btn" />
      <LanguageSwitcher className="menu-language-switcher" />

      <div className="daily-page-inner">
        <header className="daily-page-header">
          <span className="menu-eyebrow">{`${t(`app.daily.${mode}.tag`)} · ${todayKey}`}</span>
          <h1 className="main-menu-title">{t(`app.daily.${mode}.title`)}</h1>
          <p className="main-menu-subtitle">{t(`app.daily.${mode}.description`)}</p>
        </header>

        {mode === 'scramble' && <DailyScrambleView {...viewProps} />}
        {mode === 'cross' && <DailyCrossView {...viewProps} />}
        {mode === 'fewest' && <DailyFewestView {...viewProps} />}
      </div>
    </main>
  );
}

export default DailyChallengePage;
