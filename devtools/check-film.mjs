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
  await driver.get(url);
  const state = () => driver.executeScript(() => {
    const film = document.querySelector('.hero-video');
    return film && { time: film.currentTime, paused: film.paused, visible: getComputedStyle(film).opacity === '1' };
  });
  const waitFor = (condition, message) => driver.wait(async () => {
    const film = await state();
    return film && condition(film) && film;
  }, 15000, message);
  const scroll = top => driver.executeScript(top => window.scrollTo(0, top ? 0 : document.body.scrollHeight), top);

  const playing = await waitFor(film => !film.paused && film.visible, 'Film did not start');
  await waitFor(film => film.time > playing.time + 0.2, 'Playback did not advance');
  const picture = await driver.findElement(By.css('.hero-media'));
  const capture = async () => PNG.sync.read(Buffer.from(await picture.takeScreenshot(), 'base64'));
  const first = await capture();
  await driver.wait(async () => difference(first, await capture()) > 1, 10000,
    'Playback advanced but the picture stayed frozen');

  await scroll(false);
  const away = await waitFor(film => film.paused, 'Film kept playing out of view');
  await delay(350);
  assert.equal((await state()).time, away.time, 'Film advanced out of view');
  await scroll(true);
  await waitFor(film => !film.paused && film.time > away.time + 0.2, 'Film did not resume in view');
  console.log('Passed playback, a moving picture, pause out of view and resume.');
} finally {
  await driver.quit();
}

/** Mean RGB difference in 8-bit levels across the visible film crop. */
function difference(a, b) {
  assert.equal(a.width, b.width);
  assert.equal(a.height, b.height);
  let total = 0;
  for (let i = 0; i < a.data.length; i += 4) {
    for (let channel = 0; channel < 3; channel++) {
      total += Math.abs(a.data[i + channel] - b.data[i + channel]);
    }
  }
  return total / (a.width * a.height * 3);
}
