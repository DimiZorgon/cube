// src/components/Solver/SolverNet2D.jsx
// Patron 2D déplié cliquable pour peindre facilement 2x2..5x5 (complément tactile mobile/4x4/5x5).
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Lock } from '@getpapillon/papicons';
import { useSettingsStore } from '../../store/useSettingsStore';
import {
  FACES,
  stickerIndex,
  faceCodeToHex,
  isFixedCenterIndex
} from '../../utils/solver/cubeStateNxN';

const FACE_LAYOUT = Object.freeze([
  { face: 'U', fi: 0, gridCol: 2, gridRow: 1 },
  { face: 'L', fi: 4, gridCol: 1, gridRow: 2 },
  { face: 'F', fi: 2, gridCol: 2, gridRow: 2 },
  { face: 'R', fi: 1, gridCol: 3, gridRow: 2 },
  { face: 'B', fi: 5, gridCol: 4, gridRow: 2 },
  { face: 'D', fi: 3, gridCol: 2, gridRow: 3 }
]);

export function SolverNet2D({ size, stickers, onPaintSticker }) {
  const { t } = useTranslation();
  const customColors = useSettingsStore(state => state.colors);

  const cellSizeClass =
    size === 5
      ? 'w-6 h-6 sm:w-7 sm:h-7'
      : size === 4
      ? 'w-6 h-6 sm:w-7 sm:h-7'
      : size === 3
      ? 'w-7 h-7 sm:w-8 sm:h-8'
      : 'w-9 h-9 sm:w-10 sm:h-10';

  return (
    <div
      className="w-full overflow-x-auto rounded-xl bg-[#161a1d] border border-[#394144] p-3 sm:p-4 flex justify-center"
      role="region"
      aria-label={t('solver.net2d.aria', 'Patron 2D déplié du cube')}
    >
      <div className="inline-grid grid-cols-4 grid-rows-3 gap-2 sm:gap-2.5">
        {FACE_LAYOUT.map(({ face, fi, gridCol, gridRow }) => (
          <div
            key={face}
            style={{ gridColumn: gridCol, gridRow }}
            className="flex flex-col items-center gap-1"
          >
            <span className="font-mono text-[10px] font-bold text-[#94a3b8]">
              {face}
            </span>
            <div
              className="grid gap-[2px] p-1 rounded-md bg-[#202629] border border-[#394144]"
              style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}
            >
              {Array.from({ length: size * size }, (_, offset) => {
                const row = Math.floor(offset / size);
                const col = offset % size;
                const idx = stickerIndex(size, fi, row, col);
                const code = stickers[idx];
                const locked = isFixedCenterIndex(size, idx);
                const hex = faceCodeToHex(code, customColors);
                const isLight = code === 'U' || code === 'D';

                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={locked}
                    onClick={() => onPaintSticker(idx)}
                    style={{ backgroundColor: hex }}
                    aria-label={`${FACES[fi]} ${row + 1},${col + 1}${locked ? ` (${t('solver.net2d.fixedCenter', 'centre fixe')})` : ''}`}
                    className={`${cellSizeClass} rounded-[3px] border ${
                      locked
                        ? 'border-white/70 cursor-not-allowed flex items-center justify-center'
                        : 'border-[#111518] hover:border-[#9eb5aa] cursor-pointer active:scale-95 transition-transform'
                    }`}
                  >
                    {locked && (
                      <Lock
                        size={size === 5 ? 9 : 11}
                        className={isLight ? 'text-[#1b2023]/80' : 'text-white/85'}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default SolverNet2D;
