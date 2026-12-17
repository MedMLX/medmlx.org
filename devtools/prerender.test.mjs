// The exported pages carry their own metadata and content, and the agent files
// match the catalog the site renders.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { PNG } from 'pngjs';
import { catalogJson, llmsFullText, llmsText, markdownUrl, modelMarkdown, prerender, robots, sitemap } from './prerender.mjs';
import { bibtex, cardModels, catalog, matchesModel, route, routes, siteUrl } from '../site/render.js';
import { indexedVersions, registeredModels } from '../site/model-index.js';
import {
  claudeConnectCommand, codexConnectCommand, jsonConnectConfig, medmlxInstallCommand,
  medmlxSetupCommand, releases, sampleCtCommand, sampleCtRunCommand, uvInstallCommand,
} from '../site/releases.js';
import { cliCommands, pythonFunctions } from '../site/developer.js';
import { mcpTools } from '../site/mcp.js';
import { modelCards } from '../site/model-cards.js';
import { runCommand, runExamples } from '../site/models.js';

const shell = readFileSync(new URL('../site/index.html', import.meta.url), 'utf8');
const tag = (html, pattern) => html.match(pattern)?.[1];
const text = value => value.replace(/<\/?span[^>]*>/g, '').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));

test('every route prerenders with its own title, description, canonical URL and content', () => {
  const titles = new Set();
  for (const path of routes) {
    const html = prerender(shell, path);
    const title = tag(html, /<title>([^<]*)<\/title>/);
    assert.ok(!titles.has(title), `duplicate title ${title}`);
    titles.add(title);
    assert.equal(tag(html, /<link rel="canonical" href="([^"]*)">/), `${siteUrl}${path}`);
    assert.equal(tag(html, /<meta property="og:url" content="([^"]*)">/), `${siteUrl}${path}`);
    assert.ok(tag(html, /<meta name="description" content="([^"]{40,160})">/), `description length on ${path}`);
    assert.equal(tag(html, /<meta name="robots" content="([^"]*)">/), 'index, follow');
    assert.equal(tag(html, /<main id="main" tabindex="-1" data-path="([^"]+)">/), path.replace(/\/+$/, '') || '/');
    assert.match(html, /<main id="main" tabindex="-1" data-path="[^"]+">\s*<(section|div) /, `main content on ${path}`);
    const data = tag(html, /<script type="application\/ld\+json" id="structured-data">([^<]*)<\/script>/);
    assert.equal(JSON.parse(data)['@context'], 'https://schema.org');
  }
});

test('homepage and model previews match their metadata and leave a black lower margin under the type', () => {
  const previews = new Set();
  for (const path of ['/', ...catalog.map(item => item.href)]) {
    const html = prerender(shell, path);
    const image = tag(html, /<meta property="og:image" content="([^"]*)">/);
    assert.ok(image.startsWith(`${siteUrl}/assets/brand/`), path);
    assert.ok(!previews.has(image), `shared preview on ${path}`);
    previews.add(image);
    const png = readFileSync(new URL(`../site${image.slice(siteUrl.length)}`, import.meta.url));
    const { width, height, data } = PNG.sync.read(png);
    assert.equal(width, Number(tag(html, /property="og:image:width" content="(\d+)"/)));
    assert.equal(height, Number(tag(html, /property="og:image:height" content="(\d+)"/)));
    // Check the artwork itself, including lettering converted to vector outlines.
    const black = Buffer.alloc(300 * 4, Buffer.from([0, 0, 0, 255]));
    for (let y = height - 100; y < height; y++) {
      const start = y * width * 4;
      assert.ok(data.subarray(start, start + black.length).equals(black), `${path} preview margin at row ${y}`);
    }
  }
});

test('the catalog pairs each gallery caption with its list description in display order', () => {
  const html = prerender(shell, '/models/');
  const rows = [...html.matchAll(/<li class="catalog-item"[^>]*>([\s\S]*?)<details class="install-details">/g)];
  assert.equal(rows.length, catalog.length);
  for (const [, row] of rows) {
    assert.ok(tag(row, /class="gallery-caption">([^<]+)<\/p>/)?.trim(), row);
    assert.ok(tag(row, /class="list-description">([^<]+)<\/p>/)?.trim(), row);
  }
  assert.deepEqual(rows.slice(0, 8).map(([, row]) => tag(row, /<h3><a [^>]+>([^<]+)<\/a>/)), [
    'SynthSeg', 'TotalSegmentator', 'SIAM', 'MuscleMap', 'SegResNet', 'UNesT', 'MLX-Segment-CT', 'SwinUNETR',
  ]);
});

