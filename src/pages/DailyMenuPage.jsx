// src/pages/DailyMenuPage.jsx
// Sous-menu PLAY > DAILY : 3 défis quotidiens déterministes + calendrier/streak local.
import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Check, ChevronRight, Clock, Grid, Sparkles } from '@getpapillon/papicons';
import { BackButton } from '../components/BackButton';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { DailyCalendarPanel } from '../components/Daily/DailyCalendarPanel';
import { formatLocalDateKey } from '../utils/daily/dailyDate';
import { generateDailyChallengesInWorker } from '../utils/daily/dailyChallengeClient';
import { isDailyModeCompleted } from '../utils/daily/dailyStreak';
import { useDailyHistoryStore } from '../store/useDailyHistoryStore';
import { formatTimerValue } from '../utils/timerUtils';
import { paths } from '../routes/routeConfig';
import { useSeo } from '../routes/useSeo';
import '../styles/daily.css';

const DAILY_CARDS = [
  { mode: 'scramble', Icon: Clock },
  { mode: 'cross', Icon: Grid },
  { mode: 'fewest', Icon: Sparkles }
];

function formatBestScrambleText(scrambleRecord) {
  const best = scrambleRecord?.bestAttempt;
  if (!best) return null;
  const penalty = best.penalty === 'dnf' ? 'DNF' : best.penalty === '+2' ? '+2' : null;
  return formatTimerValue(best.timeMs, penalty);
}

export function DailyMenuPage() {
  const { t } = useTranslation();
  useSeo('daily');

  const todayKey = useMemo(() => formatLocalDateKey(), []);
  const historyByDate = useDailyHistoryStore(state => state.historyByDate);
  const isHydrated = useDailyHistoryStore(state => state.isHydrated);
  const hydrate = useDailyHistoryStore(state => state.hydrate);

  const [challenges, setChallenges] = useState(null);
  const [challengesLoading, setChallengesLoading] = useState(true);

  useEffect(() => {
    if (!isHydrated) {
      void hydrate();
    }
  }, [isHydrated, hydrate]);

  useEffect(() => {
    let cancelled = false;
    setChallengesLoading(true);
    generateDailyChallengesInWorker(todayKey)
      .then((res) => {
        if (cancelled) return;
        setChallenges(res);
        setChallengesLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setChallengesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [todayKey]);

  const todayRecord = historyByDate?.[todayKey] || null;

  return (
    <main className="daily-menu-page">
      <BackButton to={paths.play()} label={t('app.play.smartCube.back')} className="menu-top-back-btn" />
      <LanguageSwitcher className="menu-language-switcher" />

      <div className="daily-page-inner">
        <header className="daily-page-header">
          <span className="menu-eyebrow">{`${t('app.daily.eyebrow')} · ${todayKey}`}</span>
          <h1 className="main-menu-title">{t('app.daily.title')}</h1>
          <p className="main-menu-subtitle">{t('app.daily.description')}</p>
        </header>

        <div className="daily-menu-layout">
          <section className="daily-cards-column" aria-label={t('app.daily.menu.challengesHeading', 'Défis du jour')}>
            <h2 className="daily-section-label">
              {t('app.daily.menu.challengesHeading', 'Défis du jour')}
            </h2>

            <nav className="daily-cards-column">
              {DAILY_CARDS.map(({ mode, Icon }) => {
                const completed = isDailyModeCompleted(todayRecord, mode);

                let liveMeta = null;
                if (mode === 'scramble' && challenges?.scramble?.moveCount) {
                  liveMeta = t('app.daily.menu.scrambleMeta', {
                    count: challenges.scramble.moveCount,
                    defaultValue: `${challenges.scramble.moveCount} coups`
                  });
                } else if (mode === 'cross' && challenges?.cross?.optimalCross?.moveCount !== undefined) {
                  liveMeta = t('app.daily.menu.crossMeta', {
                    count: challenges.cross.optimalCross.moveCount,
                    defaultValue: `Optimale ${challenges.cross.optimalCross.moveCount} HTM`
                  });
                } else if (mode === 'fewest' && typeof challenges?.fewest?.targetMoves === 'number') {
                  liveMeta = t('app.daily.menu.targetMeta', {
                    target: challenges.fewest.targetMoves,
                    defaultValue: `Objectif ≤ ${challenges.fewest.targetMoves} HTM`
                  });
                } else if (challengesLoading) {
                  liveMeta = '…';
                }

                let resultMeta = null;
                if (mode === 'scramble' && todayRecord?.scramble?.attemptsCount > 0) {
                  const formatted = formatBestScrambleText(todayRecord.scramble);
                  if (formatted) {
                    resultMeta = `${t('app.daily.scramble.bestAttempt', 'Meilleur essai')}: ${formatted}`;
                  }
                } else if (
                  mode === 'cross' &&
                  todayRecord?.cross?.bestMoveCount !== null &&
                  todayRecord?.cross?.bestMoveCount !== undefined
                ) {
                  resultMeta = `${todayRecord.cross.bestMoveCount} HTM · ${formatTimerValue(todayRecord.cross.bestTimeMs)}`;
                } else if (mode === 'fewest' && todayRecord?.fewest) {
                  const target = todayRecord.fewest.targetMoves;
                  const best = todayRecord.fewest.bestMoveCount;
                  resultMeta = todayRecord.fewest.solved
                    ? `${t('app.daily.menu.solvedBadge', 'Réussi')} (${best} / ≤${target})`
                    : `${best ?? '--'} / ≤${target} HTM`;
                }

                return (
                  <Link
                    key={mode}
                    to={paths.dailyMode(mode)}
                    data-daily-mode={mode}
                    data-completed={completed ? 'true' : 'false'}
                    className={`daily-mode-card ${completed ? 'daily-mode-card--completed' : ''}`}
                  >
                    <div className="daily-mode-card-icon">
                      <Icon size={24} />
                    </div>
                    <div className="daily-mode-card-body">
                      <div className="daily-mode-card-top">
                        <span className="daily-mode-card-tag">{t(`app.daily.${mode}.tag`)}</span>
                        <span className={`daily-status-pill ${completed ? 'daily-status-pill--done' : ''}`}>
                          {completed && <Check size={11} />}
                          <span>
                            {completed
                              ? t('app.daily.status.completed', 'Validé')
                              : t('app.daily.status.pending', 'À faire')}
                          </span>
                        </span>
                      </div>
                      <h3 className="daily-mode-card-title">{t(`app.daily.${mode}.title`)}</h3>
                      <p className="daily-mode-card-desc">{t(`app.daily.${mode}.description`)}</p>
                      {(liveMeta || resultMeta) && (
                        <div className="daily-mode-card-meta">
                          {liveMeta && <span className="daily-meta-pill">{liveMeta}</span>}
                          {resultMeta && (
                            <span className={`daily-meta-pill ${completed ? 'daily-meta-pill--done' : ''}`}>
                              {resultMeta}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                    <ChevronRight size={20} className="method-card-arrow" />
                  </Link>
                );
              })}
            </nav>
          </section>

          <DailyCalendarPanel
            historyByDate={historyByDate}
            todayKey={todayKey}
          />
        </div>
      </div>
    </main>
  );
}

export default DailyMenuPage;
