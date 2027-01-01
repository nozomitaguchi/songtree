// Uses the built site in Chrome the way a visitor does: opens songs, goes back and forth,
// plays, copies a link, takes a wrong address. Run it by hand after changing how something
// behaves; the Pages workflow does not run it, because it needs a browser.
//
//   npm run check:browser        needs Playwright and Chrome, see scripts/lib/browser.mjs
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { build } from '../scripts/build.mjs';
import { launchBrowser } from '../scripts/lib/browser.mjs';
import { site } from '../scripts/lib/head.mjs';
import { createSiteServer } from '../scripts/serve.mjs';

const SIZES = {
  phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  'phone on its side': { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true },
  tablet: { viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true },
  computer: { viewport: { width: 1280, height: 800 } },
};

let folder;
let server;
let browser;
let home;
let songs; // in the order of the tree

before(async () => {
  folder = await mkdtemp(join(tmpdir(), 'songtree-'));
  const target = join(folder, 'dist');
  const { rows } = await build({ target });
  songs = rows.filter(row => row.kind === 'song').map(row => row.track);
  server = createSiteServer(target).listen(0, '127.0.0.1');
  await once(server, 'listening');
  home = `http://127.0.0.1:${server.address().port}${new URL(site.url).pathname}`;
  browser = await launchBrowser();
});

after(async () => {
  await browser?.close();
  server?.close();
  server?.closeAllConnections();
  await rm(folder, { recursive: true, force: true });
});

const addressOf = id => `${home}songs/${id}/`;

