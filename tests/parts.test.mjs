// Small parts that are easy to get wrong: jackets that arrive late, the addresses of the
// fonts and of videos, and what a page says about a song that has no pictures yet.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { before, describe, test } from 'node:test';
import { fontUrl, glyphs, songFontUrl } from '../src/app/fonts.js';
import { songHead } from '../scripts/lib/head.mjs';
import { detailValues, fill } from '../scripts/lib/render.mjs';
import { fingerprint, shareLines } from '../scripts/lib/share.mjs';
import { makeRows } from '../scripts/lib/timeline.mjs';
import { videoId, videoOf } from '../scripts/lib/youtube.mjs';

const root = new URL('../', import.meta.url);
const tracks = JSON.parse(await readFile(new URL('data/tracks.json', root), 'utf8'));
const events = JSON.parse(await readFile(new URL('data/history.json', root), 'utf8'));

describe('jackets', () => {
  const loaders = new Map(); // address → the loader waiting for it
  const settled = () => new Promise(resolve => setImmediate(resolve));
  let setJacket;

  before(async () => {
    globalThis.Image = class {
      set src(url) {
        loaders.set(url, this);
      }
      async decode() {}
    };
    ({ setJacket } = await import('../src/app/jackets.js'));
  });

  const image = () => ({
    attributes: {},
    hidden: false,
    alt: '',
    getAttribute(name) {
      return this.attributes[name] ?? null;
    },
    removeAttribute(name) {
      delete this.attributes[name];
    },
    get src() {
      return this.attributes.src;
    },
    set src(value) {
      this.attributes.src = value;
    },
  });

  test('a late jacket never replaces the one of the song chosen after it', async () => {
    const element = image();
    setJacket(element, { title: 'Slow', jacket: 'slow.webp' });
    assert.equal(element.src, undefined, 'nothing is shown before it has arrived');
    setJacket(element, { title: 'Fast', jacket: 'fast.webp' });
    loaders.get('fast.webp').onload();
    await settled();
    assert.equal(element.src, 'fast.webp');
    assert.equal(element.alt, 'Fastのジャケット');
    loaders.get('slow.webp').onload();
    await settled();
    assert.equal(element.src, 'fast.webp');
  });

  test('the previous jacket goes at once, and a broken one leaves no hole', async () => {
    const element = image();
    setJacket(element, { title: 'Fast', jacket: 'fast.webp' });
    await settled();
    assert.equal(element.src, 'fast.webp');
    setJacket(element, { title: 'Broken', jacket: 'broken.webp' });
    assert.equal(element.src, undefined);
    assert.equal(element.alt, '');
    loaders.get('broken.webp').onerror();
    await settled();
    assert.equal(element.hidden, true);
    setJacket(element, { title: 'Again', jacket: 'fast.webp' });
    await settled();
    assert.equal(element.hidden, false);
    assert.equal(element.alt, 'Againのジャケット');
  });
});

describe('fonts', () => {
  test('only Japanese characters are asked for, each once', () => {
    assert.equal(glyphs('花火 hanabi 花<br>'), '火花');
    assert.equal(fontUrl('400', 'Songtree 2026'), null);
  });

  test('bold text and headings bring the regular weight along', () => {
    assert.match(songFontUrl('<p>空</p>'), /wght@300&/);
    assert.match(songFontUrl('<p><strong>空</strong></p>'), /wght@300;400&/);
    assert.match(songFontUrl('<h2>空</h2>'), /wght@300;400&/);
  });

  test('a text with too many different characters asks for the complete face', () => {
    const many = Array.from({ length: 900 }, (_, index) => String.fromCodePoint(0x4e00 + index)).join('');
    assert.match(fontUrl('300', '空'), /&text=/);
    assert.doesNotMatch(fontUrl('300', many), /&text=/);
  });
});

describe('the address of a video', () => {
  const ID = 'dQw4-_9WgXc';

  test('is understood however YouTube gives it', () => {
    for (const address of [
      `https://www.youtube.com/watch?v=${ID}`,
      `https://youtu.be/${ID}?si=786WtCokm2IFklo4`,
      `https://youtube.com/watch?v=${ID}&list=PL0123&t=12s`,
      `https://m.youtube.com/watch?app=desktop&v=${ID}`,
      `https://music.youtube.com/watch?v=${ID}`,
      `https://youtube.com/shorts/${ID}?si=786WtCokm2IFklo4`,
      `https://www.youtube.com/live/${ID}?feature=shared`,
      `https://www.youtube.com/embed/${ID}`,
    ]) {
      assert.equal(videoId(address), ID, address);
    }
  });

  test('of a channel, a list or another site is none', () => {
    for (const address of [
      'https://youtube.com/@songs_by_nozomitaguchi?si=786WtCokm2IFklo4',
      'https://www.youtube.com/playlist?list=PL0123',
      'https://www.youtube.com/watch',
      'https://www.youtube.com/watch?v=too-short',
      'https://youtu.be/',
      `https://example.com/watch?v=${ID}`,
      `https://www.youtube.com.example.com/watch?v=${ID}`,
      ID,
      '',
    ]) {
      assert.equal(videoId(address), null, address);
    }
  });

  test('may be missing, but a wrong one stops the build and names the song', () => {
    assert.equal(videoOf({ id: 'new' }), null);
    assert.equal(videoOf({ id: 'new', youtubeUrl: null }), null);
    assert.equal(videoOf({ id: 'new', youtubeUrl: `https://youtu.be/${ID}` }), ID);
    assert.throws(() => videoOf({ id: 'new', youtubeUrl: 'https://youtube.com/@songs_by_nozomitaguchi' }), /^Error: new: youtubeUrl/);
  });
});

