// The player without a browser: what it does with the audio element, and when it moves on.
import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import { createPlayer } from '../src/app/player.js';

/** Behaves like <audio> where the player depends on it. Events arrive later, as in a browser. */
class FakeAudio extends EventTarget {
  paused = true;
  currentTime = 0;
  duration = NaN;
  volume = 1;
  muted = false;
  error = null;
  buffered = { length: 0 };
  refuse = null; // the reason play() is turned down
  loads = 0;
  #src = null;

  later(type) {
    queueMicrotask(() => this.dispatchEvent(new Event(type)));
  }
  getAttribute(name) {
    return name === 'src' ? this.#src : null;
  }
  removeAttribute() {
    this.#src = null;
  }
  get src() {
    return this.#src;
  }
  set src(value) {
    this.#src = value;
    this.load();
  }
  load() {
    this.loads += 1;
    this.error = null;
    this.currentTime = 0;
    this.pause();
    this.later('emptied');
  }
  pause() {
    if (this.paused) return;
    this.paused = true;
    this.later('pause');
  }
  async play() {
    if (this.refuse) throw this.refuse;
    if (this.paused) this.later('play');
    this.paused = false;
    this.later('playing');
  }
  end() {
    this.paused = true;
    this.dispatchEvent(new Event('pause'));
    this.dispatchEvent(new Event('ended'));
  }
  fail() {
    this.error = { code: 4 };
    this.dispatchEvent(new Event('error'));
  }
}

const songs = [
  { id: 'new', title: 'New', audio: 'audio/new.mp3' },
  { id: 'silent', title: 'Silent', audio: null },
  { id: 'middle', title: 'Middle', audio: 'audio/middle.mp3' },
  { id: 'old', title: 'Old', audio: 'audio/old.mp3' },
];
const [first, silent, middle, last] = songs;
const settled = () => new Promise(resolve => setTimeout(resolve));

function memory(values = {}) {
  return {
    values,
    getItem: key => values[key] ?? null,
    setItem: (key, value) => void (values[key] = value),
  };
}

let audio;
let player;
let freed;
let events;

beforeEach(() => {
  audio = new FakeAudio();
  freed = [];
  events = [];
  player = createPlayer({
    audio,
    tracks: songs,
    storage: memory(),
    urls: { createObjectURL: file => `blob:${file.name}`, revokeObjectURL: url => freed.push(url) },
  });
  player.on(type => events.push(type));
});

describe('playing', () => {
  test('a chosen song does not start by itself', async () => {
    player.select(first);
    await settled();
    assert.equal(player.track, first);
    assert.equal(audio.src, first.audio);
    assert.equal(audio.paused, true);
    assert.equal(player.phase, 'paused');
  });

  test('plays, pauses and goes on with the same recording', async () => {
    await player.play(first);
    await settled();
    assert.equal(player.phase, 'playing');
    const { loads } = audio;
    player.toggle();
    await settled();
    assert.equal(player.phase, 'paused');
    player.toggle();
    await settled();
    assert.equal(player.phase, 'playing');
    assert.equal(audio.loads, loads, 'going on must not load the recording again');
  });

  test('changing songs in the middle of one leaves the new one playing', async () => {
    await player.play(first);
    await settled();
    const phases = [];
    player.on(() => phases.push(player.phase));
    player.play(middle);
    phases.length = 0;
    await settled();
    assert.equal(player.track, middle);
    assert.equal(audio.src, middle.audio);
    assert.equal(player.phase, 'playing');
    // The pause of the first song is reported only now. It is not about the second one.
    assert.ok(!phases.includes('paused'), phases.join());
  });

  test('previous and next follow the tree and pass over songs without a recording', async () => {
    await player.play(first);
    assert.equal(player.skip(-1), null);
    assert.equal(player.track, first);
    assert.equal(player.skip(1), middle);
    assert.equal(player.skip(-1), first);
    await settled();
    assert.equal(player.phase, 'playing');
  });

  test('the next song follows at the end, and the last one stops', async () => {
    await player.play(middle);
    await settled();
    audio.end();
    await settled();
    assert.equal(player.track, last);
    assert.equal(player.phase, 'playing');
    audio.end();
    await settled();
    assert.equal(player.track, last);
    assert.equal(player.phase, 'paused');
    assert.equal(audio.paused, true);
  });

  test('closing empties the player', async () => {
    await player.play(first);
    await settled();
    player.close();
    await settled();
    assert.equal(player.track, null);
    assert.equal(audio.src, null);
    assert.equal(audio.paused, true);
    assert.equal(player.ready, false);
    events.length = 0;
    player.close();
    assert.deepEqual(events, [], 'closing twice changes nothing');
  });

  test('seeking stays inside the song', () => {
    player.select(first);
    player.seek(10);
    assert.equal(audio.currentTime, 0, 'the length is not known yet');
    audio.duration = 200;
    player.seek(70);
    assert.equal(audio.currentTime, 70);
    player.seek(900);
    assert.equal(audio.currentTime, 200);
    player.seek(-3);
    assert.equal(audio.currentTime, 0);
  });
});

