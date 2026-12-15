import React, { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

export const MoveButton = ({ label, onMove }) => {
  const { t } = useTranslation();
  const timerRef = useRef(null);
  const longPressRef = useRef(false);
  const cancelledRef = useRef(false);
  const suppressPointerClickRef = useRef(false);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  const handlePointerDown = () => {
    suppressPointerClickRef.current = false;
    cancelledRef.current = false;
    longPressRef.current = false;
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      longPressRef.current = true;
      onMove(label.toLowerCase());
    }, 500);
  };

  const cancelPointer = () => {
    clearTimeout(timerRef.current);
    timerRef.current = null;
    cancelledRef.current = true;
    suppressPointerClickRef.current = false;
  };

  const handlePointerUp = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
      if (!cancelledRef.current) onMove(label);
    }
    suppressPointerClickRef.current = true;
  };

  return (
    <button
      className="move-btn"
      aria-label={t('move.ariaLabel', { label })}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerLeave={cancelPointer}
      onPointerCancel={cancelPointer}
      onClick={event => {
        if (event.detail === 0) {
          onMove(label);
          return;
        }
        if (suppressPointerClickRef.current) {
          suppressPointerClickRef.current = false;
          return;
        }
        if (longPressRef.current) {
          longPressRef.current = false;
          return;
        }
        if (!cancelledRef.current) onMove(label);
      }}
    >
      {label}
    </button>
  );
};
