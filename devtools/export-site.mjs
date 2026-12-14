// Replace dist/pages with the site: one prerendered page per route, a 404
// fallback, a Markdown twin of each model page, and the sitemap, robots.txt,
// llms.txt, llms-full.txt and catalog.json.
// Unknown paths depend on the static host serving the 404 fallback.
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';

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
const { catalog, modelMedia, routes } = await import('../site/render.js');
const site = new URL('../site/', import.meta.url);
const output = new URL('../dist/pages/', import.meta.url);
const shell = await readFile(new URL('index.html', site), 'utf8');
// Build every page before touching the previous export.
const pages = routes.map(path => [path, prerender(shell, path)]);
const notFound = prerender(shell, '/404');
const markdown = catalog.map(item => [item.href, modelMarkdown(item, readmes)]);
const fullText = llmsFullText(readmes);

// Faststart needs a seekable output. Finish encoding before touching the last good build.
const spin = 'assets/hero/siam-spin.mp4';
const videoDir = await mkdtemp(join(tmpdir(), 'medmlx-video-'));
let rotation;
try {
  const target = join(videoDir, 'siam-spin.mp4');
  execFileSync('ffmpeg', [
    '-nostdin', '-v', 'error', '-i', fileURLToPath(new URL(spin, site)), '-an', '-map_metadata', '-1',
    '-c:v', 'libx264', '-preset', 'slow', '-threads', '4', '-crf', '23', '-g', '30',
    '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709',
    '-color_trc', 'bt709', '-color_range', 'tv', '-movflags', '+faststart', target,
  ]);
  rotation = await readFile(target);
} finally {
  await rm(videoDir, { recursive: true, force: true });
}

// Encode the largest first-screen stills for delivery at their original dimensions.
// Keep the lossless inputs for figure generation and finish encoding before replacing the export.
const stills = [
  ...Object.entries(modelMedia).flatMap(([slug, media]) => {
    const base = `catalog-${slug}`;
    return [base, `${base}-compact`, ...(media.portrait ? [`${base}-portrait`] : [])];
  }),
  ...Object.values(modelMedia).filter(media => media.spin).map(media => `${media.spin}-poster`),
  'flexible-unet-mlx-original', 'flexible-unet-mlx-output', 'medgemma-chest', 'featured-xray',
].map(name => {
  const path = `assets/hero/${name}.webp`;
  const bytes = execFileSync('cwebp', [
    '-quiet', '-q', '93', '-sharp_yuv', '-m', '6', fileURLToPath(new URL(path, site)), '-o', '-',
  ]);
  return { path, bytes };
});

await rm(output, { recursive: true, force: true });
// Asset notes (README.md) document the repository; they are not site pages.
await cp(site, output, { recursive: true, filter: source => !source.endsWith('README.md') });
await writeFile(new URL(spin, output), rotation);
for (const { path, bytes } of stills) await writeFile(new URL(path, output), bytes);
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
