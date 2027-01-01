// When each line of the lyrics is sung: content/songs/<track id>/lyrics.lrc.
//
//   [length:03:55.56]
//   [00:16.23]手を握るのは照れるけど<00:21.02>
//
// A time in front of each line, and where the voice ends behind it: the usual format for
// lyrics that follow a song, so files from other tools work as well.
//
// The file keeps the words as they were when it was made, and lyrics.md can be edited
// freely: every line of the lyrics is looked up here by its words. Spelling, line breaks,
// a line more or less: the others keep their time. What cannot be found is not lit up.

const CLOCK = String.raw`(\d+):(\d+(?:[.:]\d+)?)`;
const LINE = new RegExp(String.raw`^\s*\[${CLOCK}\](.*?)(?:<${CLOCK}>)?\s*$`);
const LENGTH = new RegExp(String.raw`^\s*\[length:\s*${CLOCK}\s*\]`, 'im');

const seconds = (minutes, rest) => Number(minutes) * 60 + Number(rest.replace(':', '.'));

/** { length, lines: [{ text, from, to }] }, in the order they are sung. `length` is of the recording, or null. */
export function readTiming(source) {
  const length = source.match(LENGTH);
  const rows = [];
  for (const row of source.split('\n')) {
    const match = row.match(LINE);
    if (!match) continue;
    const from = seconds(match[1], match[2]);
    const to = match[4] ? seconds(match[4], match[5]) : null;
    rows.push({ text: match[3].trim(), from, to: to > from ? to : null });
  }
  rows.sort((a, b) => a.from - b.from);
  // Without an end of its own a line lasts until the next time in the file, which may be an empty line.
  rows.forEach((row, index) => (row.to ??= rows[index + 1]?.from ?? row.from + 5));
  return { length: length ? seconds(length[1], length[2]) : null, lines: rows.filter(row => row.text) };
}

/** Only what is sung: no spaces, no punctuation, wide and narrow letters alike. */
const words = text => [...text.normalize('NFKC').toLowerCase()].filter(char => /[\p{L}\p{N}]/u.test(char));

/** How many characters two texts have in common, in the same order. */
function shared(a, b) {
  let row = new Uint16Array(b.length + 1);
  for (const char of a) {
    const next = new Uint16Array(b.length + 1);
    for (let j = 0; j < b.length; j++) next[j + 1] = char === b[j] ? row[j] + 1 : Math.max(row[j + 1], next[j]);
    row = next;
  }
  return row[b.length];
}

const MOST = 0.6;
/** Whether most of a line is found in the other one, given what they have in common. */
const within = (line, common) => common > line.length * MOST;

/** With less than this share of common characters, the words are those of another recording. */
const SAME_SONG = 0.5;

/**
 * Finds when each written line is sung: a list of [from, to] for every line, empty where the
 * recording has nothing like it. Null if the two have little in common.
 *
 * Both are in order, so they are paired from top to bottom, and of all ways to do that the
 * one with the most common characters wins. One sung line for one written line is the rule,
 * but a line may have been split or joined since, or left out, and what is sung several
 * times in a row may be written once.
 */
export function timeLines(written, lines) {
  const texts = written.map(words);
  const sung = lines.map(line => words(line.text));
  const common = texts.map(text => sung.map(other => shared(text, other)));
  const alike = (i, j) => within(texts[i], common[i][j]) && within(sung[j], common[i][j]);

  const best = [...texts, null].map(() => []); // best[i][j]: the best pairing of the first i written and j sung lines
  best[0][0] = { score: 0, common: 0 };
  for (let i = 0; i <= texts.length; i++) {
    for (let j = 0; j <= sung.length; j++) {
      const here = best[i][j];
      /** From here on, the next m written and n sung lines belong together. */
      const offer = (m, n, { shares = 0, cost = 0, again = false } = {}) => {
        const score = here.score + shares - cost;
        if (best[i + m][j + n]?.score >= score) return;
        best[i + m][j + n] = { score, common: here.common + (again ? 0 : shares), step: { m, n, again } };
      };
      if (i < texts.length) offer(1, 0);
      if (j < sung.length) offer(0, 1);
      if (i && j && j < sung.length && alike(i - 1, j - 1) && alike(i - 1, j)) {
        offer(0, 1, { shares: common[i - 1][j], cost: 0.5, again: true });
      }
      if (i === texts.length || j === sung.length || !texts[i].length) continue;
      // A pair is offered before two lines that are left out one after the other, and wins if both
      // are worth the same. So a line that was rewritten keeps its place between two known ones.
      offer(1, 1, { shares: common[i][j] });
      for (const size of [2, 3]) {
        if (i + size <= texts.length && within(texts[i], common[i][j])) {
          offer(size, 1, { shares: shared(texts.slice(i, i + size).flat(), sung[j]), cost: 0.5 });
        }
        if (j + size <= sung.length && within(sung[j], common[i][j])) {
          offer(1, size, { shares: shared(texts[i], sung.slice(j, j + size).flat()), cost: 0.5 });
        }
      }
    }
  }

  let [i, j] = [texts.length, sung.length];
  if (best[i][j].common < texts.flat().length * SAME_SONG) return null;
  const times = written.map(() => []);
  while (i || j) {
    const { m, n, again } = best[i][j].step;
    i -= m;
    j -= n;
    if (again) times[i - 1].unshift([lines[j].from, lines[j].to]);
    else if (m === 1) times[i].unshift(...lines.slice(j, j + n).map(({ from, to }) => [from, to]));
    else if (n) {
      // One sung line for several written ones: each gets the share its length asks for.
      const { from, to } = lines[j];
      const all = texts.slice(i, i + m).flat().length;
      let done = 0;
      for (let k = i; k < i + m; k++) {
        const start = from + ((to - from) * done) / all;
        done += texts[k].length;
        times[k].unshift([start, from + ((to - from) * done) / all]);
      }
    }
  }
  return times;
}
