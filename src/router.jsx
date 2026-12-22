// src/router.jsx
// Table de routage. Les chemins sont relatifs au basename de langue ('' pour FR, '/en' pour EN).
import React from 'react';
import { createBrowserRouter, Navigate } from 'react-router';
import { RootLayout } from './pages/RootLayout';
import { HomePage } from './pages/HomePage';
import { PlayMenuPage } from './pages/PlayMenuPage';
import { SmartCubeMenuPage } from './pages/SmartCubeMenuPage';
import { VirtualMenuPage } from './pages/VirtualMenuPage';
import { DailyMenuPage } from './pages/DailyMenuPage';
import { AlgosMenuPage } from './pages/AlgosMenuPage';
import { AlgosSizePage } from './pages/AlgosSizePage';
import { NotFoundPage } from './pages/NotFoundPage';
import { GameRoute } from './pages/GameRoute';
import { LegacyGameRedirect } from './pages/LegacyGameRedirect';
import { MethodRoute } from './pages/MethodRoute';
import { TimerRoute, SettingsRoute } from './pages/ToolRoutes';
import {
  TrainingRoute,
  SmartCubePage,
  SmartCubeQuizPage,
  SmartCubeAnalyticsPage,
  TwoSidedPllQuizPage,
  SmartCubeReplayPage,
  SmartCubeAlgoTestPage,
  DailyChallengePage,
  SolverPage
} from './pages/lazyViews';
import { basenameFor, detectLang, paths } from './routes/routeConfig';

export const routes = [
  {
    element: <RootLayout />,
    errorElement: <NotFoundPage />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'play', element: <PlayMenuPage /> },
      { path: 'play/timer', element: <TimerRoute /> },
      { path: 'play/smart-cube', element: <SmartCubeMenuPage /> },
      { path: 'play/smart-cube/training', element: <SmartCubePage /> },
      { path: 'play/smart-cube/quiz', element: <SmartCubeQuizPage /> },
      { path: 'play/smart-cube/analytics', element: <SmartCubeAnalyticsPage /> },
      { path: 'play/virtual', element: <VirtualMenuPage /> },
      { path: 'play/virtual/:size', element: <GameRoute /> },
      { path: 'play/daily', element: <DailyMenuPage /> },
      { path: 'play/daily/:mode', element: <DailyChallengePage /> },
      { path: 'play/:size', element: <LegacyGameRedirect /> },
      { path: 'timer', element: <Navigate to={paths.timer()} replace /> },
      { path: 'solver', element: <SolverPage /> },
      { path: 'settings', element: <SettingsRoute /> },
      { path: 'algos', element: <AlgosMenuPage /> },
      { path: 'algos/:size', element: <AlgosSizePage /> },
      { path: 'algos/:size/:method', element: <MethodRoute /> },
      { path: 'algos/3x3/cfop/2-sided-pll', element: <TwoSidedPllQuizPage /> },
      { path: 'algos/:size/:method/:section', element: <MethodRoute /> },
      { path: 'algos/:size/:method/test/:caseId', element: <TrainingRoute /> },
      { path: 'smart-cube/algo/:caseId', element: <SmartCubeAlgoTestPage /> },
      { path: 'play/smart-cube/algo/:caseId', element: <SmartCubeAlgoTestPage /> },
      { path: 'smart-cube/replay', element: <SmartCubeReplayPage /> },
      { path: 'smart-cube/replay/:solveNum', element: <SmartCubeReplayPage /> },
      { path: '*', element: <NotFoundPage /> }
    ]
  }
];

export function createAppRouter() {
  const lang = detectLang(window.location.pathname);
  return createBrowserRouter(routes, { basename: basenameFor(lang) });
}