describe('when something goes wrong', () => {
  test('a refused start says so, and the next press starts', async () => {
    audio.refuse = Object.assign(new Error('Not now'), { name: 'NotAllowedError' });
    await player.play(first);
    assert.equal(player.phase, 'paused');
    assert.match(player.message, /再生ボタン/);
    audio.refuse = null;
    await player.play();
    await settled();
    assert.equal(player.phase, 'playing');
    assert.equal(player.message, '');
  });

  test('a recording that cannot be loaded is tried again', async () => {
    await player.play(first);
    await settled();
    audio.fail();
    assert.equal(player.phase, 'paused');
    assert.match(player.message, /接続を確認/);
    const { loads } = audio;
    audio.paused = true;
    await player.play();
    await settled();
    assert.equal(audio.loads, loads + 1);
    assert.equal(player.phase, 'playing');
    assert.equal(player.message, '');
  });

  test('being overtaken by another song is not a failure', async () => {
    audio.refuse = Object.assign(new Error('Interrupted'), { name: 'AbortError' });
    await player.play(first);
    assert.equal(player.message, '');
  });

  test('an emptied player ignores the error of the recording it let go', async () => {
    await player.play(first);
    player.close();
    audio.fail();
    assert.equal(player.message, '');
  });
});

describe('a file from this device, for a song without a recording', () => {
  const file = { name: 'demo.m4a', type: 'audio/mp4' };

  test('can be played but never moves on to another song', async () => {
    await player.play(silent);
    assert.equal(player.ready, false);
    assert.match(player.message, /音源未登録/);
    player.useLocalFile(file);
    assert.equal(player.ready, true);
    assert.match(player.message, /demo\.m4a/);
    await player.play();
    await settled();
    assert.equal(player.phase, 'playing');
    audio.end();
    await settled();
    assert.equal(player.track, silent);
    assert.equal(player.phase, 'paused');

    player.select(first);
    player.useLocalFile(file);
    audio.end();
    await settled();
    assert.equal(player.track, first, 'not even in place of a recording');
  });

  test('is let go when another file or song takes its place', () => {
    player.select(silent);
    player.useLocalFile(file);
    player.useLocalFile({ name: 'second.wav', type: 'audio/wav' });
    assert.deepEqual(freed, ['blob:demo.m4a']);
    player.select(first);
    assert.deepEqual(freed, ['blob:demo.m4a', 'blob:second.wav']);
    assert.equal(player.local, null);
  });

  test('has to be a sound', () => {
    player.select(silent);
    player.useLocalFile({ name: 'photo.png', type: 'image/png' });
    assert.equal(player.ready, false);
    assert.match(player.message, /音声ファイル/);
  });
});

describe('volume', () => {
  test('is remembered between visits', () => {
    const storage = memory();
    const before = createPlayer({ audio, tracks: songs, storage });
    before.useVolume(true);
    before.setVolume(0.35);
    const nextVisit = new FakeAudio();
    createPlayer({ audio: nextVisit, tracks: songs, storage }).useVolume(true);
    assert.equal(nextVisit.volume, 0.35);
    assert.equal(nextVisit.muted, false);
  });

  test('is always full where there is no control for it', () => {
    const storage = memory({ 'songtree:volume': '{"volume":0,"muted":true}' });
    const phone = createPlayer({ audio, tracks: songs, storage });
    phone.useVolume(false);
    assert.equal(audio.volume, 1);
    assert.equal(audio.muted, false);
    phone.useVolume(true);
    assert.equal(audio.muted, true, 'the wide window is as it was left');
  });

  test('turning it all the way down mutes; unmuting is always heard', () => {
    player.setVolume(0);
    assert.equal(player.muted, true);
    player.toggleMute();
    assert.equal(player.muted, false);
    assert.equal(player.volume, 0.5);
  });

  test('works without storage', () => {
    const full = { getItem: () => '{broken', setItem: () => { throw new Error('QuotaExceededError'); } };
    for (const storage of [null, full]) {
      const other = createPlayer({ audio, tracks: songs, storage });
      other.useVolume(true);
      assert.equal(audio.volume, 1);
      other.setVolume(0.5);
      assert.equal(audio.volume, 0.5);
    }
  });
});
