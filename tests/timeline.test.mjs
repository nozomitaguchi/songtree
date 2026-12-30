// The order of the tree, which is also the play order, and the lines that connect it.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { describe, test } from 'node:test';
import { eventLabel, eventYear, makeRows, playlist } from '../scripts/lib/timeline.mjs';
import { adjacent, playable } from '../src/app/playlist.js';
import { graphPaths } from '../src/graph.js';

const root = new URL('../', import.meta.url);
const tracks = JSON.parse(await readFile(new URL('data/tracks.json', root), 'utf8'));
const events = JSON.parse(await readFile(new URL('data/history.json', root), 'utf8'));
const rows = makeRows(events, tracks);
const songs = rows.filter(row => row.kind === 'song');
const ids = songs.map(row => row.track.id);
const below = id => ids[ids.indexOf(id) + 1];

/** The given songs in the order they have on the page. Songs added later do not matter. */
const asShown = confirmed => ids.filter(id => confirmed.includes(id));

describe('order of the tree', () => {
  test('every song once, the newest at the top and the birth at the bottom', () => {
    assert.deepEqual([...ids].sort(), tracks.map(track => track.id).sort());
    assert.equal(rows.at(-1).event.id, 'birth');
    const age = rows.filter(row => row.branch === 'main').map(row => events.indexOf(row.event));
    assert.deepEqual(age, [...age].sort((a, b) => b - a));
  });

  // Confirmed by the owner, see AGENTS.md. Do not change these to make a test pass.
  test('the confirmed order of the songs of patalp, felice and the rock band', () => {
    for (const [unit, confirmed] of Object.entries({
      patalp: ['supira', 'dokomadega-boku', 'hanabi', 'ai-no-uta', 'kochobai', 'machiawase', 'taisetsu-na-hito-e'],
      felice: ['white-trip', 'sora', 'midflower', 'two-of-us', 'fake'],
      rock: ['finder', 'moonbow'],
    })) {
      assert.deepEqual(asShown(confirmed), confirmed, unit);
      for (const id of confirmed) assert.equal(songs.find(row => row.track.id === id).branch, unit, id);
    }
    assert.equal(below('machiawase'), 'taisetsu-na-hito-e');
    assert.equal(below('two-of-us'), 'fake');
  });

  test('milestones show a year and a short label, and some are kept in the data only', () => {
    for (const { event } of rows.filter(row => row.kind === 'event')) {
      assert.match(eventYear(event), /^\d{4}$/, event.id);
      assert.ok(eventLabel(event).length <= 30, event.id);
    }
    assert.ok(!rows.some(row => row.kind === 'event' && row.event.displayMilestone === false));
  });

  test('units of the same time are woven together, and a song can be pinned below another', () => {
    const track = id => ({ id });
    const made = makeRows(
      [
        { id: 'school', trackIds: ['s1'] },
        { id: 'felice', trackIds: ['f1', 'f2'], concurrentWith: 'patalp' },
        { id: 'patalp', trackIds: ['p1', 'p2', 'p3'], concurrentWith: 'felice' },
        { id: 'work', trackIds: ['w1'] },
      ],
      [...['s1', 'f1', 'f2', 'p1', 'p2', 'w1'].map(track), { id: 'p3', displayAfterTrackId: 'p1' }],
    );
    const shown = made.map(row => (row.kind === 'song' ? row.track.id : row.event.id));
    assert.deepEqual(shown, ['w1', 'work', 'p2', 'f2', 'p1', 'p3', 'f1', 'patalp', 'felice', 's1', 'school']);
  });
});

describe('play order', () => {
  const list = songs.map(({ track }) => ({ id: track.id, audio: track.audioSrc }));

  test('is the tree from top to bottom, and ends at both ends', () => {
    const inOrder = playable(list).map(track => track.id);
    assert.deepEqual(inOrder, playlist(rows).map(track => track.id));
    assert.deepEqual(inOrder, ids.filter(id => inOrder.includes(id)));
    inOrder.forEach((id, index) => {
      assert.equal(adjacent(list, id, 1)?.id, inOrder[index + 1]);
      assert.equal(adjacent(list, id, -1)?.id, inOrder[index - 1]);
    });
  });

  test('passes over songs without a recording', () => {
    const some = [{ id: 'new', audio: 'new.mp3' }, { id: 'silent', audio: null }, { id: 'old', audio: 'old.mp3' }];
    assert.equal(adjacent(some, 'new', 1).id, 'old');
    assert.equal(adjacent(some, 'old', -1).id, 'new');
    assert.equal(adjacent(some, 'silent', 1), null);
  });
});

describe('lines', () => {
  const lanes = { main: 10, rock: 30, felice: 30, patalp: 50 };
  const paths = graphPaths(rows.map((row, index) => ({ branch: row.branch, y: index * 100 })), lanes);
  const line = branch => paths.find(path => path.branch === branch);
  const yOf = predicate => rows.findIndex(predicate) * 100;
  const start = path => path.d.match(/^M(\S+) (\S+)C/).slice(1).map(Number);

  test('one trunk through every row, and one line per branch', () => {
    assert.deepEqual(paths.map(path => path.branch).sort(), ['felice', 'main', 'patalp', 'rock']);
    assert.equal(line('main').d, `M10 ${(rows.length - 1) * 100}V${yOf(row => row.branch === 'main')}`);
  });

  test('each branch leaves the trunk at its own time and ends at its newest song', () => {
    const lastBefore = branch => rows.findIndex((row, index) => row.branch === 'main' && index > rows.findLastIndex(other => other.branch === branch)) * 100;
    for (const branch of ['rock', 'felice', 'patalp']) {
      assert.deepEqual(start(line(branch)), [lanes.main, lastBefore(branch)], branch);
      assert.ok(line(branch).d.endsWith(`V${yOf(row => row.branch === branch)}`), branch);
    }
    assert.ok(start(line('rock'))[1] > start(line('felice'))[1], 'the units of later years do not start at the school band');
  });

  test('nothing to draw gives nothing', () => {
    assert.deepEqual(graphPaths([], lanes), []);
    assert.deepEqual(graphPaths([{ branch: 'rock', y: 0 }], lanes), [], 'a branch needs a trunk to leave');
  });
});
