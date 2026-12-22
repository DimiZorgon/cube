// src/components/ScrambleNetPreview.jsx
// Aperçu 2D du cube 3x3 (blanc U en haut, vert F devant) basé sur CubeStateSimulator.
import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { CubeStateSimulator, SOLVED_FACELETS } from '../utils/cubeMath';
import { COLOR_PRESETS, useSettingsStore } from '../store/useSettingsStore';

const FACE_LAYOUT = [
  { id: 'U', offset: 0, row: 0, col: 1 },
  { id: 'L', offset: 36, row: 1, col: 0 },
  { id: 'F', offset: 18, row: 1, col: 1 },
  { id: 'R', offset: 9, row: 1, col: 2 },
  { id: 'B', offset: 45, row: 1, col: 3 },
  { id: 'D', offset: 27, row: 2, col: 1 }
];

export function ScrambleNetPreview({
  scramble = '',
  facelets = null,
  cellSize = 14,
  className = '',
  ariaLabel = null
}) {
  const { t } = useTranslation();
  const colors = useSettingsStore(state => state.colors);

  const resolvedFacelets = useMemo(() => {
    if (typeof facelets === 'string' && facelets.length === 54) {
      return facelets;
    }
    const sim = new CubeStateSimulator(SOLVED_FACELETS);
    if (scramble) {
      sim.applyMoves(scramble);
    }
    return sim.getFaceletString();
  }, [scramble, facelets]);

  const colorMap = useMemo(() => {
    const palette = colors || COLOR_PRESETS.wca;
    return {
      U: palette.up || COLOR_PRESETS.wca.up,
      R: palette.right || COLOR_PRESETS.wca.right,
      F: palette.front || COLOR_PRESETS.wca.front,
      D: palette.down || COLOR_PRESETS.wca.down,
      L: palette.left || COLOR_PRESETS.wca.left,
      B: palette.back || COLOR_PRESETS.wca.back
    };
  }, [colors]);

  const facePx = 3 * cellSize;
  const gap = 4;
  const pad = 6;
  const width = 4 * facePx + 3 * gap + pad * 2;
  const height = 3 * facePx + 2 * gap + pad * 2;

  return (
    <div
      className={`daily-scramble-net inline-flex items-center justify-center rounded-xl bg-[#1b2023] border border-[#394144] p-2 ${className}`.trim()}
    >
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={ariaLabel || t('app.daily.scramble.netPreview', 'Aperçu 2D du mélange 3×3')}
      >
        {FACE_LAYOUT.map(({ id, offset, row, col }) => {
          const fx = pad + col * (facePx + gap);
          const fy = pad + row * (facePx + gap);
          return (
            <g key={id} transform={`translate(${fx}, ${fy})`}>
              {Array.from({ length: 9 }, (_, i) => {
                const r = Math.floor(i / 3);
                const c = i % 3;
                const ch = resolvedFacelets[offset + i];
                const fill = colorMap[ch] || '#525866';
                return (
                  <rect
                    key={i}
                    x={c * cellSize}
                    y={r * cellSize}
                    width={cellSize}
                    height={cellSize}
                    fill={fill}
                    stroke="#1b2023"
                    strokeWidth="1.4"
                    rx="2"
                  />
                );
              })}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export default ScrambleNetPreview;
