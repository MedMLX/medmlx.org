// Replace dist/pages with the site: one prerendered page per route, a 404
// fallback, a Markdown twin of each model page, and the sitemap, robots.txt,
// llms.txt, llms-full.txt and catalog.json.
// Unknown paths depend on the static host serving the 404 fallback.
import { cp, mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

// Verify before removing an existing export, including when called directly.
// The check also returns the READMEs it verified at each release tag.
const python = process.env.MEDMLX_SITE_PYTHON || fileURLToPath(new URL('../.venv/bin/python', import.meta.url));
const scratch = await mkdtemp(join(tmpdir(), 'medmlx-readmes-'));
const readmesFile = join(scratch, 'readmes.json');
const verified = spawnSync(python, [fileURLToPath(new URL('check_releases.py', import.meta.url)), '--readmes', readmesFile], {
  cwd: fileURLToPath(new URL('../', import.meta.url)), stdio: 'inherit',
});
const readmes = verified.status === 0 ? JSON.parse(await readFile(readmesFile, 'utf8')) : null;
await rm(scratch, { recursive: true, force: true });
if (verified.error) throw new Error(`Cannot verify releases; run make env, or set MEDMLX_SITE_PYTHON (make pages sets it from PYTHON): ${verified.error.message}`);
if (verified.status !== 0) process.exit(verified.status ?? 1);

const { catalogJson, llmsFullText, llmsText, modelMarkdown, prerender, robots, sitemap } = await import('./prerender.mjs');
const { catalog, routes, siteUrl } = await import('../site/render.js');
const site = new URL('../site/', import.meta.url);
const siteDir = fileURLToPath(site);
const output = new URL('../dist/pages/', import.meta.url);
const shell = await readFile(new URL('index.html', site), 'utf8');
// Build every page before touching the previous export.
const pages = routes.map(path => [path, prerender(shell, path)]);
const notFound = prerender(shell, '/404');
const markdown = catalog.map(item => [item.href, modelMarkdown(item, readmes)]);
const fullText = llmsFullText(readmes);

const referencedHero = new Set(['credits.html', 'credits.js']);
const collectAssetRefs = text => {
  for (const match of text.matchAll(/(?:src|href|data-src|poster|srcset)="([^"]*)"|url\(['"]?([^'")]+)|content="([^"]*)"/g)) {
    const raw = match[1] ?? match[2] ?? match[3] ?? '';
    for (const part of raw.split(',')) {
      const ref = part.trim().split(/\s+/)[0].split('#')[0].split('?')[0];
      const path = ref.startsWith(siteUrl) ? ref.slice(siteUrl.length) : ref;
      if (path.startsWith('/assets/hero/')) referencedHero.add(path.slice('/assets/hero/'.length));
    }
  }
};
for (const [, html] of pages) collectAssetRefs(html);
collectAssetRefs(notFound);
for (const file of ['styles.css', 'app.js', 'assets/hero/credits.html']) {
  collectAssetRefs(await readFile(new URL(file, site), 'utf8'));
}

await rm(output, { recursive: true, force: true });
// Copy site/ except repository notes and unreferenced hero sources/retired assets.
const heroPrefix = `assets${sep}hero${sep}`;
await cp(site, output, {
  recursive: true,
  filter: async source => {
    const rel = relative(siteDir, source);
    if (!rel) return true;
    if (rel === 'README.md' || rel.endsWith(`${sep}README.md`)) return false;
    if (rel.startsWith(heroPrefix)) {
      const info = await stat(source);
      if (info.isDirectory()) return true;
      return referencedHero.has(rel.slice(heroPrefix.length).split(sep).join('/'));
    }
    return true;
  },
});
for (const [path, html] of pages) {
  const directory = new URL(`.${path}`, output);
  await mkdir(directory, { recursive: true });
  await writeFile(new URL('index.html', directory), html);
}
// llmstxt.org convention: a page's Markdown lives at its URL plus index.html.md.
for (const [path, text] of markdown) await writeFile(new URL(`.${path}index.html.md`, output), text);
await writeFile(new URL('404.html', output), notFound);
await writeFile(new URL('sitemap.xml', output), sitemap());
await writeFile(new URL('robots.txt', output), robots());
await writeFile(new URL('llms.txt', output), llmsText());
await writeFile(new URL('llms-full.txt', output), fullText);
await writeFile(new URL('catalog.json', output), catalogJson());
console.log(`Exported ${pages.length} pages, ${markdown.length} Markdown model pages, a 404 page, sitemap.xml, robots.txt, llms.txt, llms-full.txt and catalog.json to ${fileURLToPath(output)}`);
