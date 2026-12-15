// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { I18nextProvider } from 'react-i18next';
import i18n, { i18nReady } from '../../src/i18n/index.js';
import { SettingsPage } from '../../src/components/SettingsPage.jsx';
import { useSettingsStore, COLOR_PRESETS } from '../../src/store/useSettingsStore.js';

vi.mock('@react-three/fiber', () => ({
  Canvas: () => <div data-testid="mock-canvas" />,
  useFrame: () => {},
}));

vi.mock('@react-three/drei', () => ({
  OrbitControls: () => null,
}));

vi.mock('@getpapillon/papicons', () => {
  const Icon = () => null;
  return {
    ArrowLeft: Icon,
    ArrowLeftBox: Icon,
    Gears: Icon,
    Palette: Icon,
    Sparkles: Icon,
    Grid: Icon,
    Globe: Icon,
    Play: Icon,
  };
});

describe('Intégration SettingsPage + localStorage', () => {
  beforeEach(async () => {
    await i18nReady;
    localStorage.clear();
    useSettingsStore.getState().resetSettings();
  });

  afterEach(() => {
    cleanup();
  });

  it('applique le thème Néon et le persiste dans localStorage', () => {
    render(
      <I18nextProvider i18n={i18n}>
        <SettingsPage onBack={() => {}} />
      </I18nextProvider>
    );

    const neonBtn = screen.getByRole('button', { name: /Néon|Neon/i });
    fireEvent.click(neonBtn);

    expect(useSettingsStore.getState().colors).toEqual(COLOR_PRESETS.neon);

    const saved = JSON.parse(localStorage.getItem('rubiks_settings_v1'));
    expect(saved).not.toBeNull();
    expect(saved.colors).toEqual(COLOR_PRESETS.neon);
  });
});
