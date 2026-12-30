// The rows of the tree are plain links to the song pages. With scripts, a click opens
// the song's sheet in place instead of loading the page.

import { trackById } from './data.js';
import { warmJacket } from './jackets.js';

export function mountTree({ openSong, warmSong }) {
  const list = document.getElementById('history-list');
  let playingRow = null;

  const songOf = target => {
    const row = target.closest?.('.song-row');
    return row ? trackById(row.dataset.id) : null;
  };

  list.addEventListener('click', event => {
    // A new tab or window was asked for: the browser opens the song's own page.
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (!event.target.closest('.song-link')) return;
    const track = songOf(event.target);
    if (!track) return;
    event.preventDefault();
    openSong(track);
  });

  // The jacket, the texts and their typeface are fetched as soon as a song looks
  // likely to be opened.
  let warmed = null;
  const warm = event => {
    const track = songOf(event.target);
    if (!track || track === warmed) return;
    warmed = track;
    warmJacket(track);
    warmSong(track);
  };
  list.addEventListener('pointerover', warm, { passive: true });
  list.addEventListener('touchstart', warm, { passive: true });
  list.addEventListener('focusin', warm);

  const rowOf = track => list.querySelector(`.song-row[data-id="${CSS.escape(track.id)}"]`);

  return {
    /** Brings a song's row into view without any motion: 'center' or 'nearest'. */
    reveal(track, block) {
      rowOf(track)?.scrollIntoView({ block, behavior: 'instant' });
    },
    /** Marks the row of the song in the player: 'playing', 'paused', or no song at all. */
    markPlaying(track, phase) {
      const row = track ? rowOf(track) : null;
      if (playingRow && playingRow !== row) playingRow.removeAttribute('data-playing');
      playingRow = row;
      row?.setAttribute('data-playing', phase === 'paused' ? 'paused' : 'playing');
    },
  };
}
