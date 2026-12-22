// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter } from 'react-router';
import { I18nextProvider } from 'react-i18next';
import i18n, { i18nReady } from '../../src/i18n/index.js';
import frMessages from '../../src/i18n/fr.js';
import { BLD_ALGOS } from '../../src/data/blind3x3Data.js';

vi.mock('@getpapillon/papicons', async () => {
  const { papiconsMock } = await import('../helpers/papiconsMock.js');
  const IconStub = () => null;
  return {
    ...papiconsMock,
    ChevronUp: IconStub,
    ChevronDown: IconStub,
    Ghost: IconStub,
    Tasks: IconStub
  };
});

vi.mock('@react-three/fiber', () => ({
  Canvas: () => <div data-testid="speffz-3d-canvas" />,
  useThree: () => ({
    camera: {
      position: { set: vi.fn() },
      up: { set: vi.fn() },
      lookAt: vi.fn(),
      updateProjectionMatrix: vi.fn()
    },
    gl: { domElement: document.createElement('canvas') }
  }),
  useFrame: vi.fn()
}));

vi.mock('@react-three/drei', () => ({
  TrackballControls: () => null
}));

vi.mock('../../src/utils/scrambleGenerator.js', () => ({
  PUZZLE_TYPES: [{ id: '3x3x3', label: '3x3x3', size: 3, eventId: '333' }],
  generateRandomStateScramble: vi.fn(async () => "D2 F' R2 U B' L2 F R U' D L B2 R2 F' D2")
}));

import { MethodeBlind3x3 } from '../../src/components/algos/MethodeBlind3x3.jsx';
import { generateRandomStateScramble } from '../../src/utils/scrambleGenerator.js';

function renderBlindAtelier(props = {}) {
  return render(
    <MemoryRouter>
      <I18nextProvider i18n={i18n}>
        <MethodeBlind3x3 onBack={vi.fn()} {...props} />
      </I18nextProvider>
    </MemoryRouter>
  );
}

