// The bar at the bottom of the window: the song's title, previous / play / next,
// the seek line and close. It draws what player.js reports and passes on what the
// visitor does; it decides nothing about playback itself.

import { setJacket, warmJacket } from './jackets.js';
import { EASE_IN, run, stop } from './motion.js';
import { adjacent } from './playlist.js';

/** 83 → "1:23" */
function clock(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

/** 83 → "1分23秒", for people who hear the page. */
function spoken(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(whole / 60);
  return minutes ? `${minutes}分${whole % 60}秒` : `${whole}秒`;
}

const SEEK_KEYS = { ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5, PageDown: -30, PageUp: 30 };

export function mountPlayerView({ player, tracks, openSong, warmSong }) {
  const $ = id => document.getElementById(id);
  const root = document.documentElement;
  const bar = $('player');
  const info = $('player-open');
  const title = $('playing-title');
  const jacket = $('playing-jacket');
  const status = $('audio-status');
  const toggle = $('toggle-play');
  const seek = $('seek');
  const now = $('time-current');
  const total = $('time-total');
  const volume = $('volume');
  const mute = $('toggle-mute');
  const volumeGroup = bar.querySelector('.player-volume');
  const upload = bar.querySelector('.audio-upload');
  const note = bar.querySelector('.upload-note');
  const file = $('audio-file');
  const steps = [
    [$('previous-track'), -1, '前の曲'],
    [$('next-track'), 1, '次の曲'],
  ];

  let visible = false;
  let scrubbing = false; // the visitor is dragging the seek line

  function show() {
    if (visible) return;
    visible = true;
    bar.hidden = false;
    root.classList.add('has-player');
    run(bar, [{ opacity: 0, transform: 'translateY(20px)' }, { opacity: 1, transform: 'none' }], { duration: 360 });
  }

  async function hide() {
    if (!visible) return;
    visible = false;
    root.classList.remove('has-player');
    await run(bar, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(14px)' }], {
      duration: 180,
      easing: EASE_IN,
      hold: true,
    });
    if (visible) return; // another song arrived while the bar was leaving
    bar.hidden = true;
    stop(bar);
  }

  function renderTrack() {
    const track = player.track;
    scrubbing = false;
    if (!track) {
      hide();
      return;
    }
    if (visible) run(info, [{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' });
    bar.dataset.branch = track.branch;
    title.textContent = track.title;
    info.setAttribute('aria-label', `${track.title}の詳細を開く`);
    setJacket(jacket, track);
    upload.hidden = Boolean(track.audio);
    note.hidden = Boolean(track.audio);
    file.value = '';
    for (const [button, offset, word] of steps) {
      const other = adjacent(tracks, track.id, offset);
      const label = other ? `${word}：${other.title}` : word;
      button.disabled = !other;
      button.title = label;
      button.setAttribute('aria-label', label);
      if (!other) continue;
      warmJacket(other); // the songs on either side are at hand when they are asked for
      warmSong(other);
    }
    show();
    renderState();
    renderTime();
  }

  function renderState() {
    const { phase, message } = player;
    const label = phase === 'paused' ? '再生' : '一時停止';
    toggle.dataset.state = phase;
    toggle.title = label;
    toggle.setAttribute('aria-label', label);
    toggle.disabled = !player.ready;
    status.textContent = message;
    status.hidden = !message;
  }

  function showPosition(time, { announce = true } = {}) {
    const duration = player.duration;
    seek.value = String(time);
    seek.style.setProperty('--progress', duration ? Math.min(1, time / duration) : 0);
    now.textContent = clock(time);
    if (announce) seek.setAttribute('aria-valuetext', `${spoken(time)} / ${spoken(duration)}`);
  }

  function renderTime() {
    const duration = player.duration;
    seek.max = String(duration);
    seek.disabled = !duration;
    seek.style.setProperty('--buffered', duration ? Math.min(1, player.buffered / duration) : 0);
    total.textContent = clock(duration);
    // A focused slider is read out on every change: while the song simply plays on,
    // its spoken value is left alone.
    const quiet = player.phase === 'playing' && document.activeElement === seek;
    if (!scrubbing) showPosition(player.time, { announce: !quiet });
  }

  function renderVolume() {
    const value = player.volume;
    volume.value = String(value);
    volume.style.setProperty('--progress', value);
    mute.setAttribute('aria-pressed', String(player.muted));
    mute.title = player.muted ? '消音を解除' : '消音';
  }

  // The stylesheet decides where a volume control is shown; the player is told, so
  // that it never stays turned down where there is no control to turn it up again.
  function syncVolume() {
    const inUse = getComputedStyle(volumeGroup).display !== 'none';
    if (inUse !== player.volumeInUse) player.useVolume(inUse);
  }

  // ---- what the visitor does

  info.addEventListener('click', () => {
    if (player.track) openSong(player.track);
  });
  toggle.addEventListener('click', () => player.toggle());
  for (const [button, offset] of steps) button.addEventListener('click', () => player.skip(offset));
  $('close-player').addEventListener('click', () => player.close());

  // Dragging only moves the line and the time; the song jumps once, on release.
  seek.addEventListener('input', () => {
    scrubbing = true;
    showPosition(Number(seek.value));
  });
  seek.addEventListener('change', () => {
    scrubbing = false;
    player.seek(Number(seek.value));
  });
  seek.addEventListener('blur', () => {
    scrubbing = false;
  });
  seek.addEventListener('keydown', event => {
    let target;
    if (event.key in SEEK_KEYS) target = player.time + SEEK_KEYS[event.key];
    else if (event.key === 'Home') target = 0;
    else if (event.key === 'End') target = player.duration;
    else return;
    event.preventDefault();
    player.seek(target);
    showPosition(player.time);
  });

  volume.addEventListener('input', () => player.setVolume(Number(volume.value)));
  mute.addEventListener('click', () => player.toggleMute());
  file.addEventListener('change', () => player.useLocalFile(file.files?.[0]));

  player.on(type => {
    if (type === 'track') renderTrack();
    else if (type === 'state') renderState();
    else if (type === 'time') renderTime();
    else if (type === 'volume') renderVolume();
  });

  // The sheet and the end of the page keep clear of the bar, whatever its height.
  new ResizeObserver(() => {
    if (bar.offsetHeight) root.style.setProperty('--dock', `${bar.offsetHeight}px`);
    syncVolume();
  }).observe(bar);
  addEventListener('resize', syncVolume);
  syncVolume();
  renderVolume();
}
