// Check the homepage and gallery in Chrome at desktop and phone sizes.
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { PNG } from 'pngjs';
import { Builder, By, Key } from 'selenium-webdriver';
import chrome from 'selenium-webdriver/chrome.js';

const heroImages = new Map([
  ['/models/synthseg-mlx/', 'synthseg-cortex'],
  ['/models/totalsegmentator-mlx/', 'totalseg-spin-poster'],
  ['/models/siam/', 'siam-spin-poster'],
  ['/models/musclemap-mlx/', 'musclemap-spin-poster'],
  ['/models/segresnet-mlx/', 'segresnet-spin-poster'],
]);

const driver = await new Builder().disableEnvironmentOverrides().forBrowser('chrome')
  .setChromeOptions(new chrome.Options().addArguments('--headless=new', '--disable-gpu-compositing', '--use-angle=swiftshader')).build();
try {
  const url = process.env.FILM_URL || 'https://medmlx.org/';
  console.log('Headless Chrome', (await driver.getCapabilities()).get('browserVersion'), url);
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    await driver.sendDevToolsCommand('Emulation.setDeviceMetricsOverride', {
      width, height, deviceScaleFactor: 1, mobile: width === 390,
    });
    await driver.get('about:blank');
    await driver.get(url);
    let changedAt = Date.now();
    const first = await checkHero();
    assert.equal(first, '/models/synthseg-mlx/', 'Start each visit with the SynthSeg brain');
    const seen = [first];
    let previous = first;
    for (let i = 1; i <= heroImages.size; i++) {
      await driver.wait(() => driver.executeScript(() => {
        const links = [...document.querySelectorAll('.hero-media a')];
        return links.length === 2 && links.filter(link => !link.inert).length === 1
          && links.every(link => {
            const opacity = Number(getComputedStyle(link).opacity);
            return opacity > 0.02 && opacity < 0.98;
          });
      }), 8000, 'Hero did not fade between models with one active link', 60);
      const elapsed = Date.now() - changedAt;
      changedAt = Date.now();
      console.log(`${width}px ${previous} displayed for ${elapsed} ms`);
      assert.ok(elapsed >= 4200 && elapsed <= 6200, 'Show each still for five seconds');
      previous = await checkHero();
      if (i === heroImages.size) assert.equal(previous, first, 'Loop back to SynthSeg');
      else seen.push(previous);
    }
    assert.deepEqual(seen, [...heroImages.keys()], 'Match the gallery order before repeating');
    await checkTasks(width);
  }

  const card = await driver.findElement(By.css('.task-item:last-child .task-card'));
  await card.click();
  await driver.wait(() => driver.executeScript(() => {
    const thumbnail = document.querySelector('.catalog-item:not([hidden]) .catalog-thumb img');
    return thumbnail?.offsetWidth > 0 && thumbnail.naturalWidth > 0;
  }), 5000, 'The filtered gallery did not show its first thumbnail');
  await driver.findElement(By.css('#catalog-task option[value=""]')).click();
  await driver.wait(() => driver.executeScript(() => {
    const groups = document.querySelectorAll('.catalog-group:not([hidden])');
    const first = groups[0]?.querySelector('.catalog-thumb img');
    return groups.length > 1 && first?.offsetWidth > 0 && first.naturalWidth > 0;
  }), 5000, 'All tasks did not restore the gallery and its previews');
  const featured = await driver.executeScript(() =>
    [...document.querySelectorAll('.catalog-body h3 a')].slice(0, 5).map(a => a.pathname));
  assert.deepEqual(featured, [...heroImages.keys()]);
  await driver.findElement(By.css('.catalog-body h3 a')).click();
  for (const [view, source] of [['surface', 'synthseg-cortex'], ['slice', 'featured-brain'], ['surface', 'synthseg-cortex']]) {
    const tab = await driver.findElement(By.css(`[data-view="${view}"]`));
    if (await tab.getDomAttribute('aria-pressed') !== 'true') await tab.click();
    const image = await driver.findElement(By.css('.page-media [data-still-view]:not([hidden]) img'));
    await driver.wait(() => image.getProperty('naturalWidth'), 5000, 'SynthSeg view did not load');
    assert.equal(await image.getDomAttribute('src'), `/assets/hero/${source}.webp`);
    const credit = await driver.findElement(By.css('.image-source a:not([hidden])'));
    assert.equal(await credit.getDomAttribute('data-still-view'), view);
  }
  await checkCortex();
  const credits = await driver.findElement(By.css('.image-source a:not([hidden])')).getAttribute('href');
  await driver.navigate().back();
  await driver.wait(() => driver.executeScript("return !!document.querySelector('.catalog-list')"), 5000);

  // MuscleMap resumes after a drag, but a tap must still hold the frame.
  await driver.findElement(By.css('.catalog-body h3 a[href="/models/musclemap-mlx/"]')).click();
  const turn = await driver.findElement(By.css('[data-scrub="turn"]'));
  const video = await turn.findElement(By.css('video'));
  await driver.wait(async () => (await video.getProperty('currentTime')) > 0, 15000, 'MuscleMap did not start');
  await turn.click();
  assert.equal(await video.getProperty('paused'), true, 'Tap did not pause MuscleMap');
  await turn.click();
  await driver.wait(async () => !await video.getProperty('paused'), 5000, 'Second tap did not resume MuscleMap');

  await driver.get(credits);
  await driver.wait(() => driver.executeScript("return document.querySelector('#synthseg')?.open"), 5000,
    'The image credit link should open the SynthSeg scan sources');
  console.log('Passed timed desktop and phone heroes, task playback, SynthSeg views, rotation and credits, gallery filters and MuscleMap pause and resume.');
} finally {
  await driver.quit();
}

