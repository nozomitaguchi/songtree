// The recordings as they are served: the same sound as in public/audio, in another wrapping.
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { describe, test } from 'node:test';
import { readRecording, serveRecording } from '../scripts/lib/mp3.mjs';

const folder = new URL('../public/audio/', import.meta.url);
const names = (await readdir(folder)).filter(name => name.endsWith('.mp3'));

/** A frame without what only says where its data lies: the size, the padding, the checksum, the pointer. */
function sound({ word, side, data }) {
  const rest = Buffer.from(side);
  rest[0] = 0;
  rest[1] &= 127;
  return [(word & 0xfffe0dff) >>> 0, rest, data];
}

function sameSound(served, original, name) {
  assert.equal(served.frames.length, original.frames.length, name);
  for (const [index, frame] of served.frames.entries()) {
    const [word, side, data] = sound(frame);
    const [firstWord, firstSide, firstData] = sound(original.frames[index]);
    if (word !== firstWord || !side.equals(firstSide) || !data.equals(firstData)) assert.fail(`${name}: frame ${index} sounds different`);
  }
}

/** What is in the tag at the start of a file: [[name, content]]. */
function tagged(tag) {
  const found = [];
  for (let at = 10; at + 10 <= tag.length && tag[at]; ) {
    const size = tag[3] === 4 ? [4, 5, 6, 7].reduce((sum, i) => sum * 128 + tag[at + i], 0) : tag.readUInt32BE(at + 4);
    found.push([tag.toString('latin1', at, at + 4), tag.subarray(at + 10, at + 10 + size)]);
    at += 10 + size;
  }
  return found;
}

describe('a recording as it is served', () => {
  for (const steady of [false, true]) {
    test(`is the same sound${steady ? ', laid out evenly' : ''}, and its tag has no lyrics and no picture`, async () => {
      let even = 0;
      const size = { original: 0, served: 0 };
      for (const name of names) {
        const bytes = await readFile(new URL(name, folder));
        const original = readRecording(bytes);
        if (!original) continue; // another kind of file is served as it is
        const { bytes: served, seconds, drift } = serveRecording(bytes, { steady });
        const recording = readRecording(served);
        sameSound(recording, original, name);
        for (const [id, { length }] of tagged(recording.tag)) assert.ok(id === 'GEOB' || (/^(T...|W...|COMM)$/.test(id) && length < 1000), `${name}: ${id}`);
        // Where the recording comes from stays on it, as its maker has signed it.
        const signed = tag => tagged(tag).find(([id, content]) => id === 'GEOB' && content.includes('application/c2pa'))?.[1];
        assert.deepEqual(signed(recording.tag), signed(original.tag), name);
        size.original += bytes.length;
        size.served += served.length;
        if (drift === null) continue;
        even += 1;

        // A browser takes the place in the file for the time in the song.
        const { at: start } = recording.frames[0];
        const perFrame = seconds / recording.frames.length;
        for (const [index, { at }] of recording.frames.entries()) {
          const off = ((at - start) / (served.length - start)) * seconds - index * perFrame;
          if (Math.abs(off) > 0.1) assert.fail(`${name}: ${off.toFixed(2)} s off at ${(index * perFrame).toFixed(1)} s`);
        }
      }
      // A single file may be of a kind that cannot be laid out. It is played all the same.
      if (steady) assert.ok(even > names.length / 2, `${even} of ${names.length}`);
      else assert.equal(even, 0);
      assert.ok(size.served < size.original * 1.3, `${size.served} bytes for ${size.original}`);
    });
  }

  test('of an unknown kind stays as it is', () => {
    for (const bytes of [Buffer.alloc(0), Buffer.from('not a recording'), Buffer.alloc(5000, 0xff)]) {
      assert.deepEqual(serveRecording(bytes, { steady: true }), { bytes, seconds: null, drift: null });
    }
  });
});
