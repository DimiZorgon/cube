// scripts/prerender-meta.mjs
// Script post-build :
// 1. Génère un fichier HTML par route indexable (FR et EN) avec <title>, <meta description>,
//    canonical, hreflang et OpenGraph/Twitter pré-remplis pour les moteurs et les aperçus (Discord, X, WhatsApp).
// 2. Génère dist/sitemap.xml à partir de la source unique src/routes/routeConfig.js.

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LANGS, METHODS, PUZZLES, listIndexableRoutes, paths } from '../src/routes/routeConfig.js';
import { listCases, seoCaseName } from '../src/routes/caseLookup.js';
import { buildHead, hasSeoEntry, methodName } from '../src/routes/seo.js';
import frMessages from '../src/i18n/fr.js';
import enMessages from '../src/i18n/en.js';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const distDir = join(rootDir, 'dist');
const CASE_MESSAGES = { fr: frMessages, en: enMessages };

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

function injectHeadIntoHtml(template, head) {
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

  return html;
}

function outputFilePaths(routePath, lang) {
  const prefix = lang === 'en' ? join(distDir, 'en') : distDir;
  if (routePath === '/') {
    return [join(prefix, 'index.html')];
  }
  const cleanRel = routePath.replace(/^\/+/, '');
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
  return buildHead({
    key: route.seoKey,
    lang,
    path: route.path,
    vars: route.vars?.[lang]
  });
}

function buildSitemapXml(routes) {
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">'
  ];

  for (const route of routes) {
    for (const lang of LANGS) {
      const head = buildRouteHead(route, lang);
      lines.push('  <url>');
      lines.push(`    <loc>${escapeHtmlText(head.canonical)}</loc>`);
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
  const routes = [...listIndexableRoutes(), ...listTrainingRoutes()];

  for (const route of routes) {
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

  // Routes supplémentaires de redirection (/algos/3x3/cfop, /algos/3x3/blind, /algos/:size)
  // pour éviter tout 404 sur les serveurs statiques quand un dossier porte le même nom.
  const redirectFallbackRoutes = [
    ...METHODS.filter(m => m.defaultSection).map(m => ({
      path: paths.method(m),
      seoKey: `method.${m.key}.${m.defaultSection}`
    })),
    ...PUZZLES.map(size => ({
      path: `/algos/${size}`,
      seoKey: 'algos'
    }))
  ];

  let htmlCount = 0;
  for (const lang of LANGS) {
    for (const route of [...routes, ...redirectFallbackRoutes]) {
      const head = buildRouteHead(route, lang);
      const html = injectHeadIntoHtml(templates[lang], head);
      const targets = outputFilePaths(route.path, lang);
      for (const target of targets) {
        await mkdir(dirname(target), { recursive: true });
        await writeFile(target, html, 'utf8');
        htmlCount += 1;
      }
    }
  }

  const sitemapXml = buildSitemapXml(routes);
  await writeFile(join(distDir, 'sitemap.xml'), sitemapXml, 'utf8');

  console.log(
    `[prerender-meta] ${htmlCount} fichiers HTML (${routes.length} routes × ${LANGS.length} langues) et dist/sitemap.xml générés.`
  );
}

main().catch(err => {
  console.error('[prerender-meta] Erreur :', err);
  process.exit(1);
});

