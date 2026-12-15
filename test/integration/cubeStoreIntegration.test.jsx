// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { I18nextProvider } from 'react-i18next';
import i18n, { i18nReady } from '../../src/i18n/index.js';
import { MoveButton } from '../../src/components/MoveButton.jsx';
import { useCubeStore } from '../../src/store/useCubeStore.js';
import { getMoveParams, invertAlgo } from '../../src/utils/algoParser.js';

function applyMoveToStore(move) {
  const params = getMoveParams(move, useCubeStore.getState().size);
  if (!params) return;
  for (let i = 0; i < params.quarterTurns; i++) {
    useCubeStore.getState().startRotation(params.axis, params.value, params.direction);
    useCubeStore.getState().commitRotation(params.axis, params.value, params.direction);
  }
}

describe('Intégration Cube + useCubeStore', () => {
  beforeEach(async () => {
    await i18nReady;
    useCubeStore.getState().initCube(3);
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('met à jour la matrice des pièces du cube via MoveButton et résout avec l algo inverse', () => {
    render(
      <I18nextProvider i18n={i18n}>
        <div>
          <MoveButton label="R" onMove={applyMoveToStore} />
          <MoveButton label="U" onMove={applyMoveToStore} />
        </div>
      </I18nextProvider>
    );

    const btnR = screen.getByRole('button', { name: /\bR$/ });
    const btnU = screen.getByRole('button', { name: /\bU$/ });

    fireEvent.pointerDown(btnR);
    fireEvent.pointerUp(btnR);
    fireEvent.pointerDown(btnU);
    fireEvent.pointerUp(btnU);

    expect(useCubeStore.getState().isSolved).toBe(false);

    // Applique l'inverse (U' R') pour ramener le cube à l'état résolu
    for (const inv of invertAlgo('R U').split(' ')) {
      applyMoveToStore(inv);
    }
    expect(useCubeStore.getState().isSolved).toBe(true);
  });

  it('déclenche un wide move (r) lors d un appui long > 500ms', () => {
    vi.useFakeTimers();
    const onMove = vi.fn();

    render(
      <I18nextProvider i18n={i18n}>
        <MoveButton label="R" onMove={onMove} />
      </I18nextProvider>
    );

    const btnR = screen.getByRole('button', { name: /R/i });
    fireEvent.pointerDown(btnR);
    vi.advanceTimersByTime(550);
    fireEvent.pointerUp(btnR);

    expect(onMove).toHaveBeenCalledTimes(1);
    expect(onMove).toHaveBeenCalledWith('r');
  });
});
