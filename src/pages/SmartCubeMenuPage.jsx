// src/pages/SmartCubeMenuPage.jsx
// Sous-menu PLAY > SMART-CUBE (Entraînement / Analyse des données)
import React from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Play, Clock, Sparkles } from '@getpapillon/papicons';
import { BackButton } from '../components/BackButton';
import { paths } from '../routes/routeConfig';
import { useSeo } from '../routes/useSeo';

export function SmartCubeMenuPage() {
  const { t } = useTranslation();
  useSeo('smartCube');

  return (
    <main className="main-menu-container">
      <BackButton to={paths.play()} label={t('app.play.smartCube.back')} className="menu-top-back-btn" />
      <div className="menu-header-block">
        <span className="menu-eyebrow">{t('smartCube.eyebrow')}</span>
        <h1 className="main-menu-title">{t('smartCube.title')}</h1>
        <p className="main-menu-subtitle">{t('smartCube.hub.description')}</p>
      </div>

      <nav className="main-menu-buttons">
        <Link className="menu-btn primary-pole-card" to={paths.smartCubeTraining()}>
          <div className="pole-preview-wrapper algo-hub-graphic">
            <Play size={68} />
          </div>
          <div className="pole-card-footer">
            <div className="pole-icon-badge">
              <Play size={24} />
            </div>
            <div className="menu-card-Meta">
              <span className="menu-card-title">{t('smartCube.hub.training.title')}</span>
              <span className="menu-card-sub">{t('smartCube.hub.training.description')}</span>
            </div>
          </div>
        </Link>

        <Link className="menu-btn primary-pole-card" to={paths.smartCubeQuiz()}>
          <div className="pole-preview-wrapper algo-hub-graphic">
            <Sparkles size={68} />
          </div>
          <div className="pole-card-footer">
            <div className="pole-icon-badge accent">
              <Sparkles size={24} />
            </div>
            <div className="menu-card-Meta">
              <span className="menu-card-title">{t('smartCube.hub.quiz.title')}</span>
              <span className="menu-card-sub">{t('smartCube.hub.quiz.description')}</span>
            </div>
          </div>
        </Link>

        <Link className="menu-btn primary-pole-card" to={paths.smartCubeAnalytics()}>
          <div className="pole-preview-wrapper algo-hub-graphic">
            <Clock size={68} />
          </div>
          <div className="pole-card-footer">
            <div className="pole-icon-badge accent">
              <Clock size={24} />
            </div>
            <div className="menu-card-Meta">
              <span className="menu-card-title">{t('smartCube.hub.analytics.title')}</span>
              <span className="menu-card-sub">{t('smartCube.hub.analytics.description')}</span>
            </div>
          </div>
        </Link>
      </nav>
    </main>
  );
}
