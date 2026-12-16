import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { prerender } from './prerender.mjs';
import { diffHeroMedia, extractHeroMedia } from './check-media.mjs';

const shell = readFileSync(new URL('../site/index.html', import.meta.url), 'utf8');
const radiomics = '/assets/hero/catalog-mlxradiomics.webp';

test('the Radiomics guide leads with the same entropy maps as its task card and catalog entry', () => {
  const [home, models, page] = ['/', '/models/', '/models/mlxradiomics/'].map(path => prerender(shell, path));
  const task = home.split('href="/models/?task=Quantitative%20imaging"')[1].split('</a>')[0];
  const thumb = models.split('class="catalog-thumb" href="/models/mlxradiomics/"')[1].split('</a>')[0];
  const figure = page.match(/<figure class="page-media">([\s\S]*?)<\/figure>/)[1];
  assert.deepEqual(extractHeroMedia(task).map(ref => ref.path), [radiomics]);
  assert.equal(extractHeroMedia(thumb).find(ref => ref.label.startsWith('img src ')).path, radiomics);
  assert.deepEqual(extractHeroMedia(figure).map(ref => ref.label), [`img src ${radiomics}`]);
  assert.match(figure.trim(), /^<img class="page-media-visual" (?![^>]*\shidden\b)/);
});

test('live media checks distinguish the poster, clip and responsive image from other assets', () => {
  const clip = '<video poster="/assets/hero/paired-spin-poster.webp" data-src="/assets/hero/paired-spin.mp4"></video>';
  const picture = `<source srcset="${radiomics} 432w, /assets/hero/catalog-siam.webp 672w">`;
  const expected = extractHeroMedia(clip + picture);
  const equivalent = '<video data-src="/assets/hero/paired-spin.mp4" poster="/assets/hero/paired-spin-poster.webp"></video>';
  assert.equal(diffHeroMedia(expected, extractHeroMedia(equivalent + '<!--' + clip + '-->' + picture)), null);
  for (const [before, after] of [
    ['paired-spin-poster.webp', 'totalseg-spin-poster.webp'],
    ['paired-spin.mp4', 'totalseg-spin.mp4'],
    ['catalog-siam.webp', 'catalog-musclemap-mlx.webp'],
  ]) {
    const diff = diffHeroMedia(expected, extractHeroMedia((clip + picture).replace(before, after)));
    assert.ok(diff.includes(before) && diff.includes(after), diff);
  }
  assert.ok(diffHeroMedia(expected, extractHeroMedia('<main></main>')));
});
