// Lyrics and Production notes: content/songs/<track id>/*.md → HTML.
import { readFile } from 'node:fs/promises';
import MarkdownIt from 'markdown-it';
import { readTiming, timeLines } from './timing.mjs';

// html:false keeps raw HTML in the Markdown from reaching the page.
// breaks:true keeps the line breaks of lyrics.
const markdown = new MarkdownIt({ html: false, breaks: true });
const contentRoot = new URL('../../content/songs/', import.meta.url);

async function readText(trackId, filename) {
  try {
    return await readFile(new URL(`${trackId}/${filename}`, contentRoot), 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

/** The lines of a paragraph, each a list of tokens. Bold text across a line break keeps its lines together. */
function linesOf(paragraph) {
  const lines = [[]];
  let depth = 0;
  for (const token of paragraph.children) {
    depth += token.nesting;
    if (!depth && ['softbreak', 'hardbreak'].includes(token.type)) lines.push([]);
    else lines.at(-1).push(token);
  }
  return lines;
}

/**
 * Writes onto each line of the lyrics when it is heard: <span class="line" data-sung="16.23-21.36">,
 * with several times if it is sung several times. Returns what is wrong, or null.
 */
function addTimes(tokens, timing, length) {
  if (length && timing.length && Math.abs(length - timing.length) > 1) {
    return `no line will light up: lyrics.lrc is for a recording of ${timing.length} s, and this one has ${length.toFixed(2)} s`;
  }
  const paragraphs = tokens.filter((token, index) => tokens[index - 1]?.type === 'paragraph_open');
  const split = paragraphs.map(linesOf);
  const lines = split.flat();
  const texts = lines.map(line => line.map(token => token.content).join(''));
  const times = timeLines(texts, timing.lines);
  if (!times) return 'no line will light up: lyrics.lrc holds other words than lyrics.md';

  const html = content => ({ type: 'html_inline', content });
  for (const [index, line] of lines.entries()) {
    const sung = times[index].map(range => range.map(time => Number(time.toFixed(2))).join('-')).join(' ');
    line.unshift(html(sung ? `<span class="line" data-sung="${sung}">` : '<span class="line">'));
    line.push(html('</span>'));
  }
  for (const [index, paragraph] of paragraphs.entries()) {
    paragraph.children = split[index].flatMap((line, at) => (at ? [{ type: 'softbreak' }, ...line] : line));
  }
  const dark = texts.filter((text, index) => text && !times[index].length);
  return dark.length ? `these lines will not light up, lyrics.lrc does not know them: ${dark.join(' / ')}` : null;
}

/**
 * Lyrics as HTML: { html, problem }. `lrc` holds their times (see timing.mjs) for a recording
 * of `length` seconds. Times that do not fit are left out, and `problem` says so.
 */
export function renderLyrics(lyrics, lrc = null, length = null) {
  const tokens = markdown.parse(lyrics, {});
  const problem = lrc === null ? null : addTimes(tokens, readTiming(lrc), length);
  return { html: markdown.renderer.render(tokens, markdown.options, {}), problem };
}

/**
 * { [track id]: { lyrics, notes } } as HTML. Missing or empty files give ''.
 * Lyrics the owner did not write must not exist at all, so a lyrics.md, or the same words
 * with their times in lyrics.lrc, stops the build for such a song instead of being skipped quietly.
 * @param lengths  of the recordings, in seconds, by track id
 * @param notices  takes a word about lyrics that cannot follow their song; nothing stops for that
 */
export async function renderSongContent(tracks, { lengths = {}, notices = [] } = {}) {
  const content = Object.create(null);
  for (const track of tracks) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(track.id)) {
      throw new Error(`Invalid track ID: ${track.id}`);
    }
    const lyrics = await readText(track.id, 'lyrics.md');
    const lrc = await readText(track.id, 'lyrics.lrc');
    if ((lyrics ?? lrc) !== null && track.lyricsByOwner !== true) {
      throw new Error(`${track.id}: lyrics.md and lyrics.lrc are only allowed for owner-written lyrics`);
    }
    const notes = await readText(track.id, 'production-notes.md');
    const { html, problem } = renderLyrics(lyrics ?? '', lyrics && lrc, lengths[track.id]);
    if (problem) notices.push(`${track.id}: ${problem}`);
    content[track.id] = { lyrics: html, notes: markdown.render(notes ?? '') };
  }
  return content;
}