describe('MethodeBlind3x3 — Atelier 3BLD (Quiz Speffz 3D & Calculateur de mémo)', () => {
  beforeEach(async () => {
    await i18nReady;
    if (!i18n.hasResourceBundle('fr', 'translation')) {
      i18n.addResourceBundle('fr', 'translation', frMessages, true, true);
    }
    await i18n.changeLanguage('fr');
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('expose les onglets <Link> vers /algos/3x3/blind/quiz-speffz/ et /algos/3x3/blind/memo/', () => {
    renderBlindAtelier();

    const quizLink = screen.getByRole('link', { name: /Quiz Speffz/i });
    const memoLink = screen.getByRole('link', { name: /Calculateur de mémo/i });

    expect(quizLink).toHaveAttribute('href', '/algos/3x3/blind/quiz-speffz/');
    expect(memoLink).toHaveAttribute('href', '/algos/3x3/blind/memo/');
  });

  it('exécute le Quiz Speffz 3D avec filtres, orientation, grille A-X, clavier et stats', () => {
    renderBlindAtelier();

    fireEvent.click(screen.getByRole('link', { name: /Quiz Speffz/i }));
    expect(screen.getByTestId('speffz-3d-canvas')).toBeInTheDocument();

    // 24 boutons A-X disponibles
    for (let code = 65; code <= 88; code++) {
      const ch = String.fromCharCode(code);
      expect(screen.getByRole('button', { name: `Lettre ${ch}` })).toBeInTheDocument();
    }

    // Changement d'orientation (Haut = Jaune D) et filtre pièce (Arêtes)
    const topSelect = screen.getByLabelText(/Face Haut/i);
    fireEvent.change(topSelect, { target: { value: 'D' } });
    expect(topSelect).toHaveValue('D');

    fireEvent.click(screen.getByRole('button', { name: /^Arêtes$/i }));
    const excludeCheckbox = screen.getByLabelText(/Exclure le buffer/i);
    fireEvent.click(excludeCheckbox);
    expect(excludeCheckbox).toBeChecked();

    // Soumission via clic sur lettre A -> feedback immédiat + mise à jour score
    fireEvent.click(screen.getByRole('button', { name: 'Lettre A' }));
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.getByTestId('speffz-score')).toHaveTextContent(/\/ 1$/);

    // Question suivante puis réponse clavier 'B'
    fireEvent.click(screen.getByRole('button', { name: /Suivant/i }));
    fireEvent.keyDown(window, { key: 'b' });
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.getByTestId('speffz-score')).toHaveTextContent(/\/ 2$/);

    // Réinitialisation remet le score à 0 / 0
    fireEvent.click(screen.getByRole('button', { name: /Réinitialiser/i }));
    expect(screen.getByTestId('speffz-score')).toHaveTextContent('0 / 0');
  });

  it('calcule les cycles, paires, ruptures de cycle, parité Ra-Perm, buffers et orientations dans le calculateur de mémo', async () => {
    renderBlindAtelier();

    fireEvent.click(screen.getByRole('link', { name: /Calculateur de mémo/i }));

    // État initial (résolu)
    expect(screen.getByTestId('bld-solved-badge')).toBeInTheDocument();

    // Saisie d'une T-Perm (parité impaire -> badge Ra-Perm)
    const scrambleInput = screen.getByLabelText(/Mélange \(notation WCA\)/i);
    fireEvent.change(scrambleInput, { target: { value: BLD_ALGOS.T_PERM } });

    expect(screen.getByTestId('bld-parity-badge')).toHaveTextContent(/Ra-Perm/i);
    expect(screen.getByTestId('bld-edge-pairs')).toBeInTheDocument();
    expect(screen.getByTestId('bld-corner-pairs')).toBeInTheDocument();
    expect(screen.getByTestId('bld-execution-summary')).toHaveTextContent(/Ra-Perm/i);

    // Saisie d'un mélange à ruptures de cycles + flips/twists
    fireEvent.change(scrambleInput, { target: { value: 'U2 D2 R2 L2 F2 B2' } });
    expect(Number(screen.getByTestId('bld-break-count').textContent)).toBeGreaterThan(0);
    const edgesPanel = screen.getByTestId('bld-edges-panel');
    expect(within(edgesPanel).getAllByText(/Cycle Break/i).length).toBeGreaterThan(0);

    // Flips sur place
    fireEvent.change(scrambleInput, { target: { value: "M' U M' U M' U2 M U M U M U2" } });
    expect(within(edgesPanel).getAllByText(/Flip sur place/i).length).toBeGreaterThan(0);

    // Twists sur place (CW / CCW)
    fireEvent.change(scrambleInput, { target: { value: "R' D' R D R' D' R D U' D' R' D R D' R' D R U" } });
    const cornersPanel = screen.getByTestId('bld-corners-panel');
    expect(within(cornersPanel).getByText(/Twist CW/i)).toBeInTheDocument();
    expect(within(cornersPanel).getByText(/Twist CCW/i)).toBeInTheDocument();

    // Changement de buffer et d'orientation
    const edgeBufferSelect = screen.getByLabelText(/Buffer Arêtes/i);
    const cornerBufferSelect = screen.getByLabelText(/Buffer Coins/i);
    fireEvent.change(edgeBufferSelect, { target: { value: 'DF' } });
    fireEvent.change(cornerBufferSelect, { target: { value: 'UFR' } });
    expect(edgesPanel).toHaveTextContent(/DF \(U\)/);
    expect(screen.getByTestId('bld-corners-panel')).toHaveTextContent(/UFR \(C\)/);

    const topSelect = screen.getByLabelText(/Face Haut/i);
    fireEvent.change(topSelect, { target: { value: 'R' } });
    expect(topSelect).toHaveValue('R');

    // Génération d'un mélange aléatoire
    fireEvent.click(screen.getByRole('button', { name: /Mélange aléatoire/i }));
    await waitFor(() => {
      expect(generateRandomStateScramble).toHaveBeenCalledWith('3x3x3');
      expect(scrambleInput).toHaveValue("D2 F' R2 U B' L2 F R U' D L B2 R2 F' D2");
    });

    // Validation mouvement invalide
    fireEvent.change(scrambleInput, { target: { value: 'R Z9' } });
    expect(screen.getByRole('alert')).toHaveTextContent(/Z9/);

    // Effacement
    fireEvent.click(screen.getByRole('button', { name: /Effacer/i }));
    expect(scrambleInput).toHaveValue('');
    expect(screen.getByTestId('bld-solved-badge')).toBeInTheDocument();
  });
});
