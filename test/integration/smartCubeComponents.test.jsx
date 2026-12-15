// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { I18nextProvider } from 'react-i18next';
import i18n, { i18nReady } from '../../src/i18n/index.js';
import frMessages from '../../src/i18n/fr.js';
import enMessages from '../../src/i18n/en.js';

vi.mock('@getpapillon/papicons', async () => {
  const { papiconsMock } = await import('../helpers/papiconsMock.js');
  return papiconsMock;
});

vi.mock('@react-three/fiber', () => ({
  Canvas: () => <div data-testid="r3f-replay-canvas" />,
  useFrame: vi.fn(),
  useThree: vi.fn(() => ({ camera: {} })),
}));

vi.mock('@react-three/drei', () => ({
  TrackballControls: () => null,
}));

import { MacAddressModal } from '../../src/components/SmartCube/MacAddressModal.jsx';
import { SolveReplayPlayer } from '../../src/components/SmartCube/SolveReplayPlayer.jsx';

describe('Composants SmartCube — MacAddressModal & SolveReplayPlayer', () => {
  beforeEach(async () => {
    await i18nReady;
    if (!i18n.hasResourceBundle('fr', 'translation')) {
      i18n.addResourceBundle('fr', 'translation', frMessages, true, true);
    }
    if (!i18n.hasResourceBundle('en', 'translation')) {
      i18n.addResourceBundle('en', 'translation', enMessages, true, true);
    }
    await act(async () => {
      await i18n.changeLanguage('fr');
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('MacAddressModal réinitialise la saisie, l erreur et remember à la réouverture', () => {
    const onClose = vi.fn();
    const onSaveAndConnect = vi.fn();

    const { rerender } = render(
      <I18nextProvider i18n={i18n}>
        <MacAddressModal
          isOpen={true}
          initialMac="AA:BB:CC:DD:EE:FF"
          onClose={onClose}
          onSaveAndConnect={onSaveAndConnect}
          onForget={vi.fn()}
        />
      </I18nextProvider>
    );

    const input = screen.getByRole('textbox');
    const rememberCheckbox = screen.getByRole('checkbox');

    expect(input).toHaveValue('AA:BB:CC:DD:EE:FF');
    expect(rememberCheckbox).not.toBeChecked();

    // Saisir une adresse invalide et cocher la case remember
    fireEvent.change(input, { target: { value: '123' } });
    fireEvent.click(rememberCheckbox);

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(rememberCheckbox).toBeChecked();

    // Fermer puis rouvrir la modale avec une nouvelle adresse initiale
    rerender(
      <I18nextProvider i18n={i18n}>
        <MacAddressModal
          isOpen={false}
          initialMac="AA:BB:CC:DD:EE:FF"
          onClose={onClose}
          onSaveAndConnect={onSaveAndConnect}
          onForget={vi.fn()}
        />
      </I18nextProvider>
    );

    rerender(
      <I18nextProvider i18n={i18n}>
        <MacAddressModal
          isOpen={true}
          initialMac="11:22:33:44:55:66"
          onClose={onClose}
          onSaveAndConnect={onSaveAndConnect}
          onForget={vi.fn()}
        />
      </I18nextProvider>
    );

    expect(screen.getByRole('textbox')).toHaveValue('11:22:33:44:55:66');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('checkbox')).not.toBeChecked();
  });

  it('SolveReplayPlayer affiche les libellés localisés en anglais sous i18n EN', async () => {
    await act(async () => {
      await i18n.changeLanguage('en');
    });

    const { rerender } = render(
      <I18nextProvider i18n={i18n}>
        <SolveReplayPlayer solve={null} />
      </I18nextProvider>
    );

    expect(screen.queryByText(/Aucun mouvement disponible/i)).not.toBeInTheDocument();

    const sampleSolve = {
      id: 'replay-en-1',
      scramble: "R U R' U'",
      moves: "U R U' R'",
      elapsedMs: 1200,
      moveTimings: [
        { move: 'U', stepTime: 250, elapsedMs: 250 },
        { move: 'R', stepTime: 300, elapsedMs: 550 },
        { move: "U'", stepTime: 300, elapsedMs: 850 },
        { move: "R'", stepTime: 350, elapsedMs: 1200 },
      ],
    };

    rerender(
      <I18nextProvider i18n={i18n}>
        <SolveReplayPlayer solve={sampleSolve} enableKeyboardShortcuts={true} />
      </I18nextProvider>
    );

    // Aucun libellé français en dur ne doit subsister en mode EN
    expect(screen.queryByText(/Glisser pour orienter/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/^Début$/)).not.toBeInTheDocument();
    expect(screen.queryByText(/^Fin$/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Temps réel/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/^Copier$/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Aller aux extrémités/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Lecture \/ Pause/i)).not.toBeInTheDocument();

    // Vérifier la présence des boutons de transport et de copie en anglais
    expect(screen.getByRole('button', { name: /play/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /copy/i })).toBeInTheDocument();
  });
});
