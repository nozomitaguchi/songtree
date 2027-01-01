// The sheet of one song: jacket, title, play, copy link, lyrics and Production notes.
// Opening a song never starts it. While a song plays the sheet stays open, so the
// lyrics can be read along; the player bar is moved into the dialog for that time,
// because everything outside a modal dialog cannot be used.

import { loadContent, songUrl } from './data.js';
import { loadSongFont } from './fonts.js';
import { setJacket } from './jackets.js';
import { mountLyrics } from './lyrics.js';
import { EASE_IN, run, stop } from './motion.js';

const LOAD_FAILED = '歌詞とノーツを読み込めませんでした。接続を確認して、もう一度開いてください。';
const SHEET_IN = [{ opacity: 0, transform: 'translateY(18px) scale(0.985)' }, { opacity: 1, transform: 'none' }];
const SHEET_OUT = [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(10px) scale(0.99)' }];
const FADE_IN = [{ opacity: 0 }, { opacity: 1 }];
const FADE_OUT = [{ opacity: 1 }, { opacity: 0 }];

/**
 * @param player        from player.js
 * @param requestClose  called when the visitor closes the sheet (button, Esc, outside)
 */
export function mountSheet({ player, requestClose }) {
  const $ = id => document.getElementById(id);
  const root = document.documentElement;
  const dialog = $('detail');
  const sheet = dialog.querySelector('.sheet');
  const scrim = dialog.querySelector('.scrim');
  const scroller = $('sheet-scroll');
  const title = $('detail-title');
  const jacket = $('detail-jacket');
  const credits = $('credits');
  const playButton = $('detail-play');
  const share = $('detail-share');
  const shareStatus = $('share-status');
  const shareUrl = $('share-url');
  const tabs = $('detail-tabs');
  const tabButtons = { lyrics: $('tab-lyrics'), notes: $('tab-notes') };
  const panels = { lyrics: $('lyrics-panel'), notes: $('notes-panel') };
  const textBox = dialog.querySelector('.sheet-text');
  const bar = $('player');
  const audio = $('audio'); // the bar's place in the page is right before it

  let track = null; // the song on the sheet
  let shown = false;
  let modal = false;
  let turn = 0; // counts shows and hides, so a finished exit knows if it is still wanted
  let tab = 'lyrics';
  let copiedTimer = 0;

  const lyrics = mountLyrics({
    player,
    song: () => dialog.dataset.song,
    panel: panels.lyrics,
    sheet,
    scroller,
    head: dialog.querySelector('.sheet-head'),
    tabs,
    pinnedAt,
  });

  // ---- content

  function creditTag(text) {
    const tag = document.createElement('span');
    tag.className = 'credit-tag';
    tag.textContent = text;
    return tag;
  }

  /** A song's texts as HTML. Lyrics are shown only where the build marked them as the owner's. */
  const songText = (song, content) => ({
    lyrics: (song.lyrics && content[song.id]?.lyrics) || '',
    notes: content[song.id]?.notes || '',
  });

  /** Fetches a song's texts and typeface ahead of need, e.g. when the pointer reaches its row. */
  function warm(song) {
    loadContent().then(
      content => {
        const text = songText(song, content);
        loadSongFont(text.lyrics + text.notes);
      },
      () => {},
    );
  }

  /** Puts the song's lyrics and notes on the sheet, fetching them on first need. */
  async function fill(song) {
    if (dialog.dataset.song === song.id) {
      lyrics.read();
      return; // already there, e.g. on the song's own page
    }
    dialog.dataset.song = '';
    panels.lyrics.replaceChildren();
    panels.notes.replaceChildren();
    delete textBox.dataset.waiting;
    if (!song.lyrics && !song.notes) return;
    const asked = performance.now();
    textBox.dataset.waiting = 'text';
    try {
      const text = songText(song, await loadContent());
      if (track !== song) return; // another song took the sheet meanwhile
      panels.lyrics.innerHTML = text.lyrics;
      panels.notes.innerHTML = text.notes;
      dialog.dataset.song = song.id;
      lyrics.read();
      // The text takes its place at once, so the sheet does not change its height, but it is
      // seen only in its own typeface. A slow connection is not waited for.
      textBox.dataset.waiting = 'typeface';
      await Promise.race([loadSongFont(text.lyrics + text.notes), new Promise(resolve => setTimeout(resolve, 400))]);
      if (track !== song) return;
      delete textBox.dataset.waiting;
      if (performance.now() - asked > 80) run(panels[tab], FADE_IN, { duration: 220, easing: 'ease-out' });
    } catch {
      if (track !== song) return;
      delete textBox.dataset.waiting;
      for (const panel of Object.values(panels)) {
        const message = document.createElement('p');
        message.className = 'load-failed';
        message.textContent = LOAD_FAILED;
        panel.replaceChildren(message);
      }
    }
  }

  function render(song) {
    track = song;
    dialog.dataset.branch = song.branch;
    dialog.classList.toggle('has-text', song.lyrics || song.notes);
    title.textContent = song.title;
    setJacket(jacket, song);
    credits.replaceChildren(...song.tags.map(creditTag));
    playButton.hidden = !song.audio;
    resetShare();
    tabs.hidden = !(song.lyrics && song.notes);
    fill(song);
    selectTab(song.lyrics ? 'lyrics' : 'notes');
    renderPlayState();
  }

  // ---- play

  /** The sheet's button mirrors the player when the sheet shows the song being played. */
  function renderPlayState() {
    if (!track) return;
    const phase = player.track?.id === track.id ? player.phase : 'paused';
    const label = phase === 'paused' ? '再生' : '一時停止';
    playButton.dataset.state = phase;
    playButton.title = label;
    playButton.setAttribute('aria-label', label);
  }

  playButton.addEventListener('click', () => {
    if (!track) return;
    if (player.track?.id === track.id) player.toggle();
    else player.play(track);
  });

  // ---- copy link

  function labelShare(copied) {
    share.dataset.copied = String(copied);
    share.title = copied ? 'コピーしました' : 'リンクをコピー';
    share.setAttribute('aria-label', copied ? 'リンクをコピーしました' : 'リンクをコピー');
    shareStatus.textContent = copied ? 'リンクをコピーしました' : '';
  }

  function resetShare() {
    clearTimeout(copiedTimer);
    labelShare(false);
    shareUrl.hidden = true;
    shareUrl.value = songUrl(track.id).href;
  }

  share.addEventListener('click', async () => {
    const url = songUrl(track.id).href;
    try {
      await navigator.clipboard.writeText(url);
      labelShare(true);
      clearTimeout(copiedTimer);
      copiedTimer = setTimeout(() => labelShare(false), 2400);
    } catch {
      // No clipboard here: show the address, selected, so it can be copied by hand.
      shareUrl.hidden = false;
      shareUrl.value = url;
      shareUrl.focus();
      shareUrl.select();
    }
  });

  // ---- tabs (shown only when a song has both lyrics and notes)

  function placeMarker() {
    const button = tabButtons[tab];
    if (!button.offsetWidth) return;
    tabs.style.setProperty('--marker-x', `${button.offsetLeft}px`);
    tabs.style.setProperty('--marker-width', String(button.offsetWidth));
  }

  /** Moves the marker without the slide, e.g. when another song arrives. */
  function snapMarker() {
    tabs.removeAttribute('data-ready');
    placeMarker();
    if (!tabButtons[tab].offsetWidth) return;
    void tabs.offsetWidth; // the new place is applied before the slide is switched back on
    tabs.setAttribute('data-ready', '');
  }

  function selectTab(name) {
    tab = name;
    for (const key of ['lyrics', 'notes']) {
      const selected = key === name;
      tabButtons[key].setAttribute('aria-selected', String(selected));
      tabButtons[key].tabIndex = selected ? 0 : -1;
      panels[key].hidden = !selected || !track[key];
    }
    placeMarker();
  }

  /** How far the sheet is scrolled when the tabs reach its top, with the text right below them. */
  function pinnedAt() {
    return panels[tab].offsetTop - tabs.offsetHeight - parseFloat(getComputedStyle(tabs).marginBottom);
  }

  /** The visitor chose a tab. */
  function chooseTab(name) {
    if (name === tab) return;
    selectTab(name);
    // If the tabs are pinned at the top, the new text starts right below them.
    scroller.scrollTop = Math.min(scroller.scrollTop, pinnedAt());
    run(panels[name], FADE_IN, { duration: 220, easing: 'ease-out' });
  }

  for (const [name, button] of Object.entries(tabButtons)) {
    button.addEventListener('click', () => chooseTab(name));
  }
  tabs.addEventListener('keydown', event => {
    const name = { ArrowLeft: 'lyrics', Home: 'lyrics', ArrowRight: 'notes', End: 'notes' }[event.key];
    if (!name) return;
    event.preventDefault();
    chooseTab(name);
    tabButtons[name].focus();
  });
  // The tabs change width when the web font arrives or the window is resized.
  const tabSizes = new ResizeObserver(snapMarker);
  for (const button of Object.values(tabButtons)) tabSizes.observe(button);

  // ---- open and close

  /** Shows the song. If the sheet is already open, only its content changes. */
  function show(song, { animate = true } = {}) {
    const opening = !shown;
    const changed = track !== song;
    shown = true;
    turn += 1;
    stop(sheet); // an exit still on its way is called off
    stop(scrim);
    if (opening || changed) render(song);
    if (!modal) {
      if (dialog.open) dialog.close(); // a song page starts with the sheet as plain HTML
      dialog.showModal();
      modal = true;
      dialog.append(bar);
      root.classList.add('sheet-open');
    }
    snapMarker();
    if (opening || changed) scroller.scrollTop = 0;
    if (opening) {
      title.focus({ preventScroll: true });
      if (animate) {
        run(sheet, SHEET_IN, { duration: 320 });
        run(scrim, FADE_IN, { duration: 240, easing: 'ease-out' });
      }
    } else if (changed && animate) {
      run(scroller, FADE_IN, { duration: 260, easing: 'ease-out' });
    }
  }

  /** The closed state: the bar back in the page, the page free to scroll. */
  function settle() {
    if (bar.parentNode === dialog) audio.before(bar);
    if (dialog.open) dialog.close();
    modal = false;
    root.classList.remove('sheet-open');
    stop(sheet);
    stop(scrim);
    clearTimeout(copiedTimer);
  }

  async function hide({ animate = true } = {}) {
    if (!shown) return;
    shown = false;
    const mine = ++turn;
    if (animate) {
      await Promise.all([
        run(sheet, SHEET_OUT, { duration: 180, easing: EASE_IN, hold: true }),
        run(scrim, FADE_OUT, { duration: 200, easing: 'ease-in', hold: true }),
      ]);
      if (turn !== mine) return; // shown again while it was leaving
    }
    settle();
  }

  $('close-detail').addEventListener('click', event => {
    event.preventDefault(); // without scripts this is a plain link to the tree
    requestClose();
  });
  scrim.addEventListener('click', () => requestClose());
  dialog.addEventListener('cancel', event => {
    event.preventDefault(); // Esc: leave through the same door as the close button
    requestClose();
  });
  // The browser may close a dialog by itself (Esc pressed twice in a row).
  dialog.addEventListener('close', () => {
    if (dialog.open) return; // closed and reopened at once: the first show of a song page
    const wasShown = shown;
    shown = false;
    turn += 1;
    settle();
    if (wasShown) requestClose();
  });

  player.on(type => {
    if (type === 'track' || type === 'state') renderPlayState();
  });

  return {
    show,
    hide,
    warm,
    get shown() {
      return shown;
    },
    /** The song on the open sheet, or null. */
    get track() {
      return shown ? track : null;
    },
  };
}
