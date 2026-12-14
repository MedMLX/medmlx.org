// Check the homepage and gallery in Chrome at desktop and phone sizes.
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { PNG } from 'pngjs';
import { Builder, By } from 'selenium-webdriver';
import chrome from 'selenium-webdriver/chrome.js';

const heroImages = new Map([
  ['/models/musclemap-mlx/', 'musclemap-spin-poster'],
  ['/models/totalsegmentator-mlx/', 'totalseg-spin-poster'],
  ['/models/siam/', 'siam-spin-poster'],
  ['/models/segresnet-mlx/', 'segresnet-spin-poster'],
  ['/models/synthseg-mlx/', 'synthseg-cortex'],
]);

const driver = await new Builder().disableEnvironmentOverrides().forBrowser('chrome')
  .setChromeOptions(new chrome.Options().addArguments('--headless=new', '--disable-gpu')).build();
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
    const seen = new Set([first]);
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
      else seen.add(previous);
    }
    assert.deepEqual(seen, new Set(heroImages.keys()), 'Show all featured models before repeating');
  }

  const card = await driver.findElement(By.css('.task-item:last-child .task-card'));
  const preview = await card.findElement(By.css('video'));
  assert.equal(await preview.getDomAttribute('poster'), null, 'Distant card loaded its poster on arrival');
  await driver.executeScript(element => element.scrollIntoView({ block: 'center' }), card);
  await driver.wait(() => preview.getAttribute('poster'), 5000, 'Visible task has no poster');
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
  console.log('Passed timed desktop and phone heroes, deferred posters and gallery filters.');
} finally {
  await driver.quit();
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
