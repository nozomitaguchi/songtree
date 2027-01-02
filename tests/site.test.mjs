// Checks the site as it will be published. `npm run check` builds dist/ first, so what is
// checked here is what the Pages workflow uploads.
import assert from 'node:assert/strict';
import { access, readFile, readdir } from 'node:fs/promises';
import { before, describe, test } from 'node:test';
import { HOME_TITLE, songTitle } from '../src/app/titles.js';
import { build } from '../scripts/build.mjs';
import { escapeHtml, site } from '../scripts/lib/head.mjs';
import { renderLyrics, renderSongContent } from '../scripts/lib/markdown.mjs';
import { videoOf } from '../scripts/lib/youtube.mjs';

const root = new URL('../', import.meta.url);
const dist = path => new URL(`dist/${path}`, root);
const text = path => readFile(dist(path), 'utf8');
const exists = path => access(dist(path)).then(() => true, () => false);

const tracks = JSON.parse(await readFile(new URL('data/tracks.json', root), 'utf8'));
const events = JSON.parse(await readFile(new URL('data/history.json', root), 'utf8'));

let content;
let home;
const pages = new Map(); // track id → HTML

before(async () => {
  await build();
  content = JSON.parse(await text('song-content.json'));
  home = await text('index.html');
  for (const track of tracks) pages.set(track.id, await text(`songs/${track.id}/index.html`));
});

const attribute = (html, pattern) => html.match(pattern)?.[1]?.replaceAll('&amp;', '&');
const meta = (html, name) => attribute(html, new RegExp(`<meta (?:name|property)="${name}" content="([^"]*)"`));
const element = (html, id) => html.match(new RegExp(`<(\\w+) id="${id}"[^>]*>([\\s\\S]*?)</\\1>`));

function jpegSize(bytes) {
  let at = 2;
  while (at + 9 < bytes.length) {
    const marker = bytes[at + 1];
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { width: bytes.readUInt16BE(at + 7), height: bytes.readUInt16BE(at + 5) };
    }
    at += 2 + bytes.readUInt16BE(at + 2);
  }
  return null;
}
const pngSize = bytes => ({ width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) });
const isWebp = bytes => bytes.subarray(8, 12).toString() === 'WEBP';

describe('the data', () => {
  test('songs have unique ids, a title and a clear answer to who wrote the lyrics', () => {
    assert.equal(new Set(tracks.map(track => track.id)).size, tracks.length);
    for (const track of tracks) {
      assert.ok(track.title, track.id);
      assert.equal(typeof track.lyricsByOwner, 'boolean', track.id);
      assert.ok(track.jacketUrl, `${track.id} needs a jacket`);
      if (track.shareTitle) assert.equal(track.shareTitle.replaceAll('/', ''), track.title, track.id);
      for (const field of ['lyrics', 'notesThen', 'notesNow']) {
        assert.ok(!Object.hasOwn(track, field), `${track.id}: texts belong in content/, not in tracks.json`);
      }
    }
  });

  test('a video belongs to one song', () => {
    const videos = tracks.map(videoOf).filter(Boolean);
    assert.equal(new Set(videos).size, videos.length);
  });

  test('unconfirmed years stay unconfirmed', () => {
    assert.equal(new Set(events.map(event => event.id)).size, events.length);
    assert.equal(events[0].year, 1985);
    for (const event of events) {
      if (event.dating === 'unknown') assert.equal(event.year, null, event.id);
      if (event.dating === 'inferred') assert.ok(event.period.includes('仮'), event.id);
    }
  });
});

