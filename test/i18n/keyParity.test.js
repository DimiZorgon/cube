import { describe, it, expect } from 'vitest';
import frMessages from '../../src/i18n/fr.js';
import enMessages from '../../src/i18n/en.js';

describe('Parité des clés i18n FR / EN', () => {
  it('contient exactement les mêmes clés dans fr.js et en.js', () => {
    const frKeys = Object.keys(frMessages).sort();
    const enKeys = Object.keys(enMessages).sort();

    const missingInEn = frKeys.filter(k => !(k in enMessages));
    const extraInEn = enKeys.filter(k => !(k in frMessages));

    expect(missingInEn).toEqual([]);
    expect(extraInEn).toEqual([]);
    expect(enKeys).toEqual(frKeys);
  });

  it('ne laisse aucune valeur vide dans fr.js ou en.js', () => {
    const emptyFr = Object.entries(frMessages)
      .filter(([, value]) => typeof value !== 'string' || value.trim().length === 0)
      .map(([key]) => key);
    const emptyEn = Object.entries(enMessages)
      .filter(([, value]) => typeof value !== 'string' || value.trim().length === 0)
      .map(([key]) => key);

    expect(emptyFr).toEqual([]);
    expect(emptyEn).toEqual([]);
  });

  it('n utilise pas le label WCA sur le titre du chronomètre', () => {
    expect(frMessages['app.play.timer.title']).not.toMatch(/\bWCA\b/i);
    expect(enMessages['app.play.timer.title']).not.toMatch(/\bWCA\b/i);
  });
});
