// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { I18nextProvider } from 'react-i18next';
import i18n, { i18nReady } from '../../src/i18n/index.js';
import frMessages from '../../src/i18n/fr.js';
import enMessages from '../../src/i18n/en.js';

const mockGenerateRandomStateScramble = vi.fn();

vi.mock('@getpapillon/papicons', async () => {
  const { papiconsMock } = await import('../helpers/papiconsMock.js');
  return papiconsMock;
});

vi.mock('../../src/utils/audioSystem.js', () => ({
  playCubeTurnSound: vi.fn(),
  playSolveVictorySound: vi.fn(),
  playTimerBeep: vi.fn(),
}));

vi.mock('../../src/utils/scrambleGenerator.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    generateRandomStateScramble: (...args) => mockGenerateRandomStateScramble(...args),
  };
});

import { SpeedTimer } from '../../src/components/SpeedTimer.jsx';

describe('SpeedTimer', () => {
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
    localStorage.clear();
    mockGenerateRandomStateScramble.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it('affiche une erreur visible et un bouton Réessayer même si scrambleHistory contient déjà un mélange', async () => {
    mockGenerateRandomStateScramble
      .mockResolvedValueOnce("R U R' U'")
      .mockRejectedValueOnce(new Error('Worker failure'))
      .mockResolvedValueOnce("F R U R' U' F'");

    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const { container } = render(
      <I18nextProvider i18n={i18n}>
        <SpeedTimer onBack={vi.fn()} />
      </I18nextProvider>
    );

    const scrambleEl = container.querySelector('.cstimer-scramble-text');
    await waitFor(() => {
      expect(scrambleEl).toHaveTextContent("R U R' U'");
    });

    // Demander un mélange suivant qui échoue alors que scrambleHistory contient déjà S1
    fireEvent.click(screen.getByRole('button', { name: /Mélange suivant/i }));

    const retryBtn = await screen.findByRole('button', { name: /réessayer|retry/i });
    expect(retryBtn).toBeVisible();

    const visibleAlert = screen
      .getAllByRole('alert')
      .find((el) => !el.classList.contains('sr-only'));
    expect(visibleAlert).toBeDefined();
    expect(visibleAlert).toBeVisible();

    // Cliquer sur Réessayer doit régénérer un mélange valide et masquer l'erreur
    fireEvent.click(retryBtn);
    await waitFor(() => {
      expect(scrambleEl).toHaveTextContent("F R U R' U' F'");
    });
    expect(screen.queryByRole('button', { name: /réessayer|retry/i })).not.toBeInTheDocument();

    errorSpy.mockRestore();
  });

  it('positionne scrambleIdx sur le nouveau mélange ajouté après < Précédent + résolution', async () => {
    const s1 = "R U R' U'";
    const s2 = "F U R U' R' F'";
    const s3 = "L U2 L' D R2";

    mockGenerateRandomStateScramble
      .mockResolvedValueOnce(s1)
      .mockResolvedValueOnce(s2)
      .mockResolvedValueOnce(s3);

    const { container } = render(
      <I18nextProvider i18n={i18n}>
        <SpeedTimer onBack={vi.fn()} />
      </I18nextProvider>
    );

    const scrambleEl = container.querySelector('.cstimer-scramble-text');
    await waitFor(() => expect(scrambleEl).toHaveTextContent(s1));

    // Génère s2 (historique = [s1, s2], idx = 1)
    fireEvent.click(screen.getByRole('button', { name: /Mélange suivant/i }));
    await waitFor(() => expect(scrambleEl).toHaveTextContent(s2));

    // Revient sur s1 via < Précédent (idx = 0)
    fireEvent.click(screen.getByRole('button', { name: /Précédent/i }));
    expect(scrambleEl).toHaveTextContent(s1);

    // Exécute un solve à la barre Espace -> stopTimer ajoute s3 en fin d'historique [s1, s2, s3]
    await act(async () => {
      fireEvent.keyDown(window, { code: 'Space', key: ' ' });
      await new Promise((r) => setTimeout(r, 340));
    });
    await act(async () => {
      fireEvent.keyUp(window, { code: 'Space', key: ' ' });
      await new Promise((r) => setTimeout(r, 40));
    });
    await act(async () => {
      fireEvent.keyDown(window, { code: 'Space', key: ' ' });
      fireEvent.keyUp(window, { code: 'Space', key: ' ' });
    });

    // Doit afficher s3 (nouveau mélange en queue), et non s2
    await waitFor(() => {
      expect(scrambleEl).toHaveTextContent(s3);
    });
  });

  it('permet de sélectionner le 5x5 et réduit la taille des cellules du patron 2D', async () => {
    mockGenerateRandomStateScramble
      .mockResolvedValueOnce("R U R' U'")
      .mockResolvedValueOnce('Rw Uw2 Fw Lw Bw');

    const { container } = render(
      <I18nextProvider i18n={i18n}>
        <SpeedTimer onBack={vi.fn()} />
      </I18nextProvider>
    );

    const scrambleEl = container.querySelector('.cstimer-scramble-text');
    await waitFor(() => expect(scrambleEl).toHaveTextContent("R U R' U'"));

    const puzzleSelect = screen.getByDisplayValue('3x3x3');
    fireEvent.change(puzzleSelect, { target: { value: '5x5x5' } });

    await waitFor(() => {
      expect(mockGenerateRandomStateScramble).toHaveBeenCalledWith('5x5x5');
      expect(scrambleEl).toHaveTextContent('Rw Uw2 Fw Lw Bw');
    });

    const previewSvg = container.querySelector('.cstimer-net-preview-box svg');
    expect(previewSvg).toBeInTheDocument();
    const rects = previewSvg.querySelectorAll('rect');
    expect(rects.length).toBe(6 * 5 * 5);
    expect(rects[0]).toHaveAttribute('width', '9');
    expect(rects[0]).toHaveAttribute('height', '9');
  });

  it('importe un export csTimer multi-sessions dans rubiks_cstimer_sessions_v1 sans écraser les solves existants et met à jour #session-select', async () => {
    mockGenerateRandomStateScramble.mockResolvedValue("R U R' U'");

    localStorage.setItem(
      'rubiks_cstimer_sessions_v1',
      JSON.stringify({
        '3x3x3_s1': [
          {
            id: '1700000000000',
            time: 14500,
            penalty: null,
            scramble: "U R2 F'",
            date: '09:00'
          }
        ]
      })
    );

    const { container } = render(
      <I18nextProvider i18n={i18n}>
        <SpeedTimer onBack={vi.fn()} />
      </I18nextProvider>
    );

    await waitFor(() => {
      expect(container.querySelector('.cstimer-scramble-text')).toHaveTextContent("R U R' U'");
    });

    const payload = {
      session4: [
        [[0, 10250], "R U2 R' U'", '', 1700000200],
        [[2000, 11000], "F R U R' U' F'", '', 1700000300],
        [[-1, 9500], 'L2 D2', '', 1700000400]
      ],
      session2: [
        [[0, 3200], 'R2 F2 U2', '', 1700000500]
      ],
      session8: [
        [[0, 6100], 'U L R B', '', 1700000600]
      ],
      properties: {
        sessionData: JSON.stringify({
          4: { name: '3x3 OH', opt: { scrType: '333' } },
          2: { name: '2x2 Main', opt: { scrType: '222so' } },
          8: { name: 'Pyraminx', opt: { scrType: 'pyr' } }
        })
      }
    };

    const fileInput = screen.getByTestId('cstimer-import-input');
    const file = new File([JSON.stringify(payload)], 'cstimer_export.json', {
      type: 'application/json'
    });
    // Simule un environnement jsdom sans File.prototype.text
    Object.defineProperty(file, 'text', { value: undefined, configurable: true });

    await act(async () => {
      fireEvent.change(fileInput, { target: { files: [file] } });
    });

    const statusBanner = await screen.findByTestId('cstimer-import-feedback');
    expect(statusBanner).toHaveAttribute('role', 'status');
    await waitFor(() => {
      expect(statusBanner).toHaveTextContent(/4/);
      expect(statusBanner).toHaveTextContent(/0/);
      expect(statusBanner).toHaveTextContent(/1/);
    });

    // Session 4 est ajoutée dynamiquement à #session-select et sélectionnée pour 3x3x3
    const sessionSelect = container.querySelector('#session-select');
    const optionValues = Array.from(sessionSelect.options).map(o => o.value);
    expect(optionValues).toEqual(['1', '2', '3', '4']);
    expect(sessionSelect.value).toBe('4');

    // Vérifie le stockage localStorage (non destructif pour 3x3x3_s1)
    const saved = JSON.parse(localStorage.getItem('rubiks_cstimer_sessions_v1'));
    expect(saved['3x3x3_s1']).toHaveLength(1);
    expect(saved['3x3x3_s4']).toHaveLength(3);
    expect(saved['2x2x2_s2']).toHaveLength(1);
    expect(saved['3x3x3_s8']).toBeUndefined();

    // Ré-import idempotent -> 0 ajout, 4 doublons ignorés
    const file2 = new File([JSON.stringify(payload)], 'cstimer_export.json', {
      type: 'application/json'
    });
    await act(async () => {
      fireEvent.change(fileInput, { target: { files: [file2] } });
    });

    await waitFor(() => {
      expect(screen.getByTestId('cstimer-import-feedback')).toHaveTextContent(/0.*4|4.*0/);
    });
    const savedAfterReimport = JSON.parse(localStorage.getItem('rubiks_cstimer_sessions_v1'));
    expect(savedAfterReimport['3x3x3_s4']).toHaveLength(3);
  });

  it('affiche une alerte role="alert" si le fichier csTimer importé est invalide', async () => {
    mockGenerateRandomStateScramble.mockResolvedValue("R U R' U'");

    render(
      <I18nextProvider i18n={i18n}>
        <SpeedTimer onBack={vi.fn()} />
      </I18nextProvider>
    );

    const fileInput = screen.getByTestId('cstimer-import-input');
    const badFile = new File(['{invalid json'], 'broken.txt', { type: 'text/plain' });

    await act(async () => {
      fireEvent.change(fileInput, { target: { files: [badFile] } });
    });

    const alertEl = await screen.findByRole('alert');
    expect(alertEl).toHaveTextContent(/impossible|invalide/i);
  });
});
