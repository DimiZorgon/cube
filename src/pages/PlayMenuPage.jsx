// src/pages/PlayMenuPage.jsx
// Sous-menu PLAY (Timer, Smart-Cube, Virtual Simulation, Daily)
import React from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Clock, Calendar } from '@getpapillon/papicons';
import { BackButton } from '../components/BackButton';
import { DeferredMiniCube } from '../components/DeferredMiniCube';
import { paths } from '../routes/routeConfig';
import { useSeo } from '../routes/useSeo';

function BluetoothIcon({ size = 64, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="m7 7 10 10-5 5V2l5 5L7 17" />
    </svg>
  );
}

export function PlayMenuPage() {
  const { t } = useTranslation();
  useSeo('play');

  return (
    <main className="main-menu-container">
      <BackButton to={paths.home()} label={t('common.backHome')} className="menu-top-back-btn" />
      <div className="menu-header-block">
        <span className="menu-eyebrow">{t('app.play.eyebrow')}</span>
        <h1 className="main-menu-title">{t('app.play.title')}</h1>
        <p className="main-menu-subtitle">{t('app.play.description')}</p>
      </div>

      <nav className="main-menu-buttons">
        <Link className="menu-btn cube-select-card" to={paths.timer()}>
          <div className="mini-cube-container timer-menu-preview">
            <Clock size={76} />
          </div>
          <div className="menu-card-Meta">
            <span className="menu-card-title">{t('app.play.timer.title')}</span>
            <span className="menu-card-sub">{t('app.play.timer.description')}</span>
          </div>
        </Link>

        <Link className="menu-btn cube-select-card" to={paths.smartCube()}>
          <div className="mini-cube-container smart-cube-menu-preview">
            <BluetoothIcon size={64} />
          </div>
          <div className="menu-card-Meta">
            <span className="menu-card-title">{t('app.play.smartCube.title')}</span>
            <span className="menu-card-sub">{t('app.play.smartCube.description')}</span>
          </div>
        </Link>

        <Link className="menu-btn cube-select-card" to={paths.virtual()}>
          <DeferredMiniCube size={3} />
          <div className="menu-card-Meta">
            <span className="menu-card-title">{t('app.play.virtual.title', { defaultValue: 'Virtual Simulation' })}</span>
            <span className="menu-card-sub">{t('app.play.virtual.description', { defaultValue: 'Cubes virtuels 3D de 2×2 à 5×5' })}</span>
          </div>
        </Link>

        <Link className="menu-btn cube-select-card" to={paths.daily()}>
          <div className="mini-cube-container timer-menu-preview">
            <Calendar size={72} />
          </div>
          <div className="menu-card-Meta">
            <span className="menu-card-title">{t('app.play.daily.title', { defaultValue: 'Daily' })}</span>
            <span className="menu-card-sub">{t('app.play.daily.description', { defaultValue: '3 défis quotidiens déterministes' })}</span>
          </div>
        </Link>
      </nav>
    </main>
  );
}
