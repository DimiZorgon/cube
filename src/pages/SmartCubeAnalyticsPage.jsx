// src/pages/SmartCubeAnalyticsPage.jsx
// Page dédiée Play > Smart-Cube > Analyse des données (/play/smart-cube/analytics/)
import React, { useEffect } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Play } from '@getpapillon/papicons';
import { BackButton } from '../components/BackButton';
import { SmartCubeAnalyticsPanel } from '../components/SmartCube/SmartCubeAnalyticsPanel';
import { useSmartCubeStore } from '../store/useSmartCubeStore';
import { paths } from '../routes/routeConfig';
import { useSeo } from '../routes/useSeo';

export function SmartCubeAnalyticsPage() {
  const { t } = useTranslation();
  useSeo('smartCubeAnalytics');

  const hydrateSolves = useSmartCubeStore(state => state.hydrateSolves);
  const persistenceError = useSmartCubeStore(state => state.persistenceError);

  useEffect(() => {
    void hydrateSolves();
  }, [hydrateSolves]);

  return (
    <div className="min-h-[100dvh] w-full max-w-full overflow-x-hidden bg-[#1b2023] text-[#f0f1ed] flex flex-col">
      <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-2 px-3 sm:px-6 min-h-14 py-2 bg-[#202629] border-b border-[#394144]">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <BackButton to={paths.smartCube()} label={t('smartCube.title')} compactOnMobile />
          <h1 className="text-sm sm:text-base font-extrabold text-white truncate">
            {t('smartCube.hub.analytics.title')}
          </h1>
        </div>
        <Link
          to={paths.smartCubeTraining()}
          className="min-h-10 sm:min-h-9 inline-flex items-center justify-center gap-1.5 px-3 rounded-lg bg-[#9eb5aa] hover:bg-[#b9c9bf] text-[#1b2023] text-xs font-bold transition-colors shrink-0"
        >
          <Play size={14} />
          <span>{t('smartCube.hub.training.title')}</span>
        </Link>
      </header>

      <main className="flex-1 w-full max-w-5xl min-w-0 mx-auto p-3 sm:p-5 flex flex-col gap-3">
        {persistenceError && (
          <div role="alert" className="rounded-lg border border-rose-700/60 bg-rose-950/50 px-3 py-2 text-xs text-rose-200">
            {t('smartCube.history.persistenceError')}
          </div>
        )}

        <SmartCubeAnalyticsPanel mode="page" />
      </main>
    </div>
  );
}

export default SmartCubeAnalyticsPage;