/** A visitor on a device of the given size. Anything the page complains about fails the test. */
async function visit(t, path = '', { size = 'computer', expected = [], ...options } = {}) {
  const context = await browser.newContext({ ...SIZES[size], permissions: ['clipboard-read', 'clipboard-write'], ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const problems = [];
  const note = text => {
    if (!expected.some(pattern => pattern.test(text))) problems.push(text);
  };
  page.on('console', message => message.type() === 'error' && note(`${message.text()} ${message.location().url}`));
  page.on('pageerror', error => note(String(error)));
  page.on('response', response => response.status() >= 400 && note(`${response.status()} ${response.url()}`));
  t.after(async () => {
    await context.close();
    assert.deepEqual(problems, []);
  });
  await page.goto(home + path, { waitUntil: 'load' });
  return page;
}

const state = page =>
  page.evaluate(() => {
    const dialog = document.getElementById('detail');
    const audio = document.getElementById('audio');
    const player = document.getElementById('player');
    return {
      url: location.href,
      title: document.title,
      canonical: document.querySelector('link[rel="canonical"]')?.href ?? null,
      sheet: dialog.open ? document.getElementById('detail-title').textContent : null,
      modal: dialog.matches(':modal'),
      playing: !audio.paused && !audio.ended,
      audio: audio.getAttribute('src'),
      bar: player.hidden ? null : document.getElementById('playing-title').textContent,
      row: document.querySelector('[data-playing="playing"]')?.dataset.id ?? null,
      scrollLock: document.documentElement.classList.contains('sheet-open'),
    };
  });

/** Waits until the page is in the state described; says what is different if it never is. */
async function becomes(page, wanted) {
  const deadline = Date.now() + 8000;
  for (;;) {
    const now = await state(page);
    const seen = Object.fromEntries(Object.keys(wanted).map(key => [key, now[key]]));
    try {
      assert.deepEqual(seen, wanted);
      return now;
    } catch (error) {
      if (Date.now() > deadline) throw error;
      await page.waitForTimeout(40);
    }
  }
}

const song = id => songs.find(track => track.id === id);
const row = (page, id) => page.locator(`.song-row[data-id="${id}"] .song-link`);
/** Every entrance or exit is over. The halo of the song that plays never is. */
const atRest = page =>
  page.waitForFunction(() =>
    document.getAnimations().every(({ playState, effect }) => playState !== 'running' || effect.getTiming().iterations === Infinity),
  );
const closed = { sheet: null, modal: false, scrollLock: false };

describe('a song', { concurrency: true }, () => {
  for (const size of Object.keys(SIZES)) {
    test(`opens from the tree, plays on while its sheet is closed (${size})`, async t => {
      const page = await visit(t, '', { size });
      const track = song('tengoku-ga-umareta-hi');
      const follower = songs[songs.indexOf(track) + 1];
      const start = await becomes(page, { ...closed, url: home, canonical: site.url, bar: null });

      await row(page, track.id).click();
      const open = await becomes(page, { url: addressOf(track.id), sheet: track.title, modal: true, playing: false, bar: null });
      assert.equal(open.title, `${track.title}｜Songtree`);
      assert.equal(open.canonical, `${site.url}songs/${track.id}/`);
      await page.waitForFunction(() => document.getElementById('lyrics-panel').textContent.length > 100);
      assert.equal(await page.evaluate(() => document.activeElement.id), 'detail-title');
      await atRest(page);

      await page.locator('#detail-play').click();
      await becomes(page, { playing: true, sheet: track.title, bar: track.title, row: track.id });
      assert.equal(await page.locator('#detail-play').getAttribute('aria-label'), '一時停止');

      // The sheet moves on together with the music.
      await page.locator('#next-track').click();
      await becomes(page, { playing: true, sheet: follower.title, bar: follower.title, row: follower.id, url: addressOf(follower.id) });

      await atRest(page);
      await page.locator('#close-detail').click();
      await becomes(page, { ...closed, url: home, title: start.title, canonical: site.url, playing: true, bar: follower.title });
      assert.equal(await page.evaluate(() => history.length), 2 + 1, 'the tree, the song, and nothing else');

      await atRest(page);
      await page.locator('#toggle-play').click();
      await becomes(page, { playing: false, bar: follower.title, row: null });
      await page.locator('#close-player').click();
      await becomes(page, { bar: null, audio: null });
    });
  }

  test('opens from its dot too, and on its own page', async t => {
    const page = await visit(t, '');
    await page.locator('.song-row[data-id="matane"] .node-dot').click();
    await becomes(page, { sheet: 'またね', url: addressOf('matane') });

    await page.goto(addressOf('hanabi'));
    await becomes(page, { sheet: '花火', modal: true, playing: false });
    await page.locator('#close-detail').click();
    await becomes(page, { ...closed, url: home });
    const visible = await row(page, 'hanabi').evaluate(link => {
      const { top, bottom } = link.getBoundingClientRect();
      return top > 0 && bottom < innerHeight;
    });
    assert.ok(visible, 'the tree waits at the row of the song');
    await page.goBack();
    await becomes(page, { sheet: '花火', url: addressOf('hanabi') });
  });

  test('is left with Esc, with a click beside the sheet, and with Back; Forward returns', async t => {
    const page = await visit(t, '');
    await row(page, 'matane').click();
    await becomes(page, { sheet: 'またね' });
    await atRest(page);
    await page.keyboard.press('Escape');
    await becomes(page, { ...closed, url: home });
    assert.equal(await page.evaluate(() => document.activeElement.closest('.song-row')?.dataset.id), 'matane');

    await row(page, 'matane').click();
    await becomes(page, { sheet: 'またね' });
    await atRest(page);
    await page.mouse.click(12, 400);
    await becomes(page, { ...closed, url: home });

    await row(page, 'matane').click();
    await becomes(page, { sheet: 'またね' });
    await page.goBack();
    await becomes(page, { ...closed, url: home });
    await page.goForward();
    await becomes(page, { sheet: 'またね', url: addressOf('matane') });
    await page.goBack();
    await becomes(page, { ...closed, url: home });
  });

  test('twice Esc in a row leaves once', async t => {
    const page = await visit(t, '');
    await row(page, 'matane').click();
    await becomes(page, { sheet: 'またね' });
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await becomes(page, { ...closed, url: home });
    await page.waitForTimeout(300);
    await becomes(page, { ...closed, url: home });
  });

  test('shows lyrics and Production notes in turn, also with the keyboard', async t => {
    const page = await visit(t, 'songs/matane/');
    const visible = () => page.evaluate(() => ['lyrics-panel', 'notes-panel'].filter(id => !document.getElementById(id).hidden));
    await becomes(page, { sheet: 'またね', modal: true });
    assert.deepEqual(await visible(), ['lyrics-panel']);
    await page.locator('#tab-notes').click();
    assert.deepEqual(await visible(), ['notes-panel']);
    await page.keyboard.press('ArrowLeft');
    assert.deepEqual(await visible(), ['lyrics-panel']);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'tab-lyrics');
  });

  test('has its height from the first moment, however late the text and its typeface are', async t => {
    const page = await visit(t, '', { size: 'phone' });
    const later = ms => async route => {
      await new Promise(resolve => setTimeout(resolve, ms));
      await route.continue().catch(() => {}); // the page may be gone by then
    };
    await page.route('**/song-content.json*', later(400));
    await page.route(/css2\?family=Zen\+Kaku.*wght@300/, later(5000)); // the typeface of lyrics and notes
    await page.reload({ waitUntil: 'domcontentloaded' });
    const heights = selector =>
      page.evaluate(async selector => {
        const seen = new Set();
        document.querySelector(selector).click();
        for (const end = performance.now() + 1100; performance.now() < end; ) {
          await new Promise(requestAnimationFrame);
          seen.add(document.querySelector('.sheet').offsetHeight);
        }
        return [...seen];
      }, selector);
    assert.equal((await heights('.song-row[data-id="supira"] .song-link')).length, 1, 'opening');
    // The typeface is still on its way: after a moment the text is shown without it.
    assert.ok(await page.locator('#lyrics-panel').isVisible());
    await page.locator('#detail-play').click();
    await becomes(page, { playing: true, bar: 'スピラ' });
    await atRest(page);
    assert.equal((await heights('#next-track')).length, 1, 'the next song');
  });

  test('never shows lyrics somebody else wrote', async t => {
    const page = await visit(t, '');
    for (const track of songs.filter(track => !track.lyricsByOwner)) {
      await row(page, track.id).click();
      await becomes(page, { sheet: track.title });
      await page.waitForTimeout(150);
      const text = await page.evaluate(() => document.getElementById('lyrics-panel').textContent);
      assert.equal(text, '', track.id);
      await page.goBack();
      await becomes(page, closed);
    }
  });

  test('gives its link to the clipboard, or shows it where there is none', async t => {
    const page = await visit(t, 'songs/supira/');
    await becomes(page, { sheet: 'スピラ', modal: true });
    await page.locator('#detail-share').click();
    await page.waitForFunction(() => document.getElementById('detail-share').dataset.copied === 'true');
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), addressOf('supira'));

    await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
    await page.locator('#detail-share').click();
    assert.equal(await page.locator('#share-url').inputValue(), addressOf('supira'));
    assert.equal(await page.evaluate(() => getSelection().toString()), addressOf('supira'));
  });
});

