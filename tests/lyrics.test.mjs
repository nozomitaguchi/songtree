// Lyrics that follow their song: the file with the times, how it is matched with lyrics that
// were edited since, and what is lit at which moment. The words here are made up.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { lightAt, lightPlan, readTimes } from '../src/app/light-plan.js';
import { renderLyrics } from '../scripts/lib/markdown.mjs';
import { readTiming, timeLines } from '../scripts/lib/timing.mjs';

const WORDS = ['朝の電車に乗って', '知らない町へ行く', '窓の外は静かな雨', '傘はまだ開かない', '遠くで鐘が鳴る', '今日はここで降りよう'];
// Each line is sung for four seconds, every five seconds, from 10 s on.
const LINES = WORDS.map((text, index) => ({ text, from: 10 + 5 * index, to: 14 + 5 * index }));
const clock = time => `${String(Math.floor(time / 60)).padStart(2, '0')}:${(time % 60).toFixed(2).padStart(5, '0')}`;
const LRC = ['[length:00:45.00]', '', ...LINES.map(({ text, from, to }) => `[${clock(from)}]${text}<${clock(to)}>`)].join('\n');

describe('the file with the times', () => {
  test('has a time before each line and one where the voice ends', () => {
    assert.deepEqual(readTiming(LRC), { length: 45, lines: LINES });
    assert.deepEqual(readTiming(LRC.replaceAll('\n', '\r\n')), { length: 45, lines: LINES });
  });

  test('may come from another tool: without ends, with other tags, with an empty line for a pause', () => {
    const source = '[ti:町]\n[ar:だれか]\n[00:20]二行目\n[00:10.5] 一行目 \n[00:26.00]\n[01:02.25]三行目\nただの文字\n';
    assert.deepEqual(readTiming(source), {
      length: null,
      lines: [
        { text: '一行目', from: 10.5, to: 20 },
        { text: '二行目', from: 20, to: 26 },
        { text: '三行目', from: 62.25, to: 67.25 },
      ],
    });
  });

  test('a line that ends before it begins counts as one without an end', () => {
    assert.deepEqual(readTiming('[00:10.00]一<00:01.00>\n[00:15.00]二<00:18.00>').lines[0], { text: '一', from: 10, to: 15 });
  });
});

describe('lyrics that were edited', () => {
  const at = (...indexes) => indexes.map(index => [LINES[index].from, LINES[index].to]);
  const times = written => timeLines(written, LINES)?.map(ranges => ranges.map(range => range.map(time => Number(time.toFixed(2)))));
  const all = WORDS.map((text, index) => at(index));

  test('the same words get their times', () => {
    assert.deepEqual(times(WORDS), all);
  });

  test('spelling, punctuation and spaces do not matter', () => {
    const written = ['あさの電車にのって、', '知らない 町へ 行く', '「窓の外は静かな雨」', 'かさはまだひらかない…', '遠くでかねがなる', '今日はここで降りよう！'];
    assert.deepEqual(times(written), all);
  });

  test('a rewritten line keeps the place between its neighbours', () => {
    assert.deepEqual(times(WORDS.with(2, 'ガラスに落ちるしずく')), all);
  });

  test('a line more stays dark, a line less is passed over', () => {
    assert.deepEqual(times(WORDS.toSpliced(3, 0, '（間奏）')), all.toSpliced(3, 0, []));
    assert.deepEqual(times(WORDS.toSpliced(3, 1)), all.toSpliced(3, 1));
  });

  test('a line that was split is shared out by length, lines that were joined light up together', () => {
    assert.deepEqual(times(WORDS.toSpliced(0, 1, '朝の電車', 'に乗って')), [[[10, 12]], [[12, 14]], ...all.slice(1)]);
    assert.deepEqual(times(WORDS.toSpliced(0, 2, WORDS[0] + WORDS[1])), [at(0, 1), ...all.slice(2)]);
  });

  test('what is sung several times in a row may be written once, or each time', () => {
    const again = [...LINES, ...[40, 45, 50].map(from => ({ text: WORDS.at(-1), from, to: from + 4 }))];
    const ranges = [[35, 39], [40, 44], [45, 49], [50, 54]];
    assert.deepEqual(timeLines(WORDS, again).at(-1), ranges);
    assert.deepEqual(timeLines([...WORDS, ...Array(3).fill(WORDS.at(-1))], again).slice(-4), ranges.map(range => [range]));
  });

  test('other words get no times at all', () => {
    assert.equal(times(['海の底で眠る', '魚たちの夢', '泡がひとつ', 'のぼっていった']), undefined);
  });
});

