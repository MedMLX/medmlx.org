// Compare published media with what the site renders, including lazy and responsive views.
import { readFileSync } from 'node:fs';
import { prerender } from './prerender.mjs';
import { catalog, siteUrl } from '../site/render.js';

const HERO = '/assets/hero/';
const mediaRoutes = ['/', '/models/', ...catalog.filter(item => item.internal).map(item => item.href)];
const shell = readFileSync(new URL('../site/index.html', import.meta.url), 'utf8');

// These tags come from the same templates on both sides. Keep placement order,
// but ignore attribute order, prose and scripts added by the hosting service.
export function extractHeroMedia(html) {
  const cleaned = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
  const refs = [];
  for (const [, tag, fields] of cleaned.matchAll(/<(img|source|video|canvas|link)\b([^>]*)>/g)) {
    const attrs = Object.fromEntries([...fields.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, k, v]) => [k, v]));
    if (tag === 'link' && attrs.rel !== 'preload') continue;
    for (const attr of tag === 'link' ? ['href'] : ['src', 'data-src', 'poster', 'srcset']) {
      if (!attrs[attr]) continue;
      for (const part of attrs[attr].split(',')) {
        const [path, ...size] = part.trim().split(/\s+/);
        if (path.startsWith(HERO)) refs.push({ path, label: [tag, attr, path, ...size].join(' ') });
      }
    }
  }
  return refs;
}

export function diffHeroMedia(expected, observed) {
  if (!expected.length || !observed.length) return 'missing hero media';
  for (let i = 0; i < Math.max(expected.length, observed.length); i++) {
    if (expected[i]?.label !== observed[i]?.label) {
      return `expected ${expected[i]?.label ?? '(none)'}, observed ${observed[i]?.label ?? '(none)'}`;
    }
  }
  return null;
}

async function fetchLive(path, accept) {
  const url = new URL(path, siteUrl);
  if (url.origin !== siteUrl) throw new Error('Unexpected media origin');
  const response = await fetch(url, {
    redirect: 'manual', headers: { accept }, signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response;
}

async function checkLiveMedia(verifyFiles) {
  const files = new Set();
  const failures = [];
  for (const path of mediaRoutes) {
    const expected = extractHeroMedia(prerender(shell, path));
    for (const ref of expected) files.add(ref.path);
    try {
      const html = await (await fetchLive(path, 'text/html')).text();
      const diff = diffHeroMedia(expected, extractHeroMedia(html));
      if (diff) failures.push(`${path}: ${diff}`);
    } catch (error) {
      failures.push(`${path}: ${error.message}`);
    }
  }

  // The exporter re-encodes some files. Compare delivery bytes, not the lossless inputs.
  if (verifyFiles) {
    for (const path of files) {
      try {
        const expected = readFileSync(new URL(`../dist/pages${path.split('?')[0]}`, import.meta.url));
        const bytes = await (await fetchLive(path, '*/*')).arrayBuffer();
        if (!expected.equals(new Uint8Array(bytes))) failures.push(`${path}: differs from the export`);
      } catch (error) {
        failures.push(`${path}: ${error.message}`);
      }
    }
  }
  if (failures.length) {
    console.error(failures.join('\n'));
    process.exitCode = 1;
  } else {
    const detail = verifyFiles ? ` and ${files.size} files` : '';
    console.log(`Verified media on ${mediaRoutes.length} routes${detail} at ${siteUrl}`);
  }
}

if (import.meta.main) await checkLiveMedia(process.argv.includes('--assets'));