test('mobile catalog thumbnails have local lossless sources sized for the crop', () => {
  const html = prerender(shell, '/models/');
  const thumbs = [...html.matchAll(/<a class="catalog-thumb( portrait)?"[^>]*>([\s\S]*?)<\/a>/g)];
  assert.equal(thumbs.length, catalog.length);
  for (const [, portrait, picture] of thumbs) {
    const srcset = tag(picture, /<source media="\(max-width: 580px\)[^"]*"[^>]*srcset="([^"]+)"/);
    assert.ok(srcset, picture);
    const candidates = srcset.split(', ');
    assert.equal(candidates.length, portrait ? 2 : 1);
    for (const candidate of candidates) {
      const [path, width] = candidate.split(' ');
      const webp = readFileSync(new URL(`../site${path}`, import.meta.url));
      assert.equal(webp.toString('ascii', 12, 16), 'VP8L', path);
      // Lossless WebP stores width minus one in the first 14 bits after the signature.
      const pixels = (webp.readUInt16LE(21) & 0x3fff) + 1;
      if (width) assert.equal(width, `${pixels}w`, path);
      else assert.ok(pixels <= 432, path);
    }
  }
});

test('the task gallery links every scan to its catalog filter', () => {
  const home = prerender(shell, '/');
  for (const task of new Set(catalog.map(item => item.task))) {
    const link = `href="/models/?task=${encodeURIComponent(task)}"`;
    const card = home.split(link)[1]?.split('</a>')[0];
    assert.ok(card?.includes(`<h3>${task}</h3>`), task);
    if (task === 'Quantitative imaging') {
      assert.ok(card.includes('src="/assets/hero/catalog-mlxradiomics.webp"'));
      continue;
    }
    const clip = tag(card, /<video muted loop playsinline [^>]*data-src="(\/assets\/hero\/[\w-]+)\.mp4"/);
    assert.ok(clip, task);
    assert.ok(card.includes(`<img class="task-image" src="${clip}-poster.webp"`), task);
  }
});

test('Merlin shows the two feature channels as an automatic inline loop', () => {
  const page = prerender(shell, '/models/merlin-mlx/');
  const loop = tag(page, /<figure class="page-media" data-autoplay-loop>([\s\S]*?)<\/figure>/);
  assert.match(loop, /<video [^>]*muted loop playsinline/);
  assert.match(loop, /poster="\/assets\/hero\/merlin-features-poster\.webp"/);
  assert.match(loop, /data-src="\/assets\/hero\/merlin-features\.mp4"/);
});

test('turntables keep source attribution and the controls for each available view', () => {
  for (const [slug, second] of [['totalsegmentator-mlx', 'slices'], ['siam', 'slices'],
    ['musclemap-mlx', 'hip'], ['mlx-segment-ct'], ['segresnet-mlx']]) {
    const html = prerender(shell, `/models/${slug}/`);
    assert.match(html, /class="image-source"><a href="\/assets\/hero\/credits.html">[^<]+ · Image credits/);
    assert.match(html, /data-scrub="turn"/);
    assert.match(html, /Drag to rotate/);
    if (second) assert.ok(html.includes(`data-view="${second}"`), slug);
  }
});

test('MedGemma quotes the model under the full chest radiograph', () => {
  const html = prerender(shell, '/models/med-vlm-mlx/');
  assert.match(html, /medgemma-chest\.webp"[^>]*>\s*<figcaption>\s*<q>Overall, this is a normal chest radiograph\.<\/q>\s*<span>MedGemma 1\.5 4B/);
});

test('model comparisons expose the labeled CT pair and interactive mask sliders', () => {
  const kidney = prerender(shell, '/models/lesiondiffusion-mlx/');
  const pair = tag(kidney, /comparison-pair">([\s\S]*?)<\/figure>/);
  assert.match(pair, /Original CT<img src="\/assets\/hero\/lesiondiffusion-mlx-original\.webp"/);
  assert.match(pair, /Synthetic lesion<img src="\/assets\/hero\/lesiondiffusion-mlx-output\.webp"/);
  for (const slug of ['sam3-mlx', 'flexible-unet-mlx']) {
    assert.match(prerender(shell, `/models/${slug}/`), /type="range"[^>]*data-comparison-slider/);
  }
});

test('every catalog entry has a page in the route list', () => {
  for (const item of catalog) assert.ok(routes.includes(item.href), item.href);
  assert.equal(new Set(routes).size, routes.length);
});

test('every model offers both run methods with the exact reviewed commands and prompt', () => {
  for (const item of catalog) {
    const html = prerender(shell, item.href);
    const run = runExamples[item.slug];
    const commands = [...html.matchAll(/<code id="(model-[a-z]+-command)">([\s\S]*?)<\/code>/g)];
    const lines = commands.map(([, id, command]) => {
      assert.ok(html.includes(`data-copy="${id}"`), id);
      return text(command);
    });
    const prompt = tag(html, /<code id="agent-prompt">([\s\S]*?)<\/code>/);
    assert.deepEqual(lines, item.slug === 'mlxradiomics' ? runCommand(run).split('\n') : [runCommand(run)], item.slug);
    assert.equal(text(prompt), run.prompt, item.slug);
    assert.match(html, /value="terminal" aria-controls="run-terminal" checked/);
    assert.match(html, /value="agent" aria-controls="run-agent"/);
    assert.match(html, /class="container page-head with-media showcase"/);
    assert.match(html, /href="\/assets\/hero\/credits.html"/);
  }
});

test('every runtime card exposes its reviewed source, limits and resource evidence without a browser', () => {
  for (const item of catalog) {
    const body = String(route(item.href.replace(/\/$/, '')).body);
    assert.match(body, /Model card/);
    assert.ok(body.includes(item.source), item.distribution);
    const card = modelCards[item.slug];
    assert.equal(card.version, item.version);
    if (card.limitations.length) {
      assert.match(body, /Before you run[\s\S]+id="run-terminal"/, item.slug);
    }
    if (card.measurements.some(fact => fact.table)) {
      assert.match(body, /href="#downloads"[\s\S]+id="run-terminal"[\s\S]+id="downloads"/, item.slug);
    }
    assert.match(body, /License and terms/);
    for (const weight of card.weights) assert.ok(body.includes(weight.url));
    for (const row of card.measurements.flatMap(fact => fact.table ?? [])) assert.ok(body.includes(row.peak), `${item.slug} ${row.model}`);
  }
  const generation = String(route('/models/mlx-generate-ctmr').body);
  assert.match(generation, /General MRI generates T1 only/);
});

test('memory and download bars use separate scales and keep the measurements with their inputs', () => {
  const body = prerender(shell, '/models/nnunet-mlx/');
  const comparison = metric => tag(body, new RegExp(`id="compare-${metric}"[^>]*>([\\s\\S]*?)</ul>`));
  const bars = panel => [...panel.matchAll(/<rect width="([\d.]+)%"/g)].map(match => Number(match[1]));
  const rows = modelCards['nnunet-mlx'].measurements.find(fact => fact.table).table;
  const peaks = comparison('peak');
  const downloads = comparison('download');
  for (const [i, row] of rows.entries()) {
    const peak = peaks.split('<li>')[i + 1].split('</li>')[0];
    assert.ok(peak.includes(row.model) && peak.includes(row.peak) && peak.includes(row.input));
    const weight = modelCards['nnunet-mlx'].weights[row.weight];
    const download = downloads.split('<li>')[i + 1].split('</li>')[0];
    assert.ok(download.includes(row.model) && download.includes(weight.url) && download.includes(weight.size));
  }
  assert.ok(Math.abs(bars(peaks)[0] - 100 * 5.6 / 9.9) < 1e-6);
  assert.ok(Math.abs(bars(downloads)[0] - 100 * 0.1 / 20.4) < 1e-6);
  const medsam = prerender(shell, '/models/medsam2-mlx/');
  assert.equal(bars(tag(medsam, /id="compare-peak"[^>]*>([\s\S]*?)<\/ul>/)).length, 1, 'only the measured model has a bar');
});

test('model cards render summaries safely and keep supporting excerpts out of the page', () => {
  const card = modelCards['fdg-pet-ct-mlx'];
  const original = card.limitations;
  try {
    card.limitations = [{
      text: 'Use `ct.nii.gz`; <img src=x onerror=alert(1)> [source](https://example.org/)',
      sources: ['Implementation details retained for source verification only.'],
    }];
    const body = String(route('/models/fdg-pet-ct-mlx').body);
    assert.match(body, /<code>ct.nii.gz<\/code>/);
    assert.match(body, /<a href="https:\/\/example.org\/">source<\/a>/);
    assert.doesNotMatch(body, /<img src=x/);
    assert.match(body, /&#60;img src=x/);
    assert.doesNotMatch(body, /Implementation details retained/);
  } finally {
    card.limitations = original;
  }
});

test('catalog matches runtime IDs, scan types and anatomy with the task filter applied separately', () => {
  const body = String(route('/models').body);
  const rows = [...body.matchAll(/data-search="([^"]+)"[\s\S]*?href="\/models\/([^/]+)\/"/g)];
  assert.equal(rows.length, catalog.length);
  const search = query => rows.filter(([, index]) => matchesModel(index, query)).map(([, , slug]) => slug);
  assert.deepEqual(search('segresnet-renal-cect'), ['segresnet-mlx']);
  assert.deepEqual(search('mlx-segment-ct'), ['mlx-segment-ct']);
  assert.deepEqual(search('kidney CT tumor'), ['segresnet-mlx']);
  assert.deepEqual(search('VISTA3D'), ['mlx-segment-ct']);
  assert.deepEqual(search('MRI brain'), search('brain MR'));
  assert.ok(search('brain MRI').includes('synthseg-mlx'));
  assert.ok(!search('CT').includes('flexray-mlx'));
  assert.deepEqual(search('X-ray'), search('xray'));
  assert.equal(search('').length, catalog.length);
});

test('catalog search finds every registered model on its card and lists the matching models', () => {
  const pinned = Object.entries(releases).filter(([name]) => name !== 'medmlx');
  assert.deepEqual(indexedVersions, Object.fromEntries(pinned.map(([name, { version }]) => [name, version])));
  const ids = Object.values(registeredModels).flat().map(([id]) => id);
  const listed = catalog.flatMap(item => cardModels(item).map(([id]) => id));
  assert.deepEqual([...listed].sort(), [...ids].sort());
  const body = String(route('/models').body);
  const cards = new Map([...body.matchAll(/data-search="([^"]+)"[\s\S]*?href="\/models\/([^/]+)\/"/g)]
    .map(([, index, slug]) => [slug, index]));
  // A card shows when its own text matches or when it lists a model that does.
  const search = query => catalog.filter(item => matchesModel(cards.get(item.slug), query)
    || cardModels(item).some(([, , , words]) => matchesModel(words, query))).map(item => item.slug);
  const models = (slug, query) => cardModels(catalog.find(item => item.slug === slug))
    .filter(([, , , words]) => matchesModel(words, query)).map(([id]) => id);
  for (const item of catalog) for (const [id] of cardModels(item)) assert.ok(search(id).includes(item.slug), id);
  assert.ok(models('nnunet-mlx', 'portal vein').includes('nnunet-veela'));
  assert.ok(models('nnunet-mlx', 'prostate').includes('nnunet-promise12'));
  assert.deepEqual(search('siam-v4'), ['siam']);
  assert.match(body, /<li data-model="nnunet veela [^"]*">VEELA<\/li>/);
});

test('both abdominal 3D views expose a poster and a draggable 60 fps turntable', () => {
  for (const [slug, stem] of [['segresnet-mlx', 'segresnet'], ['mlx-segment-ct', 'vista']]) {
    const body = prerender(shell, `/models/${slug}/`);
    assert.match(body, /data-scrub="turn" data-fps="60"/);
    for (const suffix of ['-poster.webp', '.mp4']) {
      const path = `/assets/hero/${stem}-spin${suffix}`;
      assert.ok(body.includes(path));
      assert.ok(readFileSync(new URL(`../site${path}`, import.meta.url)).length);
    }
  }
});

test('catalog URLs restore search text and task selection when revisited', () => {
  assert.match(String(route('/models').body), /name="view" value="gallery"[^>]* checked/);
  const body = String(route('/models', '?q=SynthSeg&task=Segmentation&view=list').body);
  assert.match(body, /name="view" value="list"[^>]* checked/);
  assert.match(body, /id="model-search"[^>]*value="SynthSeg"/);
  assert.match(body, /name="task" value="Segmentation"\s+checked/);
  assert.match(body, /<option value="Segmentation" selected>/);
});

test('the setup guide preserves every reviewed shell command and client configuration', () => {
  const html = prerender(shell, '/get-started/');
  const commands = new Map([...html.matchAll(/<code id="([^"]+)">([\s\S]*?)<\/code>/g)]
    .map(([, id, content]) => [id, text(content)]));
  for (const [id, expected] of [
    ['uv-install-command', uvInstallCommand], ['medmlx-install-command', medmlxInstallCommand],
    ['sample-ct-command', sampleCtCommand], ['medmlx-run-command', sampleCtRunCommand],
    ['medmlx-setup-command', medmlxSetupCommand], ['claude-connect-command', claudeConnectCommand],
    ['codex-connect-command', codexConnectCommand], ['json-connect-config', jsonConnectConfig],
  ]) {
    assert.equal(commands.get(id), expected, id);
    assert.ok(html.includes(`data-copy="${id}"`), id);
  }
  assert.match(html, /id="connect-agent"[^>]*>[\s\S]*?aria-controls="run-agent"/);
});

test('a streamed spin URL changes with the video it serves', () => {
  const html = prerender(shell, '/models/siam/');
  const version = tag(html, /data-src="\/assets\/hero\/siam-spin\.mp4\?v=([0-9a-f]+)"/);
  const video = readFileSync(new URL('../site/assets/hero/siam-spin.mp4', import.meta.url));
  assert.equal(version, createHash('sha256').update(video).digest('hex').slice(0, 8));
});

test('the community example links to a requested model with both views', () => {
  const html = prerender(shell, '/community/');
  const example = tag(html, /class="community-example" href="([^"]+)"/);
  assert.ok(catalog.find(model => model.href === example)?.request);
  assert.match(html, /siam-slices-poster.webp/);
  assert.match(html, /siam-spin-poster.webp/);
});

test('all MCP guide navigation links have a destination on the page', () => {
  const html = prerender(shell, '/mcp/');
  const sections = tag(html, /<details class="mcp-sections"[^>]*>([\s\S]*?)<\/details>/);
  assert.ok(sections.includes('On this page'));
  assert.match(sections, /href="#connect"[\s\S]+href="#run"[\s\S]+href="#tools"/);
  assert.match(html, /id="connect"[\s\S]+id="run"[\s\S]+id="tools"/);
  const links = [...html.matchAll(/href="#([^"]+)"/g)];
  assert.ok(links.length);
  for (const [, id] of links) assert.ok(html.includes(`id="${id}"`), id);
});

test('related previews link distinct models from the same task and use their own thumbnails', () => {
  for (const item of catalog) {
    const peers = catalog.filter(other => other.task === item.task && other !== item);
    if (!peers.length) continue;
    const body = String(route(item.href.slice(0, -1)).body);
    const section = tag(body, /class="detail-section related-models">([\s\S]+?)<\/section>/);
    assert.ok(section, item.name);
    const links = [...section.matchAll(/<li><a href="([^"]+)" data-route>\s*<img src="([^"]+)"/g)];
    assert.equal(links.length, Math.min(4, peers.length), item.name);
    assert.equal(new Set(links.map(link => link[1])).size, links.length);
    for (const [, href, src] of links) {
      const peer = peers.find(other => other.href === href);
      assert.ok(peer, href);
      assert.equal(src, `/assets/hero/catalog-${peer.slug}-compact.webp`);
    }
    if (peers.length > 4) {
      assert.ok(section.includes(`href="/models/?task=${encodeURIComponent(item.task)}"`));
      assert.ok(section.includes(`All ${peers.length + 1} models`));
    }
  }
});

test('About links the SIAM image and keeps the full citation available for copying', () => {
  const body = prerender(shell, '/about/');
  assert.match(body, /href="\/models\/siam\/" data-route>\s*<img src="\/assets\/hero\/siam-spin-poster.webp"/);
  assert.match(body, /class="lab-credit"[\s\S]+id="article-title"/);
  assert.match(body, /data-copy="article-bibtex">Copy BibTeX/);
  assert.equal(tag(body, /<pre id="article-bibtex">([\s\S]+?)<\/pre>/), bibtex);
});

test('the 404 page is not indexed and has no canonical URL', () => {
  const html = prerender(shell, '/404');
  assert.equal(tag(html, /<meta name="robots" content="([^"]*)">/), 'noindex');
  assert.doesNotMatch(html, /rel="canonical"/);
  assert.match(html, /<h1>Page not found<\/h1>/);
});

test('the sitemap lists every route and robots.txt points to it', () => {
  const xml = sitemap();
  assert.equal(xml.match(/<loc>/g).length, routes.length);
  assert.match(robots(), new RegExp(`Sitemap: ${siteUrl}/sitemap.xml`));
});

test('llms.txt and catalog.json carry every runtime with its verified install command', () => {
  const text = llmsText();
  const data = JSON.parse(catalogJson());
  assert.equal(data.models.length, catalog.length);
  let totalRegistered = 0;
  for (const item of catalog) {
    assert.ok(text.includes(`${siteUrl}${item.href}`), item.name);
    assert.ok(text.includes(markdownUrl(item)), item.name);
    for (const line of item.install.split('\n')) assert.ok(text.includes(`        ${line}`), `${item.name}: ${line}`);
    const record = data.models.find(model => model.page === `${siteUrl}${item.href}`);
    assert.equal(record.install, item.install);
    assert.equal(record.models.length, cardModels(item).length, item.slug);
    totalRegistered += record.models.length;
  }
  assert.equal(totalRegistered, 145);
  const nnunet = data.models.find(model => model.page === `${siteUrl}/models/nnunet-mlx/`);
  assert.ok(nnunet.models.some(model => model.id === 'nnunet-promise12'));
  assert.ok(nnunet.models.some(model => model.id === 'nnunet-aortaseg2024'));
  const totalseg = data.models.find(model => model.page === `${siteUrl}/models/totalsegmentator-mlx/`);
  assert.ok(totalseg.models.some(model => model.id === 'totalsegmentator-cerebral-bleed'));
  assert.ok(totalseg.models.some(model => model.id === 'totalsegmentator-liver-segments'));
});

test('Markdown model pages and llms-full.txt carry each package README from its release tag', () => {
  const readmes = Object.fromEntries(Object.keys(releases).map(name => [name, { path: 'README.md', text: `# ${name} release README\n` }]));
  for (const item of catalog) {
    const text = modelMarkdown(item, readmes);
    assert.ok(text.includes(`# ${item.distribution} release README`), item.slug);
    assert.ok(text.includes(`source: "${item.source.replace('/tree/', '/blob/')}/README.md"`), item.slug);
  }
  const full = llmsFullText(readmes);
  for (const name of new Set(['medmlx', ...catalog.map(item => item.distribution)])) {
    assert.equal(full.split(`# ${name} release README`).length, 2, name);
  }
  assert.ok(full.includes('# Published MedMLX models'));
  for (const modelId of ['nnunet-promise12', 'nnunet-aortaseg2024', 'totalsegmentator-cerebral-bleed', 'totalsegmentator-liver-segments']) {
    assert.ok(full.includes(`\`${modelId}\``), modelId);
  }
  const { 'segresnet-mlx': _, ...missing } = readmes;
  assert.throws(() => llmsFullText(missing), /segresnet-mlx: the release check returned no README/);
});

test('/cli/, /python/, and /mcp/ render all reviewed medmlx 0.14.0 commands, functions and tools', () => {
  const cliHtml = prerender(shell, '/cli/');
  assert.equal(cliCommands.length, 21);
  for (const [name] of cliCommands) {
    assert.ok(cliHtml.includes(`<code class="tool-name">medmlx ${name}</code>`), `cli: ${name}`);
  }
  assert.ok(cliHtml.includes('--http'));
  assert.ok(cliHtml.includes('--format json'));
  const cliGrid = tag(cliHtml, /<section class="guide-section" id="commands"[\s\S]*?<ul class="tool-grid">([\s\S]*?)<\/ul>/);
  assert.ok(!cliGrid.includes('`'), 'CLI descriptions must render backticks as <code> elements');

  const pythonHtml = prerender(shell, '/python/');
  assert.equal(pythonFunctions.length, 26);
  for (const [name] of pythonFunctions) {
    assert.ok(pythonHtml.includes(`<code class="tool-name">medmlx.${name}</code>`), `python: ${name}`);
  }
  const pythonGrid = tag(pythonHtml, /<section class="guide-section" id="functions"[\s\S]*?<ul class="tool-grid">([\s\S]*?)<\/ul>/);
  assert.ok(!pythonGrid.includes('`'), 'Python descriptions must render backticks as <code> elements');

  const mcpHtml = prerender(shell, '/mcp/');
  assert.equal(mcpTools.length, 25);
  for (const [name] of mcpTools) {
    assert.ok(mcpHtml.includes(`<code class="tool-name">${name}</code>`), `mcp: ${name}`);
  }
});
