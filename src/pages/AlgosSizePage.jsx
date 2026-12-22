// src/pages/AlgosSizePage.jsx
// Méthodes disponibles pour une taille de cube (/algos/:size/)
import React from 'react';
import { Link, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import {
  GraduationHat,
  Sparkles,
  Tasks,
  Crown,
  Ghost,
  Grid,
  Gears,
  ChevronRight
} from '@getpapillon/papicons';
import { BackButton } from '../components/BackButton';
import { NotFoundPage } from './NotFoundPage';
import { PUZZLES, methodsForSize, paths } from '../routes/routeConfig';
import { useSeo } from '../routes/useSeo';

const METHOD_ICONS = {
  simple2x2: { Icon: GraduationHat, color: 'cyan' },
  ortega2x2: { Icon: Sparkles, color: 'amber' },
  simple3x3: { Icon: Tasks, color: 'emerald' },
  cfop3x3: { Icon: Crown, color: 'rose' },
  blind3x3: { Icon: Ghost, color: 'purple' },
  simple4x4: { Icon: Grid, color: 'cyan' },
  yau4x4: { Icon: Gears, color: 'amber' },
  professor5x5: { Icon: Grid, color: 'rose' }
};

export function AlgosSizePage() {
  const { size } = useParams();
  const { t } = useTranslation();
  const isValid = Boolean(size && PUZZLES.includes(size));
  useSeo(isValid ? `algos.${size}` : 'notFound');

  if (!isValid) return <NotFoundPage />;

  const methods = methodsForSize(size);

  return (
    <main className="main-menu-container">
      <BackButton to={paths.algos()} label={t('common.backAlgos')} className="menu-top-back-btn" />
      <div className="menu-header-block">
        <span className="menu-eyebrow">{t('app.algos.eyebrow')}</span>
        <h1 className="main-menu-title">{t(`app.algos.size.${size}.title`)}</h1>
        <p className="main-menu-subtitle">{t(`app.algos.size.${size}.description`)}</p>
      </div>

      <nav className="algo-methods-grid">
        {methods.map(method => {
          const meta = METHOD_ICONS[method.key] || { Icon: Grid, color: 'cyan' };
          const { Icon, color } = meta;
          return (
            <Link
              key={method.key}
              className="method-select-card"
              to={paths.method(method, method.defaultSection)}
            >
              <div className={`method-card-icon ${color}`}>
                <Icon size={26} />
              </div>
              <div className="method-card-body">
                <div className="method-card-tag">{t(`app.algos.${method.key}.tag`)}</div>
                <h2 className="method-card-title">{t(`app.algos.${method.key}.title`)}</h2>
                <p className="method-card-desc">{t(`app.algos.${method.key}.description`)}</p>
              </div>
              <ChevronRight size={20} className="method-card-arrow" />
            </Link>
          );
        })}
      </nav>
    </main>
  );
}