describe('the lyrics follow the song', { concurrency: true }, () => {
  /** When each line is heard, as the build wrote it onto the page. The tests go by that, whatever the words are. */
  const sung = page =>
    page.evaluate(() =>
      [...document.querySelectorAll('#lyrics-panel .line')].map(line => line.dataset.sung.split(' ')[0].split('-').map(Number)),
    );
  const jump = (page, time) => page.evaluate(time => (document.getElementById('audio').currentTime = time), time);
  /** Waits until this line, counted from 0, is the only one in the light. -1: no line is. */
  const lights = (page, index) =>
    page.waitForFunction(index => {
      const lines = [...document.querySelectorAll('#lyrics-panel .line')];
      const lit = lines.filter(line => 'lit' in line.dataset);
      return lit.length < 2 && lines.indexOf(lit[0]) === index;
    }, index);
  /** Waits until this line is lit and can be read: below the tabs, above the lower edge, between the sides. */
  async function readable(page, index) {
    await lights(page, index);
    await atRest(page);
    await page.waitForFunction(index => {
      const box = element => element.getBoundingClientRect();
      const line = document.querySelectorAll('#lyrics-panel .line')[index];
      const { top, bottom, left, right } = box(line);
      const view = box(document.getElementById('sheet-scroll'));
      const upper = Math.max(view.top, box(document.getElementById('detail-tabs')).bottom);
      return 'lit' in line.dataset && top >= upper && bottom <= view.bottom && left >= view.left && right <= view.right;
    }, index);
  }
  const scrolled = page => page.evaluate(() => document.getElementById('sheet-scroll').scrollTop);
  const following = page => page.evaluate(() => document.getElementById('lyrics-panel').hasAttribute('data-following'));

  const ID = 'kataguruma';
  /** A visitor who listens to a song with its sheet open. */
  async function listen(t, options) {
    const page = await visit(t, `songs/${ID}/`, options);
    await page.locator('#detail-play').click();
    await becomes(page, { playing: true, sheet: song(ID).title });
    await page.waitForFunction(() => document.getElementById('audio').duration > 0);
    return { page, times: await sung(page) };
  }

  test('a line lights up when it is sung, not before and not after', async t => {
    const { page, times } = await listen(t);
    await lights(page, -1);
    await page.evaluate(() => {
      window.seen = [];
      new MutationObserver(changes => {
        for (const { target } of changes) if ('lit' in target.dataset) window.seen.push(document.getElementById('audio').currentTime);
      }).observe(document.getElementById('lyrics-panel'), { subtree: true, attributeFilter: ['data-lit'] });
    });
    for (const index of [0, 1, 2]) {
      await jump(page, times[index][0] - 1);
      await lights(page, index - 1);
      await lights(page, index);
      const off = (await page.evaluate(() => window.seen.at(-1))) - times[index][0];
      assert.ok(Math.abs(off) < 0.35, `line ${index}: ${off.toFixed(2)} s off`);
    }
    await atRest(page);
    const looks = await page.evaluate(() => {
      const look = element => (({ color, backgroundColor }) => ({ color, backgroundColor }))(getComputedStyle(element));
      const lines = [...document.querySelectorAll('#lyrics-panel .line')];
      return { lit: look(lines[2]), others: lines.filter((line, index) => index !== 2).map(look), text: look(document.querySelector('.sheet')) };
    });
    assert.equal(looks.lit.color, looks.text.color);
    for (const other of looks.others) {
      assert.equal(other.backgroundColor, 'rgba(0, 0, 0, 0)');
      assert.notEqual(other.color, looks.lit.color);
    }
    assert.notEqual(looks.lit.backgroundColor, 'rgba(0, 0, 0, 0)');
  });

  test('the light goes out between the verses, and marks the place while the song is paused', async t => {
    const { page, times } = await listen(t);
    const last = times.findIndex(([, to], index) => times[index + 1]?.[0] - to > 8);
    await jump(page, times[last][1] + 3);
    await lights(page, -1);
    assert.equal(await following(page), false);
    await jump(page, times[last + 1][0] + 0.3);
    await lights(page, last + 1);
    assert.equal(await following(page), true);
    await page.locator('#toggle-play').click();
    await page.waitForFunction(() => !document.getElementById('lyrics-panel').hasAttribute('data-following'));
    await lights(page, last + 1);
    await jump(page, times.at(-2)[0] + 0.3);
    await readable(page, times.length - 2);
  });

  for (const size of Object.keys(SIZES)) {
    test(`the line that is sung can always be read (${size})`, async t => {
      const { page, times } = await listen(t, { size });
      const places = [];
      for (const part of [0.1, 0.35, 0.6, 1, 0.25]) {
        const index = Math.round(part * (times.length - 1));
        await jump(page, times[index][0] + 0.3);
        await readable(page, index);
        places.push([index, await scrolled(page)]);
      }
      // A jump while the sheet is still on its way leads to the same place.
      const [[index, place], [, before]] = places.slice(2);
      await jump(page, times.at(-1)[0] + 0.3);
      await page.waitForFunction(before => document.getElementById('sheet-scroll').scrollTop === before, before);
      await jump(page, times[index][0] + 0.3);
      await readable(page, index);
      assert.ok(Math.abs((await scrolled(page)) - place) < 2);
      // So too when the sheet is opened in the middle of the song, and when the phone is turned.
      await page.locator('#close-detail').click();
      await becomes(page, closed);
      await atRest(page);
      const late = times.length - 3;
      await jump(page, times[late][0] + 0.3);
      await page.locator('#player-open').click();
      await becomes(page, { sheet: song(ID).title, modal: true });
      await readable(page, late);
      await jump(page, times[late][0] + 0.3);
      await readable(page, late);
      const { width, height } = page.viewportSize();
      await page.setViewportSize({ width: height, height: width });
      await readable(page, late);
    });
  }

  test('the sheet does not run away from a visitor who reads elsewhere', async t => {
    const { page, times } = await listen(t);
    const index = Math.round(times.length * 0.6);
    await jump(page, times[index - 1][0] + 0.3);
    await readable(page, index - 1);
    assert.ok((await scrolled(page)) > 0);
    await page.mouse.move(640, 400);
    await page.mouse.wheel(0, -5000);
    await page.waitForFunction(() => document.getElementById('sheet-scroll').scrollTop === 0);
    await lights(page, index);
    await page.waitForTimeout(500);
    assert.equal(await scrolled(page), 0);
    // Choosing another moment of the song is a wish to see that one, also while it is paused.
    await page.locator('#toggle-play').click();
    await becomes(page, { playing: false });
    await page.waitForTimeout(2500);
    await jump(page, times[index][0] + 3);
    await page.locator('#toggle-play').click();
    await readable(page, index);
  });

  test('another song on the sheet stays as it is, and so does the other tab', async t => {
    const { page, times } = await listen(t);
    await jump(page, times.at(-1)[0] + 0.3);
    await page.locator('#tab-notes').click();
    await atRest(page);
    const place = await scrolled(page);
    await jump(page, times[1][0] + 0.3);
    await page.waitForTimeout(400);
    assert.equal(await scrolled(page), place);
    await page.locator('#tab-lyrics').click();
    await lights(page, 1);

    await page.keyboard.press('Escape');
    await becomes(page, closed);
    await atRest(page);
    await row(page, 'supira').click();
    await becomes(page, { sheet: 'スピラ', playing: true, bar: song(ID).title });
    await page.waitForFunction(() => document.querySelector('#lyrics-panel .line'));
    await page.waitForTimeout(400);
    await lights(page, -1);
    assert.equal(await following(page), false);
    assert.equal(await scrolled(page), 0);
  });

  test('when less motion is asked for, there is the light and no gliding', async t => {
    const { page, times } = await listen(t, { reducedMotion: 'reduce' });
    for (const part of [0.5, 1]) {
      const index = Math.round(part * (times.length - 1));
      await jump(page, times[index][0] + 0.3);
      await lights(page, index);
      const moving = await page.evaluate(() => {
        const timings = document.getAnimations().map(animation => animation.effect.getTiming());
        return timings.filter(({ duration, iterations }) => duration > 1 && iterations < Infinity).length; // the ring of waiting may turn
      });
      assert.equal(moving, 0);
      await readable(page, index);
    }
  });

  test('lyrics without times are there to be read, as ever', async t => {
    const page = await visit(t, '');
    await page.route('**/song-content.json*', async route => {
      const response = await route.fetch();
      await route.fulfill({ response, body: (await response.text()).replace(/ data-sung=\\"[^"]*\\"/g, '') });
    });
    await page.reload();
    await row(page, ID).click();
    await becomes(page, { sheet: song(ID).title });
    await atRest(page);
    await page.locator('#detail-play').click();
    await becomes(page, { playing: true });
    await jump(page, 60);
    await page.waitForTimeout(400);
    assert.equal(await page.locator('#lyrics-panel [data-sung]').count(), 0);
    await lights(page, -1);
    assert.equal(await following(page), false);
    assert.equal(await scrolled(page), 0);
  });
});

describe('the player', { concurrency: true }, () => {
  const seekToEnd = async page => {
    await page.waitForFunction(() => document.getElementById('audio').duration > 0);
    await page.evaluate(() => {
      const audio = document.getElementById('audio');
      audio.currentTime = audio.duration - 0.6;
    });
  };

  test('moves on at the end of a song and stops after the last one', async t => {
    const [finder, moonbow] = songs.slice(-2);
    const page = await visit(t, `songs/${finder.id}/`);
    await becomes(page, { sheet: finder.title, modal: true });
    await page.locator('#detail-play').click();
    await becomes(page, { playing: true, bar: finder.title });
    await seekToEnd(page);
    await becomes(page, { playing: true, bar: moonbow.title, sheet: moonbow.title, url: addressOf(moonbow.id) });
    assert.ok(await page.locator('#next-track').isDisabled());
    await seekToEnd(page);
    await becomes(page, { playing: false, bar: moonbow.title, sheet: moonbow.title });
    assert.equal(await page.locator('#toggle-play').getAttribute('aria-label'), '再生');
  });

  test('is one sound for the whole page: another song replaces the first', async t => {
    const page = await visit(t, '');
    for (const id of ['supira', 'kochobai']) {
      await row(page, id).click();
      await becomes(page, { sheet: song(id).title });
      await page.locator('#detail-play').click();
      await becomes(page, { playing: true, bar: song(id).title, audio: song(id).audioSrc });
      await atRest(page);
      await page.keyboard.press('Escape');
      await becomes(page, { ...closed, playing: true });
    }
    assert.equal(await page.locator('audio').count(), 1);
    // Looking at another song leaves the music alone; its own button starts it.
    await row(page, 'sora').click();
    await becomes(page, { sheet: '空', bar: song('kochobai').title, playing: true });
    assert.equal(await page.locator('#detail-play').getAttribute('aria-label'), '再生');
  });

  test('leads to the song that plays, and the focus finds its way back', async t => {
    const page = await visit(t, '');
    await row(page, 'supira').click();
    await becomes(page, { sheet: 'スピラ' });
    await page.locator('#detail-play').click();
    await becomes(page, { playing: true });
    await atRest(page);
    await page.locator('#close-detail').click();
    await becomes(page, closed);
    await atRest(page);
    await page.locator('#player-open').click();
    await becomes(page, { sheet: 'スピラ', modal: true, playing: true });
    await atRest(page);
    await page.keyboard.press('Escape');
    await becomes(page, { ...closed, url: home, playing: true });
    assert.equal(await page.evaluate(() => document.activeElement.id), 'player-open');
  });

  test('follows the keyboard: Space, and the arrows on the seek line', async t => {
    const page = await visit(t, 'songs/supira/');
    await becomes(page, { sheet: 'スピラ', modal: true });
    await page.locator('#detail-play').click();
    await becomes(page, { playing: true });
    await atRest(page);
    await page.locator('#detail-title').focus();
    await page.keyboard.press(' ');
    await becomes(page, { playing: false });
    await page.keyboard.press(' ');
    await becomes(page, { playing: true });
    await page.keyboard.press(' ');
    await becomes(page, { playing: false });
    await page.locator('#seek').focus();
    await page.keyboard.press('Home');
    for (const [key, time] of [['ArrowRight', 5], ['PageUp', 35], ['ArrowLeft', 30]]) {
      await page.keyboard.press(key);
      assert.equal(Math.round(await page.evaluate(() => document.getElementById('audio').currentTime)), time, key);
    }
    assert.equal(await page.locator('#seek').getAttribute('aria-valuetext').then(text => text.split(' / ')[0]), '30秒');
  });

  test('shows the ring only when a recording lets itself be waited for', async t => {
    const page = await visit(t, 'songs/supira/');
    await becomes(page, { sheet: 'スピラ', modal: true });
    let arrive;
    const arrived = new Promise(resolve => (arrive = resolve));
    await page.route('**/audio/**', async route => {
      await arrived;
      await route.continue();
    });
    const rings = '#toggle-play .spinner, #detail-play .spinner';
    const atOnce = await page.evaluate(async rings => {
      document.getElementById('detail-play').click();
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      return [...document.querySelectorAll(rings)].map(ring => getComputedStyle(ring).opacity);
    }, rings);
    assert.deepEqual(atOnce, ['0', '0']);
    const all = opacity =>
      page.waitForFunction(
        ([rings, opacity]) => [...document.querySelectorAll(rings)].every(ring => getComputedStyle(ring).opacity === opacity),
        [rings, opacity],
      );
    await all('0.7');
    arrive();
    await becomes(page, { playing: true });
    await all('0');
  });

  test('says so when a recording cannot be loaded, and plays once it can', async t => {
    const page = await visit(t, '', { expected: [/503/, /ERR_/, /Failed to load/] });
    await page.route('**/audio/**', route => route.fulfill({ status: 503 }));
    await row(page, 'supira').click();
    await becomes(page, { sheet: 'スピラ' });
    await page.locator('#detail-play').click();
    await page.waitForFunction(() => /接続を確認/.test(document.getElementById('audio-status').textContent));
    await becomes(page, { playing: false, bar: 'スピラ' });
    await page.unroute('**/audio/**');
    await page.locator('#toggle-play').click();
    await becomes(page, { playing: true });
    assert.equal(await page.locator('#audio-status').isVisible(), false);
  });
});

describe('addresses', { concurrency: true }, () => {
  test('older links with ?song= lead to the song', async t => {
    const page = await visit(t, '?song=machiawase');
    await becomes(page, { sheet: '待ち合わせ', modal: true, url: addressOf('machiawase'), canonical: `${site.url}songs/machiawase/` });
    // One that names no song changes nothing: the tree stays the tree, a song stays that song.
    await page.goto(`${home}?song=nobody`);
    await becomes(page, { ...closed, url: home });
    await page.goto(`${addressOf('matane')}?song=nobody`);
    await becomes(page, { sheet: 'またね', modal: true, url: addressOf('matane') });
  });

  test('an address that does not exist shows the tree and says so', async t => {
    const page = await visit(t, 'nothing/here/', { expected: [/404/] });
    await becomes(page, { ...closed, canonical: null });
    assert.match(await page.locator('.notice').innerText(), /見つかりませんでした/);
    assert.equal(await page.locator('.song-row').count(), songs.length);
    await row(page, 'matane').click();
    await becomes(page, { sheet: 'またね', url: addressOf('matane') });
  });

  test('a small mistake in the address of a song still finds it', async t => {
    for (const path of ['matane', 'songs/Matane/', 'songs/matane.html']) {
      const page = await visit(t, path, { expected: [/404/] });
      await becomes(page, { sheet: 'またね', url: addressOf('matane') });
    }
  });
});

describe('circumstances', { concurrency: true }, () => {
  test('without scripts a song page can be read and heard, and leads to the tree', async t => {
    const page = await visit(t, 'songs/matane/', { javaScriptEnabled: false });
    assert.ok(await page.locator('#detail-title').isVisible());
    assert.ok(await page.locator('#lyrics-panel').isVisible());
    assert.ok(await page.locator('#notes-panel').isVisible());
    assert.ok(await page.locator('noscript audio, .detail-actions audio').first().isVisible());
    await page.locator('#close-detail').click();
    await page.waitForURL(home);
    assert.ok(await page.locator('.song-link').first().isVisible());
  });

  test('a browser without <dialog> gets the same plain pages', async t => {
    const page = await visit(t, '');
    await page.addInitScript(() => delete window.HTMLDialogElement);
    await page.reload();
    await row(page, 'matane').click();
    await page.waitForURL(addressOf('matane'));
    assert.ok(await page.locator('#lyrics-panel').isVisible());
    assert.ok(await page.locator('.detail-actions audio').isVisible());
    assert.ok(!(await page.locator('#detail-play').isVisible()));
    await page.locator('#close-detail').click();
    await page.waitForURL(home);
  });

  test('when less motion is asked for, nothing moves', async t => {
    const page = await visit(t, '', { reducedMotion: 'reduce' });
    const moving = () => page.evaluate(() => document.getAnimations().filter(animation => animation.playState === 'running' && animation.effect.getTiming().duration > 1).length);
    assert.equal(await moving(), 0);
    await row(page, 'matane').click();
    await becomes(page, { sheet: 'またね' });
    assert.equal(await moving(), 0);
    await page.keyboard.press('Escape');
    await becomes(page, closed);
  });

  test('when the texts cannot be fetched the sheet says so, and the next opening tries again', async t => {
    let broken = true;
    const context = { expected: [/503/, /Failed to load/] };
    const page = await visit(t, 'songs/hanabi/', context);
    await page.route('**/song-content.json*', route => (broken ? route.fulfill({ status: 503 }) : route.continue()));
    await page.locator('#close-detail').click();
    await becomes(page, closed);
    await page.reload();
    await row(page, 'supira').click();
    await page.waitForFunction(() => /読み込めませんでした/.test(document.getElementById('lyrics-panel').textContent));
    broken = false;
    await page.keyboard.press('Escape');
    await becomes(page, closed);
    await row(page, 'supira').click();
    await page.waitForFunction(() => document.querySelector('#lyrics-panel p:not(.load-failed)'));
  });

  for (const width of [320, 360, 430, 600, 768, 1024, 1920]) {
    test(`nothing is wider than a window of ${width} pixels`, async t => {
      const page = await visit(t, '', { viewport: { width, height: 800 } });
      const spill = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert.ok(spill <= 0, `${spill} pixels too wide`);
      await row(page, 'tengoku-ga-umareta-hi').click();
      await becomes(page, { sheet: '天国が生まれた日' });
      await page.locator('#detail-play').click();
      await becomes(page, { playing: true });
      const inside = await page.evaluate(() => {
        const scroller = document.getElementById('sheet-scroll');
        const bar = document.getElementById('player').getBoundingClientRect();
        return { sheet: scroller.scrollWidth - scroller.clientWidth, bar: bar.left >= 0 && bar.right <= innerWidth };
      });
      assert.deepEqual(inside, { sheet: 0, bar: true });
    });
  }
});
