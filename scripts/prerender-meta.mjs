// scripts/prerender-meta.mjs
// Script post-build :
// 1. Génère un fichier HTML par route (FR et EN) avec <title>, <meta description>,
//    canonical (avec slash final), hreflang, OpenGraph/Twitter et JSON-LD pré-remplis
//    pour Googlebot et les aperçus sociaux (Discord, X, WhatsApp).
// 2. Génère dist/sitemap.xml uniquement pour les routes piliers indexables (sans /settings/ ni /test/:caseId/).

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LANGS, METHODS, listIndexableRoutes, localizedPath, paths } from '../src/routes/routeConfig.js';
import { listCases, seoCaseName } from '../src/routes/caseLookup.js';
import { BRAND, buildHead, hasSeoEntry, methodName, serializeJsonLd } from '../src/routes/seo.js';
import frMessages from '../src/i18n/fr.js';
import enMessages from '../src/i18n/en.js';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const distDir = join(rootDir, 'dist');
const CASE_MESSAGES = { fr: frMessages, en: enMessages };
const BUILD_DATE = new Date().toISOString().slice(0, 10);

function escapeHtmlAttr(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeHtmlText(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function replaceMetaContent(html, attr, key, content) {
  const escaped = escapeHtmlAttr(content);
  const re = new RegExp(`(<meta\\s+${attr}="${key}"\\s+content=")[^"]*("\\s*\\/?>)`, 'i');
  if (!re.test(html)) {
    throw new Error(`Balise <meta ${attr}="${key}"> introuvable dans le template HTML.`);
  }
  return html.replace(re, `$1${escaped}$2`);
}

function replaceLinkHref(html, relAttr, href) {
  const escaped = escapeHtmlAttr(href);
  const re = new RegExp(`(<link\\s+${relAttr}\\s+href=")[^"]*("\\s*\\/?>)`, 'i');
  if (!re.test(html)) {
    throw new Error(`Balise <link ${relAttr}> introuvable dans le template HTML.`);
  }
  return html.replace(re, `$1${escaped}$2`);
}

function injectJsonLd(html, jsonLd) {
  const existingRe = /<script\s+type="application\/ld\+json"[^>]*>[\s\S]*?<\/script>\s*/gi;
  const cleaned = html.replace(existingRe, '');
  if (!jsonLd) return cleaned;
  const tag = `  <script type="application/ld+json" id="seo-jsonld">${serializeJsonLd(jsonLd)}</script>\n</head>`;
  return cleaned.replace(/<\/head>/i, tag);
}

function buildFallbackLinks(lang, routeSeoKey) {
  const isEn = lang === 'en';
  const blindMethod = METHODS.find(m => m.key === 'blind3x3');
  const links = [
    { href: localizedPath(paths.home(), lang), label: isEn ? 'Home' : 'Accueil' },
    { href: localizedPath(paths.play(), lang), label: isEn ? 'Play' : 'Jouer' },
    { href: localizedPath(paths.virtual(), lang), label: isEn ? 'Virtual Simulation' : 'Simulation virtuelle' },
    { href: localizedPath(paths.smartCube(), lang), label: 'Smart Cube GAN' },
    { href: localizedPath(paths.smartCubeTraining(), lang), label: isEn ? 'Smart Cube Training' : 'Entraînement Smart Cube' },
    { href: localizedPath(paths.smartCubeQuiz(), lang), label: isEn ? 'Smart Cube OLL/PLL Quiz' : 'Quiz OLL/PLL Smart Cube' },
    { href: localizedPath(paths.smartCubeAnalytics(), lang), label: isEn ? 'Smart Cube Analytics' : 'Analyse Smart Cube' },
    { href: localizedPath(paths.daily(), lang), label: isEn ? 'Daily Challenges' : 'Défis Daily' },
    { href: localizedPath(paths.timer(), lang), label: isEn ? 'Speed Timer' : 'Chronomètre' },
    { href: localizedPath(paths.algos(), lang), label: isEn ? 'Solving Methods' : 'Méthodes & Algorithmes' },
    { href: localizedPath(paths.twoSidedPllQuiz(), lang), label: isEn ? '2-Sided PLL Quiz' : 'Quiz 2-Sided PLL' },
    ...(blindMethod
      ? [
          {
            href: localizedPath(paths.method(blindMethod, 'quiz-speffz'), lang),
            label: isEn ? '3BLD Speffz 3D Quiz' : 'Quiz Speffz 3D (3BLD)'
          },
          {
            href: localizedPath(paths.method(blindMethod, 'memo'), lang),
            label: isEn ? '3BLD Memo Calculator' : 'Calculateur mémo 3BLD'
          }
        ]
      : []),
    { href: localizedPath(paths.solver(), lang), label: isEn ? 'Solver' : 'Solveur' }
  ];

  // Ajoute des liens directs vers les méthodes/sections sœurs pour renforcer le maillage interne HTML
  if (typeof routeSeoKey === 'string' && routeSeoKey.startsWith('method.')) {
    const [, methodKey] = routeSeoKey.split('.');
    const method = METHODS.find(m => m.key === methodKey);
    if (method && method.sections.length > 0) {
      for (const sec of method.sections) {
        const href = localizedPath(paths.method(method, sec.slug), lang);
        if (!links.some(link => link.href === href)) {
          links.push({
            href,
            label: `${method.size} ${method.slug.toUpperCase()} – ${sec.slug}`
          });
        }
      }
    }
  } else if (routeSeoKey === 'algos' || routeSeoKey === 'home') {
    for (const method of METHODS) {
      const href = localizedPath(paths.method(method, method.defaultSection || null), lang);
      if (!links.some(link => link.href === href)) {
        links.push({
          href,
          label: methodName(method.key, lang)
        });
      }
    }
  }

  return links
    .map(({ href, label }) => `<a href="${escapeHtmlAttr(href)}">${escapeHtmlText(label)}</a>`)
    .join(' · ');
}

function injectRootFallback(html, head, routeSeoKey) {
  const heading = head.title.replace(new RegExp(`\\s*\\|\\s*${BRAND}$`), '');
  const navLinks = buildFallbackLinks(head.lang, routeSeoKey);
  const fallback = [
    '<div id="root">',
    '  <main style="max-width:720px;margin:2rem auto;padding:0 1rem;font-family:system-ui,sans-serif;color:#f0f1ed;">',
    `    <h1>${escapeHtmlText(heading)}</h1>`,
    `    <p>${escapeHtmlText(head.description)}</p>`,
    `    <nav aria-label="Navigation">${navLinks}</nav>`,
    '  </main>',
    '</div>'
  ].join('\n');

  const rootRe = /<div\s+id="root">\s*<\/div>/i;
  if (!rootRe.test(html)) {
    throw new Error('Conteneur <div id="root"></div> introuvable dans le template HTML.');
  }
  return html.replace(rootRe, fallback);
}

function injectHeadIntoHtml(template, head, routeSeoKey) {
  let html = template;

  html = html.replace(/<html\s+lang="[^"]*"/i, `<html lang="${escapeHtmlAttr(head.lang)}"`);
  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtmlText(head.title)}</title>`);

  html = replaceMetaContent(html, 'name', 'description', head.description);
  html = replaceMetaContent(html, 'name', 'robots', head.robots);
  html = replaceMetaContent(html, 'property', 'og:locale', head.ogLocale);
  html = replaceMetaContent(html, 'property', 'og:title', head.title);
  html = replaceMetaContent(html, 'property', 'og:description', head.description);
  html = replaceMetaContent(html, 'property', 'og:url', head.ogUrl);
  html = replaceMetaContent(html, 'name', 'twitter:title', head.title);
  html = replaceMetaContent(html, 'name', 'twitter:description', head.description);

  html = replaceLinkHref(html, 'rel="canonical"', head.canonical);
  html = replaceLinkHref(html, 'rel="alternate"\\s+hreflang="fr"', head.alternates.fr);
  html = replaceLinkHref(html, 'rel="alternate"\\s+hreflang="en"', head.alternates.en);
  html = replaceLinkHref(html, 'rel="alternate"\\s+hreflang="x-default"', head.alternates['x-default']);

  html = injectJsonLd(html, head.jsonLd);
  html = injectRootFallback(html, head, routeSeoKey);

  return html;
}

function outputFilePaths(routePath, lang) {
  const prefix = lang === 'en' ? join(distDir, 'en') : distDir;
  const cleanRel = routePath.replace(/^\/+|\/+$/g, '');
  if (!cleanRel) {
    return [join(prefix, 'index.html')];
  }
  return [
    `${join(prefix, cleanRel)}.html`,
    join(prefix, cleanRel, 'index.html')
  ];
}

function listTrainingRoutes() {
  const routes = new Map();
  for (const method of METHODS) {
    for (const { item, sectionId } of listCases(method.key)) {
      const path = paths.training(method, item.id);
      if (routes.has(path)) continue;
      routes.set(path, {
        path,
        seoKey: 'trainingIndexable',
        vars: Object.fromEntries(
          LANGS.map(lang => [
            lang,
            {
              caseName: seoCaseName(
                method.key,
                item,
                sectionId,
                CASE_MESSAGES[lang][`data.case.${item.id}.name`] || item.name
              ),
              methodName: methodName(method.key, lang)
            }
          ])
        )
      });
    }
  }
  return [...routes.values()];
}

function buildRouteHead(route, lang) {
  const head = buildHead({
    key: route.seoKey,
    lang,
    path: route.path,
    vars: route.vars?.[lang]
  });
  if (route.forceNoindex) {
    return {
      ...head,
      robots: 'noindex, follow',
      jsonLd: null
    };
  }
  return head;
}

function buildSitemapXml(indexableRoutes) {
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">'
  ];

  for (const route of indexableRoutes) {
    for (const lang of LANGS) {
      const head = buildRouteHead(route, lang);
      if (head.robots.startsWith('noindex')) continue;
      lines.push('  <url>');
      lines.push(`    <loc>${escapeHtmlText(head.canonical)}</loc>`);
      lines.push(`    <lastmod>${BUILD_DATE}</lastmod>`);
      lines.push(`    <xhtml:link rel="alternate" hreflang="fr" href="${escapeHtmlAttr(head.alternates.fr)}" />`);
      lines.push(`    <xhtml:link rel="alternate" hreflang="en" href="${escapeHtmlAttr(head.alternates.en)}" />`);
      lines.push(`    <xhtml:link rel="alternate" hreflang="x-default" href="${escapeHtmlAttr(head.alternates['x-default'])}" />`);
      lines.push('  </url>');
    }
  }

  lines.push('</urlset>', '');
  return lines.join('\n');
}

async function main() {
  const indexableRoutes = listIndexableRoutes();
  const trainingRoutes = listTrainingRoutes();

  // Routes supplémentaires prérendues hors sitemap (noindex ou redirections de dossiers)
  const extraPrerenderRoutes = [
    { path: paths.settings(), seoKey: 'settings' },
    { path: paths.smartCubeReplay(), seoKey: 'smartCubeReplay' },
    ...trainingRoutes,
    ...METHODS.filter(m => m.defaultSection).map(m => ({
      path: paths.method(m),
      seoKey: `method.${m.key}.${m.defaultSection}`,
      forceNoindex: true
    }))
  ];

  const allPrerenderRoutes = [...indexableRoutes, ...extraPrerenderRoutes];

  for (const route of allPrerenderRoutes) {
    for (const lang of LANGS) {
      if (!hasSeoEntry(route.seoKey, lang)) {
        throw new Error(`Clé SEO manquante : "${route.seoKey}" (${lang})`);
      }
    }
  }

  const templates = {
    fr: await readFile(join(distDir, 'index.html'), 'utf8'),
    en: await readFile(join(distDir, 'en', 'index.html'), 'utf8')
  };

  let htmlCount = 0;
  for (const lang of LANGS) {
    for (const route of allPrerenderRoutes) {
      const head = buildRouteHead(route, lang);
      const html = injectHeadIntoHtml(templates[lang], head, route.seoKey);
      const targets = outputFilePaths(route.path, lang);
      for (const target of targets) {
        await mkdir(dirname(target), { recursive: true });
        await writeFile(target, html, 'utf8');
        htmlCount += 1;
      }
    }
  }

  const sitemapXml = buildSitemapXml(indexableRoutes);
  await writeFile(join(distDir, 'sitemap.xml'), sitemapXml, 'utf8');

  console.log(
    `[prerender-meta] ${htmlCount} fichiers HTML prérendus et dist/sitemap.xml (${indexableRoutes.length * LANGS.length} URLs indexables) générés.`
  );
}

main().catch(err => {
  console.error('[prerender-meta] Erreur :', err);
  process.exit(1);
});
