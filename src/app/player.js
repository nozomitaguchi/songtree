// The one audio element and what it is playing. Nothing here touches the page: the
// player bar, the sheet, the tree and the lock screen all listen to this and draw
// themselves. Because there is a single element, two songs can never sound at once.

import { adjacent } from './playlist.js';

const MESSAGES = {
  unregistered: '音源未登録 · 手元の音源で試せます',
  blocked: '再生を開始できませんでした。プレイヤーの再生ボタンでお試しください。',
  failed: '音源を読み込めませんでした。接続を確認して再度お試しください。',
  notAudio: '音声ファイルを選んでください',
  local: name => `端末内の試聴：${name}`,
};

const VOLUME_KEY = 'songtree:volume';

/**
 * @param audio    the page's <audio> element
 * @param tracks   every song in tree order: { id, title, audio, ... }
 * @param storage  where the volume is remembered (localStorage), or null
 * @param urls     makes and frees addresses for files chosen on this device
 */
export function createPlayer({ audio, tracks, storage = null, urls = URL }) {
  const listeners = new Set();
  let track = null; // the song in the player
  let phase = 'paused'; // 'paused' | 'loading' | 'playing'
  let message = ''; // shown under the title when something needs saying
  let local = null; // { name, url } of a file chosen on this device

  /** type: 'track' (another song, or none), 'state', 'time' or 'volume'. */
  const emit = type => {
    for (const listener of listeners) listener(type);
  };

  function setPhase(next) {
    if (phase === next) return;
    phase = next;
    emit('state');
  }

  function setMessage(next) {
    if (message === next) return;
    message = next;
    emit('state');
  }

  function release() {
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
    if (local) {
      urls.revokeObjectURL(local.url);
      local = null;
    }
    phase = 'paused';
  }

  /** Puts a song into the player without starting it. */
  function select(next) {
    if (track?.id === next.id) return;
    release();
    track = next;
    if (next.audio) audio.src = next.audio;
    message = next.audio ? '' : MESSAGES.unregistered;
    emit('track');
  }

  /** Plays the given song, or resumes the one in the player. */
  async function play(next = track) {
    if (!next) return;
    select(next);
    if (!audio.getAttribute('src')) return; // no recording, and no file chosen yet
    if (audio.error) audio.load(); // a failed load is tried again
    setMessage(local ? MESSAGES.local(local.name) : ''); // what went wrong before may work now
    setPhase('loading');
    try {
      await audio.play();
    } catch (error) {
      // AbortError: another song or a pause got in first. Not a failure.
      if (track !== next || error?.name === 'AbortError') return;
      if (audio.paused) setPhase('paused');
      setMessage(audio.error ? MESSAGES.failed : MESSAGES.blocked);
    }
  }

  function pause() {
    audio.pause();
  }

  function toggle() {
    if (audio.paused) return play();
    pause();
  }

  /** Moves to the playable song before (-1) or after (1) and plays it. */
  function skip(offset) {
    const next = track && adjacent(tracks, track.id, offset);
    if (next) play(next);
    return next || null;
  }

  function seek(seconds) {
    const duration = audio.duration;
    if (!Number.isFinite(duration)) return;
    audio.currentTime = Math.min(Math.max(0, seconds), duration);
    emit('time');
  }

  /** Empties the player. */
  function close() {
    if (!track) return;
    release();
    track = null;
    message = '';
    emit('track');
  }

  /** Plays a file from this device in place of a recording that is not registered. */
  function useLocalFile(file) {
    if (!file || !track) return;
    if (!file.type.startsWith('audio/')) {
      setMessage(MESSAGES.notAudio);
      return;
    }
    audio.pause();
    if (local) urls.revokeObjectURL(local.url);
    local = { name: file.name, url: urls.createObjectURL(file) };
    audio.src = local.url;
    message = MESSAGES.local(file.name);
    emit('state');
  }

  /** How far the recording has been fetched around the current position, in seconds. */
  function bufferedEnd() {
    const ranges = audio.buffered;
    const time = audio.currentTime;
    for (let index = 0; index < (ranges?.length ?? 0); index++) {
      if (ranges.start(index) <= time + 0.25 && time <= ranges.end(index)) return ranges.end(index);
    }
    return 0;
  }

  // ---- volume: remembered between visits, but only where there is a control for it

  let volumeInUse = false;

  function remember() {
    try {
      storage?.setItem(VOLUME_KEY, JSON.stringify({ volume: audio.volume, muted: audio.muted }));
    } catch {
      // Storage can be full or switched off; the volume still works for this visit.
    }
  }

  function setVolume(value) {
    const volume = Math.min(Math.max(0, value), 1);
    audio.volume = volume;
    audio.muted = volume === 0;
    remember();
  }

  function toggleMute() {
    audio.muted = !audio.muted;
    if (!audio.muted && audio.volume === 0) audio.volume = 0.5;
    remember();
  }

  /**
   * Tells the player whether a volume control is on screen. Without one (phones, narrow
   * windows) the sound is always full and unmuted: nobody can be left with a silent
   * player and no way to turn it up.
   */
  function useVolume(inUse) {
    volumeInUse = inUse;
    let saved = null;
    if (inUse) {
      try {
        saved = JSON.parse(storage?.getItem(VOLUME_KEY) ?? 'null');
      } catch {
        saved = null;
      }
    }
    const volume = Number(saved?.volume);
    audio.volume = saved && volume >= 0 && volume <= 1 ? volume : 1;
    audio.muted = Boolean(saved?.muted);
  }

  // ---- what the audio element reports

  // Events arrive a moment after the call that caused them, so each one is checked
  // against the element as it is now: the pause of the previous song must not undo
  // the start of the next.
  audio.addEventListener('play', () => {
    if (!audio.paused && phase !== 'playing') setPhase('loading');
  });
  audio.addEventListener('waiting', () => {
    if (!audio.paused) setPhase('loading');
  });
  audio.addEventListener('playing', () => {
    if (!audio.paused) setPhase('playing');
  });
  audio.addEventListener('pause', () => {
    if (audio.paused) setPhase('paused');
  });
  audio.addEventListener('emptied', () => {
    if (audio.paused) setPhase('paused');
    emit('time');
  });
  audio.addEventListener('error', () => {
    if (!audio.getAttribute('src')) return; // emptied on purpose
    phase = 'paused';
    message = MESSAGES.failed;
    emit('state');
  });
  // At the end the next song follows by itself. The last one simply stops. A file
  // chosen on this device is a one-off trial and never moves on.
  audio.addEventListener('ended', () => {
    if (!local) skip(1);
  });
  for (const type of ['timeupdate', 'durationchange', 'loadedmetadata', 'progress', 'seeked']) {
    audio.addEventListener(type, () => emit('time'));
  }
  audio.addEventListener('volumechange', () => emit('volume'));

  return {
    on(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    get track() {
      return track;
    },
    get phase() {
      return phase;
    },
    get message() {
      return message;
    },
    get local() {
      return local;
    },
    /** Whether there is something to play: a recording, or a chosen file. */
    get ready() {
      return Boolean(track && (track.audio || local));
    },
    get time() {
      return audio.currentTime || 0;
    },
    get duration() {
      return Number.isFinite(audio.duration) ? audio.duration : 0;
    },
    get buffered() {
      return bufferedEnd();
    },
    get volume() {
      return audio.muted ? 0 : audio.volume;
    },
    get muted() {
      return audio.muted || audio.volume === 0;
    },
    get volumeInUse() {
      return volumeInUse;
    },
    select,
    play,
    pause,
    toggle,
    skip,
    seek,
    close,
    useLocalFile,
    setVolume,
    toggleMute,
    useVolume,
  };
}
