// src/pages/VirtualMenuPage.jsx
// Sous-menu PLAY > VIRTUAL SIMULATION (2x2, 3x3, 4x4, 5x5)
import React from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { BackButton } from '../components/BackButton';
import { DeferredMiniCube } from '../components/DeferredMiniCube';
import { PUZZLES, paths } from '../routes/routeConfig';
import { useSeo } from '../routes/useSeo';

export function VirtualMenuPage() {
  const { t } = useTranslation();
  useSeo('virtual');

  return (
    <main className="main-menu-container">
      <BackButton to={paths.play()} label={t('app.play.smartCube.back')} className="menu-top-back-btn" />
      <div className="menu-header-block">
        <span className="menu-eyebrow">{t('app.virtual.eyebrow')}</span>
        <h1 className="main-menu-title">{t('app.virtual.title')}</h1>
        <p className="main-menu-subtitle">{t('app.virtual.description')}</p>
      </div>

      <nav className="main-menu-buttons">
        {PUZZLES.map(size => (
          <Link key={size} className="menu-btn cube-select-card" to={paths.game(size)}>
            <DeferredMiniCube size={Number(size[0])} />
            <div className="menu-card-Meta">
              <span className="menu-card-title">{t(`app.play.${size}.title`)}</span>
              <span className="menu-card-sub">{t(`app.play.${size}.description`)}</span>
            </div>
          </Link>
        ))}
      </nav>
    </main>
  );
}
