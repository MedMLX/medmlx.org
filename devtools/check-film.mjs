// Exercise the deployed film through WebDriver. Screenshots cover the visible
// composition, including its poster, so playback behind a frozen poster fails.
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { PNG } from 'pngjs';
import { Builder, By } from 'selenium-webdriver';
import chrome from 'selenium-webdriver/chrome.js';

// Headless Chrome's hardware compositor can screenshot a stale video frame.
const driver = await new Builder().disableEnvironmentOverrides().forBrowser('chrome')
  .setChromeOptions(new chrome.Options().addArguments('--headless=new', '--disable-gpu')).build();
try {
  const url = process.env.FILM_URL || 'https://medmlx.org/';
  console.log('Headless Chrome', (await driver.getCapabilities()).get('browserVersion'), url);
  await driver.manage().window().setRect({ width: 1440, height: 900 });
  await driver.get(url);
  const state = () => driver.executeScript(() => {
    const film = document.querySelector('.hero-video');
    return film && { src: film.currentSrc, time: film.currentTime, paused: film.paused, visible: getComputedStyle(film).opacity === '1' };
  });
  const waitFor = (condition, message) => driver.wait(async () => {
    const film = await state();
    return film && condition(film) && film;
  }, 15000, message);
  const scroll = top => driver.executeScript(top => window.scrollTo(0, top ? 0 : document.body.scrollHeight), top);

  const playing = await waitFor(film => !film.paused && film.visible && film.src.endsWith('/paired-spin.mp4'),
    'Desktop comparison did not start');
  await waitFor(film => film.time > playing.time + 0.2, 'Playback did not advance');
  const picture = await driver.findElement(By.css('.hero-frame'));
  const capture = async () => PNG.sync.read(Buffer.from(await picture.takeScreenshot(), 'base64'));
  const first = await capture();
  await driver.wait(async () => difference(first, await capture()).every(value => value > 1), 10000,
    'Playback advanced but one or both models stayed frozen');

  const card = await driver.findElement(By.css('.task-item:last-child .task-card'));
  const preview = await card.findElement(By.css('video'));
  assert.equal(await preview.getDomAttribute('poster'), null, 'Distant card loaded its poster on arrival');
  await scroll(false);
  const away = await waitFor(film => film.paused, 'Film kept playing out of view');
  await delay(350);
  assert.equal((await state()).time, away.time, 'Film advanced out of view');
  await scroll(true);
  await waitFor(film => !film.paused && film.time > away.time + 0.2, 'Film did not resume in view');

  // Cross the observer boundary, then follow the link into a filtered gallery.
  await driver.manage().window().setRect({ width: 390, height: 844 });
  await waitFor(film => !film.paused && film.visible && film.src.endsWith('/outputs.mp4') && film.time > 0.2,
    'Resizing to a phone did not switch to the six-scene film');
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

  // MuscleMap resumes after a drag, but a tap must still hold the frame.
  await driver.findElement(By.css('.catalog-body h3 a[href="/models/musclemap-mlx/"]')).click();
  const turn = await driver.findElement(By.css('[data-scrub="turn"]'));
  const video = await turn.findElement(By.css('video'));
  await driver.wait(async () => (await video.getProperty('currentTime')) > 0, 15000, 'MuscleMap did not start');
  await turn.click();
  assert.equal(await video.getProperty('paused'), true, 'Tap did not pause MuscleMap');
  await turn.click();
  await driver.wait(async () => !await video.getProperty('paused'), 5000, 'Second tap did not resume MuscleMap');
  console.log('Passed film playback, deferred posters, gallery filters and MuscleMap pause and resume.');
} finally {
  await driver.quit();
}

/** Measure each half of the comparison independently in 8-bit RGB levels. */
function difference(a, b) {
  assert.equal(a.width, b.width);
  assert.equal(a.height, b.height);
  const total = [0, 0];
  for (let i = 0; i < a.data.length; i += 4) {
    const side = (i / 4) % a.width < a.width / 2 ? 0 : 1;
    for (let channel = 0; channel < 3; channel++) {
      total[side] += Math.abs(a.data[i + channel] - b.data[i + channel]);
    }
  }
  const left = Math.ceil(a.width / 2);
  return total.map((sum, side) => sum / ((side ? a.width - left : left) * a.height * 3));
}
