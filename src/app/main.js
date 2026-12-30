// Songtree in the browser. The tree itself is plain HTML written by the build; this
// adds what needs a script: the song sheet, the player and the address that follows.

import { loadContent, tracks } from './data.js';
import { mountMediaSession } from './media-session.js';
import { mountPlayerView } from './player-view.js';
import { createPlayer } from './player.js';
import { mountRouter } from './router.js';
import { mountSheet } from './sheet.js';
import { mountTree } from './tree.js';

function storage() {
  try {
    return window.localStorage;
  } catch {
    return null; // storage is switched off; nothing is remembered
  }
}

function start() {
  const player = createPlayer({ audio: document.getElementById('audio'), tracks, storage: storage() });
  const sheet = mountSheet({ player, requestClose: () => router.close() });
  const tree = mountTree({ openSong: track => router.open(track), warmSong: sheet.warm });
  mountPlayerView({ player, tracks, openSong: track => router.open(track), warmSong: sheet.warm });
  mountMediaSession({ player, tracks });
  const router = mountRouter({ sheet });

  // A song page opens on its sheet. Behind it, the tree waits at that song's row.
  if (sheet.track) tree.reveal(sheet.track, 'center');

  let playing = null;
  player.on(type => {
    if (type === 'track') {
      const before = playing;
      playing = player.track;
      // The sheet of the song that was playing moves on with the music.
      if (before && playing && sheet.track === before) {
        router.follow(playing);
        tree.reveal(playing, 'nearest');
      }
    }
    if (type === 'track' || type === 'state') tree.markPlaying(playing, player.phase);
  });

  // Space plays and pauses, unless it is doing its job on a button, a link or a slider.
  addEventListener('keydown', event => {
    if (event.key !== ' ' || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
    if (!player.ready || event.target.closest?.('a, button, input, select, textarea, summary, [contenteditable]')) return;
    event.preventDefault();
    player.toggle();
  });

  addEventListener('pagehide', event => {
    if (!event.persisted && player.local) player.close(); // frees the file chosen on this device
  });

  // The texts are small; having them at hand makes the first song open at once.
  const idle = window.requestIdleCallback ?? (callback => setTimeout(callback, 1200));
  idle(() => loadContent().catch(() => {}));
}

if (window.HTMLDialogElement) {
  start();
} else {
  // iPhones before iOS 15.4 have no <dialog>. They get what a browser without scripts gets:
  // a page for each song, with the browser's own audio controls.
  for (const plain of document.querySelectorAll('noscript')) plain.outerHTML = plain.textContent;
}
