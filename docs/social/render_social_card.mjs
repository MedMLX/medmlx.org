// Render the catalog-based social cards or the shared profile gallery.
// Render with headless Chrome and the fonts specified by each template:
//   node docs/social/render_social_card.mjs "$CHROME" [card name]
import { catalog, modelMedia } from '../../site/render.js';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const chrome = process.argv[2] || process.env.CHROME;
if (!chrome) throw new Error('Pass the Chrome or chrome-headless-shell executable, or set CHROME');
const card = process.argv[3] || 'models';
const gallery = card === 'gallery';
const [width, height] = gallery ? [1800, 2040] : [1200, 630];
if (gallery && !process.argv[4]) throw new Error('Specify the output gallery.jpg path');
// The remaining previews use separate artwork. Never overwrite it with a catalog still.
const catalogCards = new Set(['biomedclip-mlx', 'nninteractive-mlx', 'unigradicon-mlx']);
const models = catalog.filter(item => catalogCards.has(item.slug));
const selected = card === 'models' ? models : models.filter(item => item.slug === card);
if (!selected.length && !gallery) throw new Error(`No catalog template for ${card}. See site/assets/hero/README.md#link-previews.`);
const profile = await mkdtemp(path.join(os.tmpdir(), 'medmlx-card-'));
const port = 9350;
const browser = spawn(chrome, [`--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
  '--headless=new', '--disable-gpu', '--hide-scrollbars', '--allow-file-access-from-files', 'about:blank'], { stdio: 'ignore' });
const closed = new Promise(resolve => browser.once('close', resolve));
try {
  await once(browser, 'spawn');
  let targets;
  for (let i = 0; i < 50 && !targets; i++) {
    try { targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); } catch { await sleep(100); }
  }
  if (!targets) throw new Error(`Chrome did not start: ${chrome}`);
  const socket = new WebSocket(targets.find(target => target.type === 'page').webSocketDebuggerUrl);
  await new Promise(resolve => socket.addEventListener('open', resolve, { once: true }));
  let id = 0;
  const pending = new Map();
  socket.addEventListener('message', event => {
    const message = JSON.parse(event.data);
    pending.get(message.id)?.(message);
  });
  const send = (method, params = {}) => new Promise(resolve => {
    pending.set(++id, resolve);
    socket.send(JSON.stringify({ id, method, params }));
  });
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  const template = gallery ? 'gallery' : 'model';
  await send('Page.navigate', { url: pathToFileURL(path.join(here, `${template}.html`)).href });
  await sleep(1500);
  async function capture(name) {
    const output = gallery ? path.resolve(process.argv[4]) : path.resolve(here, `../../site/assets/brand/${name}.png`);
    const ready = await send('Runtime.evaluate', {
      expression: 'Promise.all([document.fonts.ready, ...Array.from(document.images, image => image.decode())]).then(() => true)',
      awaitPromise: true,
    });
    if (!ready.result?.result?.value) throw new Error(`Failed to load assets for ${name}`);
    const encoding = gallery ? { format: 'jpeg', quality: 95 } : { format: 'png' };
    const shot = await send('Page.captureScreenshot', { ...encoding, clip: { x: 0, y: 0, width, height, scale: 1 } });
    await writeFile(output, Buffer.from(shot.result.data, 'base64'));
    console.log(`Wrote ${path.relative(process.cwd(), output)}`);
  }
  if (gallery) await capture(card);
  for (const { slug, name } of selected) {
    const { previewTask: task, portrait } = modelMedia[slug];
    const image = `catalog-${slug}`;
    const expression = `renderModel(${JSON.stringify({ name, task, image, portrait: Boolean(portrait) })})`;
    const { result } = await send('Runtime.evaluate', { expression, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception.description);
    await capture(slug);
  }
  socket.close();
} finally {
  // Remove the profile only after Chrome has exited and released it.
  if (browser.pid && browser.exitCode === null && browser.signalCode === null) browser.kill();
  await closed;
  await rm(profile, { recursive: true, force: true });
}
