// The recordings as they are served. The sound stays the same to the last bit; what is
// around it changes, because two things in the files from Suno do not suit this site:
//
//   - They carry the lyrics, also those that may not be published (AGENTS.md), and some a
//     picture of 600 KB, which would be loaded before the first sound. Both are left out.
//     What says who made the recording, and with what, stays.
//   - Their bitrate varies, and browsers find a place in such a file by a coarse table.
//     After a jump Chrome plays up to 1.5 seconds away from where it says it is, and the
//     lyrics would light up at the wrong moment. For a song whose lyrics follow it, the
//     same frames are laid out evenly: then a place in the file follows from the time alone.
//
// An MP3 is a row of frames. Each has a header, side information and a part of one long
// stream of sound data. The data of a frame may begin up to 511 bytes before the frame
// itself, in space the frames before it left over. So the data can be moved into frames of
// other sizes without being touched: only the size in each header and the pointer back to
// where the data begins are written anew.

const RATES = [32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320]; // kbit/s, MPEG-1 Layer III
const FREQUENCIES = [44100, 48000, 32000];
const SAMPLES = 1152; // in a frame
const REACH = 511; // how far back the data of a frame may begin

/** `count` bits of `bytes`, starting `bit` bits after byte `at`. */
function bits(bytes, at, bit, count) {
  let value = 0;
  for (let i = bit; i < bit + count; i++) value = value * 2 + ((bytes[at + (i >> 3)] >> (7 - (i & 7))) & 1);
  return value;
}

/** Where the tag at the start of the file ends. */
function tagEnd(bytes) {
  if (bytes.toString('latin1', 0, 3) !== 'ID3') return 0;
  const size = [6, 7, 8, 9].reduce((sum, at) => sum * 128 + (bytes[at] & 127), 0);
  return 10 + size + (bytes[5] & 16 ? 10 : 0);
}

/** The header at `at`, or null if no MPEG-1 Layer III frame of a listed rate begins there. */
function readHeader(bytes, at) {
  if (at + 4 > bytes.length) return null;
  const word = bytes.readUInt32BE(at);
  const rate = RATES[((word >>> 12) & 15) - 1];
  const frequency = FREQUENCIES[(word >>> 10) & 3];
  if (word >>> 21 !== 0x7ff || ((word >>> 19) & 3) !== 3 || ((word >>> 17) & 3) !== 1 || !rate || !frequency) return null;
  const mono = ((word >>> 6) & 3) === 3;
  return {
    word,
    rate,
    frequency,
    channels: mono ? 1 : 2,
    size: Math.floor((144000 * rate) / frequency) + ((word >>> 9) & 1),
    checksum: (word >>> 16) & 1 ? 0 : 2,
    side: mono ? 17 : 32,
  };
}

/**
 * Takes a recording apart: { tag, info, frames }. `info` is the first frame if it only
 * describes the others; a frame of sound is { at, word, frequency, side, data }, where `at`
 * is its place in the file. Null if the file is not the kind of MP3 this module knows.
 */
export function readRecording(bytes) {
  const start = tagEnd(bytes);
  const found = [];
  for (let at = start, header; (header = readHeader(bytes, at)) && at + header.size <= bytes.length; at += header.size) {
    found.push({ ...header, at });
  }
  if (found.length < 2) return null;
  if (found.some(frame => frame.frequency !== found[0].frequency || frame.channels !== found[0].channels)) return null;

  const first = found[0];
  const mark = first.at + 4 + first.checksum + first.side;
  const info = ['Xing', 'Info'].includes(bytes.toString('latin1', mark, mark + 4)) ? bytes.subarray(mark, first.at + first.size) : null;
  if (info) found.shift();

  // The stream of sound data: what is left of every frame behind its side information.
  const parts = found.map(frame => bytes.subarray(frame.at + 4 + frame.checksum + frame.side, frame.at + frame.size));
  const stream = Buffer.concat(parts);
  let own = 0;
  const frames = [];
  for (const [index, { word, frequency, channels, checksum, side, at }] of found.entries()) {
    const sideAt = at + 4 + checksum;
    const begin = own - bits(bytes, sideAt, 0, 9);
    let length = 0;
    // Behind the pointer, some private bits and the scale factor choice: two granules of 59 bits per channel.
    const granules = 9 + (channels === 1 ? 5 : 3) + 4 * channels;
    for (let part = 0; part < 2 * channels; part++) length += bits(bytes, sideAt, granules + 59 * part, 12);
    const end = begin + Math.ceil(length / 8);
    own += parts[index].length;
    if (begin < 0 || end > own) return null; // not in order; better left alone
    frames.push({ at, word, frequency, side: bytes.subarray(sideAt, sideAt + side), data: stream.subarray(begin, end) });
  }
  return { tag: bytes.subarray(0, start), info, frames };
}

