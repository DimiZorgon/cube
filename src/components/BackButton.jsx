// src/components/BackButton.jsx
import React from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { ArrowLeft } from '@getpapillon/papicons';

export function BackButton({
  to = null,
  onClick = null,
  label = null,
  title = null,
  ariaLabel = null,
  compactOnMobile = false,
  className = ''
}) {
  const { t } = useTranslation();
  const resolvedLabel = label || t('common.back', 'Retour');
  const classes = [
    'app-back-btn',
    compactOnMobile ? 'app-back-btn--compact-mobile' : '',
    className
  ]
    .filter(Boolean)
    .join(' ');

  const content = (
    <>
      <ArrowLeft size={16} aria-hidden="true" />
      <span className="app-back-btn-label">{resolvedLabel}</span>
    </>
  );

  if (to) {
    return (
      <Link
        to={to}
        className={classes}
        title={title || resolvedLabel}
        aria-label={ariaLabel || resolvedLabel}
      >
        {content}
      </Link>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className={classes}
      title={title || resolvedLabel}
      aria-label={ariaLabel || resolvedLabel}
    >
      {content}
    </button>
  );
}
