// Lock screen, headphone buttons, keyboard media keys: the system's own controls
// show the song and its jacket and can pause, seek and change songs.

import { absoluteUrl } from './data.js';
import { adjacent } from './playlist.js';
import { SITE_NAME } from './titles.js';

export function mountMediaSession({ player, tracks }) {
  const session = navigator.mediaSession;
  if (!session || typeof MediaMetadata !== 'function') return;

  const handle = (action, handler) => {
    try {
      session.setActionHandler(action, handler);
    } catch {
      // This system does not offer the action.
    }
  };

  function artwork(track) {
    const sizes = [
      [track.cover, 512],
      [track.jacket, 320],
    ];
    return sizes
      .filter(([path]) => path)
      .map(([path, size]) => ({ src: absoluteUrl(path), sizes: `${size}x${size}`, type: 'image/webp' }));
  }

  function renderTrack() {
    const track = player.track;
    if (!track) {
      session.metadata = null;
      session.playbackState = 'none';
      for (const action of ['play', 'pause', 'previoustrack', 'nexttrack', 'seekto']) handle(action, null);
      return;
    }
    session.metadata = new MediaMetadata({ title: track.title, artist: SITE_NAME, artwork: artwork(track) });
    handle('play', () => player.play());
    handle('pause', () => player.pause());
    // Only the song buttons: systems that are also given "back 10 s / forward 10 s"
    // show those in place of previous and next.
    handle('previoustrack', adjacent(tracks, track.id, -1) ? () => player.skip(-1) : null);
    handle('nexttrack', adjacent(tracks, track.id, 1) ? () => player.skip(1) : null);
    handle('seekto', details => player.seek(details.seekTime));
  }

  function renderPosition() {
    const duration = player.duration;
    if (!duration || !session.setPositionState) return;
    try {
      session.setPositionState({ duration, playbackRate: 1, position: Math.min(player.time, duration) });
    } catch {
      // Not every system accepts a position.
    }
  }

  // The system keeps time by itself. It is told again only when the position jumps
  // (a seek, another song) or the length becomes known.
  let toldTime = 0;
  let toldDuration = 0;

  player.on(type => {
    if (type === 'track') renderTrack();
    if (type !== 'time' && player.track) session.playbackState = player.phase === 'paused' ? 'paused' : 'playing';
    const jumped = Math.abs(player.time - toldTime) > 1.5 || player.duration !== toldDuration;
    if (type !== 'time' || jumped) renderPosition();
    toldTime = player.time;
    toldDuration = player.duration;
  });
}