const overhead = frame => 4 + frame.side.length;

/**
 * Sizes for the frames, each close to what `rate` asks for, so that the file grows evenly.
 * Loud moments need larger frames; the next ones are smaller until the file is even again.
 * Returns { headers, drift }, or null if the sound does not fit at all. `drift` is how far
 * the file ever strays, in seconds.
 */
function layOut(frames, rate) {
  const { frequency } = frames[0];
  const even = (144000 * rate) / frequency;
  const choices = RATES.flatMap((kbits, index) => {
    const size = (144000 * kbits) / frequency;
    return Number.isInteger(size)
      ? [{ size, index: index + 1, padding: 0 }]
      : [0, 1].map(padding => ({ size: Math.floor(size) + padding, index: index + 1, padding }));
  });
  const largest = choices.at(-1).size;

  // How much must be left over in front of each frame for everything behind it to fit.
  const reserve = new Int32Array(frames.length + 1);
  for (let i = frames.length - 1; i >= 0; i--) {
    const beyond = frames[i].data.length + overhead(frames[i]) - largest;
    reserve[i] = Math.max(0, beyond, reserve[i + 1] + beyond);
    if (reserve[i] > REACH) return null;
  }

  const headers = [];
  let left = 0;
  let strayed = 0;
  let worst = 0;
  for (const [i, frame] of frames.entries()) {
    const wish = even - strayed;
    const need = frame.data.length + overhead(frame) - left + reserve[i + 1];
    const fitting = choices.filter(choice => choice.size >= need);
    if (!fitting.length) return null;
    const choice = fitting.reduce((best, next) => (Math.abs(next.size - wish) < Math.abs(best.size - wish) ? next : best));
    headers.push(choice);
    left = Math.min(REACH, left + choice.size - overhead(frame) - frame.data.length);
    strayed += choice.size - even;
    worst = Math.max(worst, Math.abs(strayed));
  }
  return { headers, drift: ((worst / even) * SAMPLES) / frequency };
}

/** The checksum LAME puts behind its part of the first frame. */
function crc16(bytes) {
  let crc = 0;
  for (const byte of bytes) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = crc & 1 ? (crc >> 1) ^ 0xa001 : crc >> 1;
  }
  return crc;
}

/** The first frame: how long the recording is, and how much silence the encoder put around it. */
function infoFrame({ info, frames }, { index, size, bytes }) {
  const frame = Buffer.alloc(size);
  frame.writeUInt32BE(withSize(frames[0].word, { index, padding: 0 }), 0);
  let at = overhead(frames[0]);
  at += frame.write('Info', at, 'latin1');
  at = frame.writeUInt32BE(0b0011, at); // what follows: the number of frames and of bytes, no table
  at = frame.writeUInt32BE(frames.length, at);
  at = frame.writeUInt32BE(bytes, at);
  const flags = info?.readUInt32BE(4) ?? 0;
  const encoder = 8 + (flags & 1 ? 4 : 0) + (flags & 2 ? 4 : 0) + (flags & 4 ? 100 : 0) + (flags & 8 ? 4 : 0);
  if (info && /^(LAME|Lavc|Lavf)/.test(info.toString('latin1', encoder, encoder + 4))) {
    const kept = frame.subarray(at, at + 36);
    info.copy(kept, 0, encoder, encoder + 36);
    kept[9] = (kept[9] & 0xf0) | 1; // an even bitrate
    kept.writeUInt32BE(bytes, 28);
    kept.writeUInt16BE(0, 32);
    kept.writeUInt16BE(crc16(frame.subarray(0, at + 34)), 34);
  }
  return frame;
}

/** A frame header with another size, and without a checksum. */
const withSize = (word, { index, padding }) => ((word & 0xffff01ff) | (1 << 16) | (index << 12) | (word & 0xc00) | (padding << 9)) >>> 0;

