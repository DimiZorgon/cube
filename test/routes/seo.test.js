import { describe, it, expect } from 'vitest';
import {
  BRAND,
  OG_IMAGE_URL,
  SEO_DATA,
  hasSeoEntry,
  methodName,
  buildHead,
  serializeJsonLd,
} from '../../src/routes/seo.js';

describe('seo', () => {
  it('vérifie la présence des entrées SEO en fr et en et les mots-clés cibles (Pocket Cube, CFOP, Virtual)', () => {
    expect(BRAND).toBe('Cube Studio');
    expect(OG_IMAGE_URL).toBe('https://cube.noullez.com/og-cover.png');
    expect(SEO_DATA.fr).toBeDefined();
    expect(SEO_DATA.en).toBeDefined();
    expect(hasSeoEntry('home', 'fr')).toBe(true);
    expect(hasSeoEntry('home', 'en')).toBe(true);
    expect(hasSeoEntry('cle_inexistante', 'fr')).toBe(false);

    expect(SEO_DATA.en['game.2x2'].title).toContain('Pocket Cube');
    expect(SEO_DATA.en['method.simple2x2'].title).toContain('Pocket Cube');
    expect(SEO_DATA.en['method.cfop3x3.f2l'].title).toContain('CFOP Method');
    expect(SEO_DATA.en.home.title).toContain("Virtual Rubik's Cube Simulator");
  });

  it('retourne le nom localisé d une méthode ou la clé en fallback', () => {
    expect(methodName('cfop3x3', 'fr')).toContain('CFOP');
    expect(methodName('cfop3x3', 'en')).toContain('CFOP');
    expect(methodName('methode_inconnue', 'fr')).toBe('methode_inconnue');
  });

  it('construit canonical avec slash final, x-default vers EN, noindex et graphe JSON-LD', () => {
    const trainingHead = buildHead({
      key: 'trainingIndexable',
      lang: 'fr',
      path: '/algos/3x3/cfop/test/pll_t',
      vars: { caseName: 'PLL T', methodName: 'CFOP' },
    });

    expect(trainingHead.lang).toBe('fr');
    expect(trainingHead.title).toContain('PLL T');
    expect(trainingHead.title).toContain('CFOP');
    expect(trainingHead.title).toContain(BRAND);
    expect(trainingHead.canonical).toBe('https://cube.noullez.com/algos/3x3/cfop/test/pll_t/');
    expect(trainingHead.alternates['x-default']).toBe('https://cube.noullez.com/en/algos/3x3/cfop/test/pll_t/');
    expect(trainingHead.robots).toBe('noindex, follow');
    expect(trainingHead.jsonLd).toBeNull();

    const settingsHead = buildHead({ key: 'settings', lang: 'en', path: '/settings/' });
    expect(settingsHead.robots).toBe('noindex, follow');
    expect(settingsHead.jsonLd).toBeNull();

    const homeHead = buildHead({ key: 'home', lang: 'en', path: '/' });
    expect(homeHead.robots).toBe('index, follow');
    expect(homeHead.canonical).toBe('https://cube.noullez.com/en/');
    expect(homeHead.alternates.fr).toBe('https://cube.noullez.com/');
    expect(homeHead.alternates.en).toBe('https://cube.noullez.com/en/');
    expect(homeHead.alternates['x-default']).toBe('https://cube.noullez.com/en/');
    expect(homeHead.jsonLd['@graph'].some((n) => n['@type'] === 'WebSite')).toBe(true);
    expect(homeHead.jsonLd['@graph'].some((n) => n['@type'] === 'WebApplication')).toBe(true);

    const methodHead = buildHead({ key: 'method.cfop3x3.f2l', lang: 'en', path: '/algos/3x3/cfop/f2l/' });
    expect(methodHead.canonical).toBe('https://cube.noullez.com/en/algos/3x3/cfop/f2l/');
    expect(methodHead.jsonLd['@graph'].some((n) => n['@type'] === 'LearningResource')).toBe(true);
    expect(methodHead.jsonLd['@graph'].some((n) => n['@type'] === 'BreadcrumbList')).toBe(true);
    expect(serializeJsonLd({ text: '</script>' })).not.toContain('</script>');

    const fallbackHead = buildHead({ key: 'unknown_key', lang: 'fr', path: '/404' });
    expect(fallbackHead.title).toContain(SEO_DATA.fr.notFound.title);

    const newKeys = [
      'smartCubeTraining',
      'smartCubeQuiz',
      'smartCubeAnalytics',
      'twoSidedPllQuiz',
      'virtual',
      'daily',
      'daily.scramble',
      'daily.cross',
      'daily.fewest',
      'algos.2x2',
      'algos.3x3',
      'algos.4x4',
      'algos.5x5',
      'solver',
      'method.blind3x3.quiz-speffz',
      'method.blind3x3.memo'
    ];
    for (const key of newKeys) {
      expect(hasSeoEntry(key, 'fr')).toBe(true);
      expect(hasSeoEntry(key, 'en')).toBe(true);
    }

    const blindQuizFr = buildHead({ key: 'method.blind3x3.quiz-speffz', lang: 'fr', path: '/algos/3x3/blind/quiz-speffz/' });
    expect(blindQuizFr.robots).toBe('index, follow');
    expect(blindQuizFr.canonical).toBe('https://cube.noullez.com/algos/3x3/blind/quiz-speffz/');
    expect(blindQuizFr.alternates.en).toBe('https://cube.noullez.com/en/algos/3x3/blind/quiz-speffz/');
    expect(blindQuizFr.jsonLd['@graph'].some((n) => n['@type'] === 'LearningResource')).toBe(true);
    expect(blindQuizFr.jsonLd['@graph'].some((n) => n['@type'] === 'BreadcrumbList')).toBe(true);

    const blindMemoEn = buildHead({ key: 'method.blind3x3.memo', lang: 'en', path: '/algos/3x3/blind/memo/' });
    expect(blindMemoEn.robots).toBe('index, follow');
    expect(blindMemoEn.canonical).toBe('https://cube.noullez.com/en/algos/3x3/blind/memo/');
    expect(blindMemoEn.alternates.fr).toBe('https://cube.noullez.com/algos/3x3/blind/memo/');
    expect(blindMemoEn.jsonLd['@graph'].some((n) => n['@type'] === 'LearningResource')).toBe(true);
    expect(blindMemoEn.jsonLd['@graph'].some((n) => n['@type'] === 'BreadcrumbList')).toBe(true);

    const dailyHead = buildHead({ key: 'daily.cross', lang: 'fr', path: '/play/daily/cross/' });
    expect(dailyHead.jsonLd['@graph'].some((n) => n['@type'] === 'BreadcrumbList')).toBe(true);
    const algos3Head = buildHead({ key: 'algos.3x3', lang: 'en', path: '/algos/3x3/' });
    expect(algos3Head.jsonLd['@graph'].some((n) => n['@type'] === 'CollectionPage')).toBe(true);
    const solverHead = buildHead({ key: 'solver', lang: 'fr', path: '/solver/' });
    expect(solverHead.robots).toBe('index, follow');
  });
});