describe('a song that was just added', () => {
  const track = { id: 'brand-new', title: 'あたらしい <曲>', lyricsByOwner: true, creatorCreditTags: ['#Music'], audioSrc: null };
  const stamp = path => `${path}?v=1`;

  test('borrows the card of the site until it has pictures of its own', () => {
    const head = songHead({ track, content: { lyrics: '', notes: '' }, card: null, cover: null, stamp });
    assert.match(head, /og:image" content="https:\/\/nozomitaguchi\.github\.io\/songtree\/share\/songtree\.jpg\?v=1"/);
    assert.match(head, /<title>あたらしい &lt;曲&gt;｜Songtree<\/title>/);
    assert.doesNotMatch(head, /recordedAs/);
  });

  test('shows no player and no tabs for what it does not have', () => {
    const values = detailValues({ branch: 'main', track }, { 'brand-new': { lyrics: '', notes: '' } });
    assert.equal(values.detailPlayHidden, ' hidden');
    assert.equal(values.detailTabsHidden, ' hidden');
    assert.equal(values.lyricsHidden, ' hidden');
    assert.equal(values.notesHidden, ' hidden');
    assert.equal(values.youtubeHidden, ' hidden');
    assert.equal(values.detailJacketSrc, ' hidden');
  });

  test('has the tabs of what there is, and the first of them is open', () => {
    const show = (texts, youtubeUrl) => {
      const values = detailValues({ branch: 'main', track: { ...track, youtubeUrl } }, { 'brand-new': { lyrics: '', notes: '', ...texts } });
      const names = ['lyrics', 'notes', 'youtube'];
      return {
        tabs: values.detailTabsHidden ? [] : names.filter(name => !values[`${name}Tab`].includes(' hidden')),
        selected: names.filter(name => values[`${name}Tab`].includes('aria-selected="true"')),
        open: names.filter(name => !values[`${name}Hidden`]),
      };
    };
    const url = 'https://youtu.be/dQw4-_9WgXc';
    const lyrics = '<p>空</p>';
    const notes = '<p>ノート</p>';
    assert.deepEqual(show({ lyrics, notes }, url), { tabs: ['lyrics', 'notes', 'youtube'], selected: ['lyrics'], open: ['lyrics'] });
    assert.deepEqual(show({ notes }, url), { tabs: ['notes', 'youtube'], selected: ['notes'], open: ['notes'] });
    assert.deepEqual(show({ lyrics }, null), { tabs: [], selected: ['lyrics'], open: ['lyrics'] });
    assert.deepEqual(show({}, url), { tabs: [], selected: ['youtube'], open: ['youtube'] });
  });

  test('the template never shows a value that is missing', () => {
    assert.equal(fill('<p>{{word}}</p>', { word: '空' }), '<p>空</p>');
    assert.throws(() => fill('{{wrod}}', { word: '空' }), /wrod/);
  });
});

describe('share cards', () => {
  const rows = makeRows(events, tracks);
  const song = id => tracks.find(track => track.id === id);

  test('a title breaks only where shareTitle says so', () => {
    assert.deepEqual(shareLines({ title: 'またね' }), ['またね']);
    assert.deepEqual(shareLines(song('tengoku-ga-umareta-hi')), ['天国が', '生まれた日']);
  });

  test('a card is out of date when its own song or its surroundings change, not otherwise', () => {
    const track = song('kataguruma');
    const now = fingerprint(rows, track);
    assert.equal(fingerprint(makeRows(events, tracks), track), now);
    assert.notEqual(fingerprint(rows, { ...track, title: '別の名前', shareTitle: undefined }), now);
    assert.notEqual(fingerprint(rows, { ...track, jacketUrl: 'jackets/other.png' }), now);
    const withoutFirst = makeRows(events, tracks.filter(other => other.id !== 'moonbow'));
    assert.equal(fingerprint(withoutFirst, track), now, 'the far end of the tree is not on the card');
  });
});