/**
 * What stays of a tag: title, artist, tools, links and comments, all of them short, and the
 * signed statement of where the recording comes from (C2PA, in a GEOB frame). Lyrics and
 * pictures go, also lyrics that a tool has put into a comment.
 */
const stays = (id, size) => id === 'GEOB' || (/^(T|W|COMM)/.test(id) && size < 1000);

/** The tag without the rest. One of an older kind is left out as a whole. */
function plainTag(tag) {
  const version = tag[3];
  const kept = [];
  if ((version === 3 || version === 4) && !(tag[5] & 0xc0)) {
    for (let at = 10; at + 10 <= tag.length && tag[at]; ) {
      const size =
        version === 4
          ? [4, 5, 6, 7].reduce((sum, i) => sum * 128 + (tag[at + i] & 127), 0)
          : tag.readUInt32BE(at + 4);
      if (stays(tag.toString('latin1', at, at + 4), size)) kept.push(tag.subarray(at, at + 10 + size));
      at += 10 + size;
    }
  }
  if (!kept.length) return Buffer.alloc(0);
  const body = Buffer.concat(kept);
  const head = Buffer.from([0x49, 0x44, 0x33, version, 0, 0, 0, 0, 0, 0]);
  for (let i = 0; i < 4; i++) head[9 - i] = Math.floor(body.length / 128 ** i) & 127;
  return Buffer.concat([head, body]);
}

/** The longest the file may stray from an even pace: about the blink of a screen. */
const MAX_DRIFT = 0.05; // seconds

/** The frames in even order: { first, sound, drift }, or null if no rate can hold them. */
function even(recording) {
  const { frames } = recording;
  for (const rate of RATES) {
    const layout = layOut(frames, rate);
    if (!layout || layout.drift > MAX_DRIFT) continue;
    const { headers, drift } = layout;
    const sound = Buffer.alloc(headers.reduce((sum, header) => sum + header.size, 0));
    const spaces = []; // of every frame: where its own space begins, in the file and in the stream
    let at = 0;
    let own = 0;
    for (const [i, frame] of frames.entries()) {
      spaces.push([at + overhead(frame), own]);
      at += headers[i].size;
      own += headers[i].size - overhead(frame);
    }
    let end = 0; // of the data written so far, in the stream
    let home = 0; // the frame whose space is being filled
    for (const [i, frame] of frames.entries()) {
      const [space, mine] = spaces[i];
      const begin = Math.max(end, mine - REACH);
      const head = space - overhead(frame);
      sound.writeUInt32BE(withSize(frame.word, headers[i]), head);
      frame.side.copy(sound, head + 4);
      sound[head + 4] = (mine - begin) >> 1;
      sound[head + 5] = (((mine - begin) & 1) << 7) | (sound[head + 5] & 127);
      for (let done = 0; done < frame.data.length; ) {
        const position = begin + done;
        while (home + 1 < spaces.length && position >= spaces[home + 1][1]) home += 1;
        const room = (home + 1 < spaces.length ? spaces[home + 1][1] : own) - position;
        done += frame.data.copy(sound, spaces[home][0] + position - spaces[home][1], done, Math.min(done + room, frame.data.length));
      }
      end = begin + frame.data.length;
    }
    const size = Math.floor((144000 * rate) / frames[0].frequency);
    const first = infoFrame(recording, { index: RATES.indexOf(rate) + 1, size, bytes: size + sound.length });
    return { first, sound, drift };
  }
  return null;
}

/**
 * The recording for the site: { bytes, seconds, drift }. The sound is the same, and the tag
 * says what this is and where it comes from. `drift` is how far a browser can be off after a jump,
 * in seconds; null unless the recording was `steady`, laid out evenly. A file of a kind
 * unknown to this module comes back as it is, without `seconds`.
 */
export function serveRecording(bytes, { steady = false } = {}) {
  const recording = readRecording(bytes);
  if (!recording) return { bytes, seconds: null, drift: null };
  const { tag, frames } = recording;
  const seconds = (frames.length * SAMPLES) / frames[0].frequency;
  const laid = steady ? even(recording) : null;
  const rest = laid ? [laid.first, laid.sound] : [bytes.subarray(tag.length)];
  return { bytes: Buffer.concat([plainTag(tag), ...rest]), seconds, drift: laid?.drift ?? null };
}
