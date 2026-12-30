// Lyrics and Production notes: content/songs/<track id>/*.md → HTML.
import { readFile } from 'node:fs/promises';
import MarkdownIt from 'markdown-it';

// html:false keeps raw HTML in the Markdown from reaching the page.
// breaks:true keeps the line breaks of lyrics.
const markdown = new MarkdownIt({ html: false, breaks: true });
const contentRoot = new URL('../../content/songs/', import.meta.url);

async function readMarkdown(trackId, filename) {
  try {
    return await readFile(new URL(`${trackId}/${filename}`, contentRoot), 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

/**
 * { [track id]: { lyrics, notes } } as HTML. Missing or empty files give ''.
 * Lyrics the owner did not write must not exist at all, so a lyrics.md for such
 * a song stops the build instead of being skipped quietly.
 */
export async function renderSongContent(tracks) {
  const content = Object.create(null);
  for (const track of tracks) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(track.id)) {
      throw new Error(`Invalid track ID: ${track.id}`);
    }
    const lyrics = await readMarkdown(track.id, 'lyrics.md');
    if (lyrics !== null && track.lyricsByOwner !== true) {
      throw new Error(`${track.id}: lyrics.md is only allowed for owner-written lyrics`);
    }
    const notes = await readMarkdown(track.id, 'production-notes.md');
    content[track.id] = {
      lyrics: markdown.render(lyrics ?? ''),
      notes: markdown.render(notes ?? ''),
    };
  }
  return content;
}
