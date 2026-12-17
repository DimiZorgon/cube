// src/pages/NotFoundPage.jsx
import React from 'react';
import { useTranslation } from 'react-i18next';
import { BackButton } from '../components/BackButton';
import { paths } from '../routes/routeConfig';
import { useSeo } from '../routes/useSeo';

export function NotFoundPage() {
  const { t } = useTranslation();
  useSeo('notFound');

  return (
    <main className="main-menu-container">
      <BackButton to={paths.home()} label={t('notFound.home')} className="menu-top-back-btn" />
      <div className="menu-header-block">
        <span className="menu-eyebrow">{t('notFound.eyebrow')}</span>
        <h1 className="main-menu-title">{t('notFound.title')}</h1>
        <p className="main-menu-subtitle">{t('notFound.description')}</p>
      </div>
    </main>
  );
}