/** Scans play in place and the quantitative maps stay fixed to the CT. */
async function checkTasks(width) {
  const cards = await driver.findElements(By.css('.task-card'));
  assert.deepEqual(await driver.executeScript("return [...document.querySelectorAll('.task-card h3')].map(h => h.innerText)"),
    ['Segmentation', 'Vision-language', 'Feature extraction', 'Detection', 'Generation', 'Quantitative imaging',
      'Registration']);
  assert.ok(await driver.executeScript("return [...document.querySelectorAll('.task-card video')].every(v => !v.src)"),
    'Task videos must wait until the section comes into view');
  for (const [index, item] of cards.entries()) {
    await driver.executeScript(element => element.scrollIntoView({ block: 'center' }), item);
    await driver.wait(() => driver.executeScript(link => {
      const video = link.querySelector('video');
      const image = link.querySelector('img');
      const rect = image.getBoundingClientRect();
      const ready = video ? !video.paused && video.currentTime > 0.1 && getComputedStyle(video).opacity === '1'
        : image.src.endsWith('/catalog-mlxradiomics.webp');
      return image.naturalWidth > 0 && ready && rect.width >= link.clientWidth - 1
        && document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)?.closest('a') === link;
    }, item), 5000, `Task ${index + 1} did not load in its own link at ${width}px`);
    if ((await item.getText()).startsWith('Quantitative imaging')) {
      const media = await item.findElement(By.css('.task-media'));
      const initial = await media.takeScreenshot();
      await delay(400);
      assert.ok(initial === await media.takeScreenshot(), 'The radiomics planes moved');
    }
  }
  await driver.sendDevToolsCommand('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
  });
  await driver.wait(() => driver.executeScript(() =>
    [...document.querySelectorAll('.task-card video')].every(v => v.paused && getComputedStyle(v).opacity === '0')),
    3000, 'Reduced motion did not restore the task stills');
  await driver.sendDevToolsCommand('Emulation.setEmulatedMedia', { features: [] });
}

/** Check rendered pixels so a moving or blank image fails even if the markup is correct. */
async function checkHero() {
  await driver.wait(() => driver.executeScript(() => {
    const image = document.querySelector('.hero-media img');
    return image?.naturalWidth > 0 && document.fonts.status === 'loaded'
      && image.closest('a').getAnimations().length === 0;
  }), 5000, 'Hero image did not load');
  const images = await driver.findElements(By.css('.hero img'));
  assert.equal(images.length, 1, 'Show one model in the hero');
  const [image] = images;
  const link = await driver.findElement(By.css('.hero-media a'));
  const href = await link.getDomAttribute('href');
  assert.equal(await image.getDomAttribute('src'), `/assets/hero/${heroImages.get(href)}.webp`);
  assert.equal(await link.getText(), '', 'Keep the model name in the image alt text only');
  const fits = await driver.executeScript(element => {
    const rect = element.getBoundingClientRect();
    const link = element.closest('a').getBoundingClientRect();
    return rect.top >= 0 && rect.left >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight
      && Math.abs(rect.left + rect.right - link.left - link.right) < 2;
  }, image);
  assert.ok(fits, 'Hero image must fit the viewport and stay centered within its link');
  const capture = async () => PNG.sync.read(Buffer.from(await image.takeScreenshot(), 'base64')).data;
  const first = await capture();
  assert.ok(first.some((value, i) => i % 4 !== 3 && value > 64), 'Hero image is blank');
  await delay(750);
  assert.ok(first.equals(await capture()), 'Hero image moved between changes');
  return href;
}

/** Verify actual projected pixels after both axes of rotation, a flick, a catch and a reset. */
async function checkCortex() {
  const surface = await driver.findElement(By.css('.cortex'));
  const canvas = await surface.findElement(By.css('canvas'));
  await driver.wait(async () => !(await canvas.getDomAttribute('hidden')), 10000, 'Brain viewer did not load');
  const capture = async () => {
    const pixels = PNG.sync.read(Buffer.from(await surface.takeScreenshot(), 'base64')).data;
    assert.ok(pixels.some((value, i) => i % 4 !== 3 && value > 64), 'Blank brain surface');
    return pixels;
  };
  const initial = await capture();
  // Holding still before release places the brain. ChromeDriver sends a timed move
  // as one jump followed by a wait, so a flick is a run of short moves.
  const drag = (x, y) => driver.actions().move({ origin: canvas }).press()
    .move({ origin: canvas, x, y, duration: 200 }).pause(200).release().perform();
  await drag(90, 0);
  const turned = await capture();
  assert.ok(!initial.equals(turned), 'Dragging sideways should rotate the brain');
  await drag(0, 70);
  const tilted = await capture();
  assert.ok(!turned.equals(tilted), 'Dragging vertically should tilt the brain');
  await delay(250);
  assert.ok(tilted.equals(await capture()), 'A held drag should leave the brain still');
  const flick = driver.actions().move({ origin: canvas }).press();
  for (let i = 1; i <= 8; i++) flick.move({ origin: canvas, x: 20 * i, y: 0, duration: 16 });
  await flick.release().perform();
  const thrown = await capture();
  await delay(250);
  assert.ok(!thrown.equals(await capture()), 'A flick should keep the brain turning');
  await canvas.click();
  const stopped = await capture();
  await delay(250);
  assert.ok(stopped.equals(await capture()), 'A tap should catch the brain');
  await driver.actions().sendKeys(Key.HOME).perform();
  assert.ok(initial.equals(await capture()), 'Home should restore the original view');
}