describe('lyrics and Production notes', () => {
  test('the published texts are the Markdown files', async () => {
    assert.deepEqual(Object.keys(content), tracks.map(track => track.id));
    for (const [id, { lyrics, notes }] of Object.entries(content)) {
      const source = name => readFile(new URL(`content/songs/${id}/${name}.md`, root), 'utf8').catch(() => '');
      // Only the marks of the lines, which say when each is sung, are not in the Markdown.
      assert.equal(lyrics.replace(/<\/?span[^>]*>/g, ''), renderLyrics(await source('lyrics')).html, id);
      assert.equal(notes, renderLyrics(await source('production-notes')).html, id);
    }
  });

  test('a file with lyrics by somebody else stops the build', async () => {
    const track = tracks.find(track => content[track.id].lyrics);
    await assert.rejects(renderSongContent([{ ...track, lyricsByOwner: false }]), /only allowed for owner-written lyrics/);
  });

  test('lyrics by somebody else are nowhere on the site', async () => {
    for (const track of tracks.filter(track => !track.lyricsByOwner)) {
      assert.equal(content[track.id].lyrics, '', track.id);
      const [, , panel] = element(pages.get(track.id), 'lyrics-panel');
      assert.equal(panel, '', track.id);
      assert.ok(!track.creatorCreditTags.includes('#Lyrics'), track.id);
    }
  });

  test('each song page holds its texts without any script', () => {
    for (const track of tracks) {
      const page = pages.get(track.id);
      for (const [id, body] of [['lyrics-panel', content[track.id].lyrics], ['notes-panel', content[track.id].notes]]) {
        const [, , panel] = element(page, id);
        assert.equal(panel, body, `${track.id} ${id}`);
      }
    }
  });

  test('each song page leads to its video, and holds nothing that comes from YouTube', () => {
    for (const track of tracks) {
      const page = pages.get(track.id);
      const video = videoOf(track);
      const [, , panel] = element(page, 'youtube-panel');
      assert.deepEqual([...panel.matchAll(/href="([^"]*)"/g)].map(match => match[1]), video ? [`https://www.youtube.com/watch?v=${video}`] : [], track.id);
      assert.doesNotMatch(page, /<iframe|ytimg\.com|youtube-nocookie\.com/, track.id);
    }
    assert.doesNotMatch(home, /<iframe|ytimg\.com|youtube-nocookie\.com/);
  });

  test('the data for the scripts says which texts exist, but does not contain them', () => {
    const [, json] = home.match(/id="songtree-data">([\s\S]*?)<\/script>/);
    const data = JSON.parse(json);
    assert.equal(data.tracks.length, tracks.length);
    for (const track of data.tracks) {
      assert.equal(track.lyrics, Boolean(content[track.id].lyrics), track.id);
      assert.equal(track.notes, Boolean(content[track.id].notes), track.id);
      assert.equal(track.youtube, videoOf(tracks.find(({ id }) => id === track.id)), track.id);
    }
  });
});

describe('the pages', () => {
  test('the tree is plain HTML with a link for every song, in the order the scripts play them', () => {
    const [, list] = home.match(/<ol id="history-list"[^>]*>([\s\S]*?)<\/ol>/);
    const linked = [...list.matchAll(/href="songs\/([^"/]+)\/"/g)].map(match => match[1]);
    const [, json] = home.match(/id="songtree-data">([\s\S]*?)<\/script>/);
    assert.deepEqual(linked, JSON.parse(json).tracks.map(track => track.id));
    assert.deepEqual([...linked].sort(), tracks.map(track => track.id).sort());
    // The first screen is the tree and nothing else (AGENTS.md).
    assert.equal(home.match(/<main>[\s\S]*<\/main>/)[0].match(/<section/g).length, 1);
    assert.equal(home.match(/<h1/g).length, 1);
  });

  test('every page names itself: title, canonical address and share tags', () => {
    const all = [[site.url, HOME_TITLE, home, 'website']];
    for (const track of tracks) {
      all.push([`${site.url}songs/${track.id}/`, songTitle(track.title), pages.get(track.id), 'music.song']);
    }
    const descriptions = new Set();
    for (const [url, title, html, type] of all) {
      assert.equal(attribute(html, /<link rel="canonical" href="([^"]*)"/), url);
      assert.equal(attribute(html, /<title>([^<]*)<\/title>/), escapeHtml(title));
      assert.equal(meta(html, 'og:url'), url);
      assert.equal(meta(html, 'og:type'), type);
      assert.equal(meta(html, 'og:title'), escapeHtml(title));
      assert.equal(meta(html, 'twitter:card'), 'summary_large_image');
      assert.equal(meta(html, 'twitter:image'), meta(html, 'og:image'));
      assert.ok(!html.includes('noindex'), url);
      const description = meta(html, 'description');
      assert.ok(description.length >= 40 && description.length <= 125, `${url}: ${description.length} characters`);
      descriptions.add(description);
      const [, json] = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
      assert.ok(JSON.parse(json)['@graph'].length >= 2, url);
      assert.equal(html.match(/<h1/g).length, 1, url);
    }
    assert.equal(descriptions.size, all.length, 'every description is different');
  });

  test('the share picture of a page is a 1200x630 JPEG of this site, with its content in the address', async () => {
    for (const html of [home, ...pages.values()]) {
      const url = new URL(meta(html, 'og:image'));
      assert.ok(url.href.startsWith(site.url), url.href);
      assert.match(url.search, /^\?v=[0-9a-f]+$/);
      const bytes = await readFile(dist(url.href.slice(site.url.length).split('?')[0]));
      assert.deepEqual(jpegSize(bytes), { width: 1200, height: 630 }, url.href);
      assert.ok(bytes.length < 1024 * 1024, url.href);
    }
  });

  test('everything a page refers to exists, and scripts and styles carry a version', async () => {
    const missing = new Set();
    for (const [folder, html] of [['', home], ['', await text('404.html')], ...tracks.map(track => [`songs/${track.id}/`, pages.get(track.id)])]) {
      const base = attribute(html, /<base href="([^"]*)"/);
      const from = new URL(base, new URL(folder, site.url));
      assert.equal(from.href, site.url);
      const first = html.search(/ (?:href|src)="(?!\.\.?\/|\/)/);
      assert.ok(html.indexOf('<base ') < first, 'base comes before the first relative address');
      for (const [, name, value] of html.matchAll(/ (href|src)="([^"]*)"/g)) {
        if (/^(https?:|#)/.test(value) || value === base) continue;
        const url = new URL(value.replaceAll('&amp;', '&'), from);
        const path = url.pathname.slice(new URL(site.url).pathname.length);
        if (!(await exists(path.endsWith('/') || !path ? `${path}index.html` : path))) missing.add(value);
        if (/\.(js|css)$/.test(path)) assert.match(url.search, /^\?v=[0-9a-f]+$/, `${name}=${value}`);
      }
    }
    assert.deepEqual([...missing], []);
    for (const name of await readdir(dist('app/'))) {
      const source = await text(`app/${name}`);
      for (const [, specifier] of source.matchAll(/from '(\.[^']*)'/g)) assert.match(specifier, /\?v=[0-9a-f]+$/, name);
    }
  });

  test('the answer to a wrong address is not indexed and works at any depth', async () => {
    const missing = await text('404.html');
    assert.match(missing, /<meta name="robots" content="noindex">/);
    assert.ok(!missing.includes('rel="canonical"'));
    assert.equal(attribute(missing, /<base href="([^"]*)"/), new URL(site.url).pathname);
  });
});

describe('files', () => {
  test('jackets: a light one for the page, one for the lock screen, and the original', async () => {
    // The small ones are made by scripts/make-share-images.mjs. A new song may be published before that.
    const small = async path => ((await exists(path)) ? readFile(dist(path)) : null);
    for (const track of tracks) {
      const display = await small(track.jacketDisplayUrl);
      const cover = await small(`jackets/${track.id}-cover.webp`);
      if (display) assert.ok(display.length < 40_000, `${track.id}: the jacket on the page must stay light`);
      for (const picture of [display, cover]) assert.ok(!picture || isWebp(picture), track.id);
      if (/^https:/.test(track.jacketUrl)) continue; // the original is in the portfolio
      const original = await readFile(dist(track.jacketUrl));
      assert.equal(original.subarray(1, 4).toString(), 'PNG', track.id);
      assert.deepEqual(pngSize(original), { width: track.jacketWidth, height: track.jacketHeight }, track.id);
    }
  });

  test('icons have the sizes the manifest promises', async () => {
    const manifest = JSON.parse(await text('site.webmanifest'));
    assert.equal(manifest.id, undefined, 'an id would be taken from the top of the host');
    assert.deepEqual(manifest.icons.map(icon => icon.purpose), ['any', 'any', 'maskable']);
    for (const icon of manifest.icons) {
      const { width, height } = pngSize(await readFile(dist(icon.src.split('?')[0])));
      assert.equal(`${width}x${height}`, icon.sizes);
    }
  });

  test('the sitemap lists the tree and every song', async () => {
    const listed = [...(await text('sitemap.xml')).matchAll(/<loc>([^<]*)<\/loc>/g)].map(match => match[1]);
    assert.equal(listed[0], site.url);
    assert.deepEqual(listed.slice(1).sort(), tracks.map(track => `${site.url}songs/${track.id}/`).sort());
  });

  test('sources and working files are not published', async () => {
    for (const path of ['sources', 'docs', 'content', 'data', 'tracks.json', 'history.json', 'scripts', '.openai']) {
      assert.ok(!(await exists(path)), path);
    }
  });
});