describe('the lyrics on the page', () => {
  const plain = html => html.replace(/<\/?span[^>]*>/g, '');
  const sung = html => [...html.matchAll(/data-sung="([^"]*)"/g)].map(match => match[1]);
  const markdown = `${WORDS.slice(0, 4).join('\n')}\n\n${WORDS.slice(4).join('\n')}\n`;

  test('carry the times, and read the same as without them', () => {
    const { html, problem } = renderLyrics(markdown, LRC, 45.3);
    assert.equal(problem, null);
    assert.deepEqual(sung(html), ['10-14', '15-19', '20-24', '25-29', '30-34', '35-39']);
    assert.ok(html.startsWith(`<p><span class="line" data-sung="10-14">${WORDS[0]}</span><br>\n<span class="line" data-sung="15-19">`));
    assert.equal(plain(html), renderLyrics(markdown).html);
  });

  test('keep their emphasis, also across lines, and their headings', () => {
    const styled = `## 一番\n\n**${WORDS[0]}\n${WORDS[1]}**\n${WORDS[2]}\n*${WORDS[3]}*\n\n${WORDS[4]}\n${WORDS[5]}\n`;
    const { html, problem } = renderLyrics(styled, LRC);
    assert.equal(problem, null);
    assert.deepEqual(sung(html), ['10-14 15-19', '20-24', '25-29', '30-34', '35-39']);
    assert.equal(plain(html), renderLyrics(styled).html);
  });

  test('a line without a time is named, and the others light up', () => {
    const { html, problem } = renderLyrics(`${markdown}\nもう一行だけ\n`, LRC);
    assert.match(problem, /もう一行だけ$/);
    assert.equal(sung(html).length, WORDS.length);
  });

  test('times of another recording or of other words are left out, not guessed', () => {
    for (const [lyrics, length] of [[markdown, 61], ['まったく別の歌\nここにはない言葉\n', 45]]) {
      const { html, problem } = renderLyrics(lyrics, LRC, length);
      assert.match(problem, /^no line will light up/);
      assert.equal(html, renderLyrics(lyrics).html);
    }
  });
});

describe('the light', () => {
  const sing = (...times) => lightPlan(times.map(([from, to], index) => ({ line: index, from, to })));
  const litAt = (plan, time) => lightAt(plan, time).lit?.line ?? null;

  test('is on the line being sung, and there just before the voice', () => {
    const plan = sing([10, 14], [15, 19]);
    assert.deepEqual([0, 9.7, 9.9, 12, 14.7, 14.9, 18].map(time => litAt(plan, time)), [null, null, 0, 0, 0, 1, 1]);
  });

  test('waits over a short pause, and goes out in a long one and at the end', () => {
    const plan = sing([10, 14], [17, 20], [40, 44]);
    assert.deepEqual([15, 16.5, 20.5, 22, 39, 39.9, 44.5, 46].map(time => litAt(plan, time)), [0, 0, 1, null, null, 2, 2, null]);
  });

  test('says when to look again', () => {
    const plan = sing([10, 14], [40, 44]);
    const looks = [];
    for (let time = 0; time < Infinity; ) looks.push((time = lightAt(plan, time).until));
    assert.deepEqual(looks, [9.8, 15, 39.8, 45, Infinity]);
    assert.deepEqual(lightAt([], 3), { lit: null, until: Infinity });
  });

  test('takes the times as the build writes them, in any order', () => {
    assert.deepEqual(readTimes('16.23-21.36 23-27.1'), [[16.23, 21.36], [23, 27.1]]);
    assert.deepEqual(lightPlan([{ line: 'b', from: 20, to: 22 }, { line: 'a', from: 10, to: 12 }]).map(entry => entry.line), ['a', 'b']);
  });
});
