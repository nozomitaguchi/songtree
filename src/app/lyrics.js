// The lyrics follow the song: the line being sung is lit, and the sheet moves along so that
// it stays in sight. When each line is heard is written on it by the build (data-sung).
// Lyrics without these times are simply there to be read.

import { lightAt, lightPlan, readTimes } from './light-plan.js';
import { moving, run, stop } from './motion.js';

const REST = 3000; // ms: after the visitor has scrolled, the sheet stays theirs at least this long
const GLIDE = 'cubic-bezier(0.4, 0, 0.15, 1)';
const SCROLL_KEYS = ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'];

/**
 * @param player    from player.js
 * @param song      the id of the song whose lyrics are in the panel
 * @param panel     the lyrics
 * @param sheet     the sheet as a whole; while it enters, nothing in it moves
 * @param scroller  its part that scrolls: the head, the tabs and the texts
 * @param pinnedAt  how far the sheet is scrolled when the tabs reach its top
 */
export function mountLyrics({ player, song, panel, sheet, scroller, head, tabs, pinnedAt }) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let plan = [];
  let lit = null; // the entry of the plan whose line is lit
  let shown = null; // the entry that was last brought into sight
  let time = 0; // of the song, when it was last looked at ...
  let looked = 0; // ... when that was, in ms ...
  let sounding = false; // ... and whether it was being played
  let timer = 0;
  let settling = 0; // the timer that waits for a sheet of changing size
  let theirs = false; // the visitor scrolled: the sheet stays where they want it
  let touched = 0; // when they last did

  /** Takes the times from the lyrics now in the panel. */
  function read() {
    if (lit) delete lit.line.dataset.lit;
    lit = null;
    shown = null;
    theirs = false;
    const lines = [...panel.querySelectorAll('[data-sung]')];
    plan = lightPlan(lines.flatMap(line => readTimes(line.dataset.sung).map(([from, to]) => ({ line, from, to }))));
    update();
  }

  function update() {
    clearTimeout(timer);
    const passed = sounding ? (performance.now() - looked) / 1000 : 0;
    const moved = player.time - time;
    looked = performance.now();
    time = player.time;
    const jumped = moved < -0.5 || moved > passed + 1;
    if (jumped) {
      // The visitor chose another moment of the song, and wants to see that one.
      shown = null;
      theirs = false;
    }
    sounding = player.phase !== 'paused';
    const here = plan.length > 0 && player.track?.id === song() && !player.local;
    const now = here ? lightAt(plan, time) : { lit: null, until: Infinity };
    if (now.lit !== lit) {
      if (lit && lit.line !== now.lit?.line) delete lit.line.dataset.lit;
      if (now.lit) now.lit.line.dataset.lit = '';
      lit = now.lit;
    }
    panel.toggleAttribute('data-following', Boolean(lit) && sounding);
    if (!panel.offsetParent) shown = null; // the other tab, or no sheet at all
    else if (lit && lit !== shown && (sounding || jumped) && !moving(sheet)) {
      shown = lit;
      follow(lit.line);
    }
    if (sounding && now.until < Infinity) timer = setTimeout(update, Math.max(40, (now.until - time) * 1000));
  }

  /** Moves the sheet, if need be, so that the line stands a little above the middle of the lyrics. */
  function follow(line) {
    const height = scroller.clientHeight;
    const at = scroller.scrollTop;
    const pinned = pinnedAt();
    const covered = tabs.offsetHeight; // by the tabs, once they are pinned
    const place = placeOf(line);
    const top = place - at;
    const bottom = top + line.offsetHeight;
    const inSight = top > (at < pinned ? 0 : covered) && bottom < height - 24;

    if (theirs) {
      if (!inSight || performance.now() - touched < REST) return;
      theirs = false;
    }
    const selection = getSelection();
    if (!selection.isCollapsed && panel.contains(selection.anchorNode)) return; // words are being copied

    // A song begins under its jacket and title. Only a line further down takes their place.
    if (at < pinned && inSight && bottom < height * 0.7) return;
    if (reduced.matches && inSight) return;
    const middle = covered + (height - covered) * (reduced.matches ? 0.2 : 0.4);
    glide(Math.max(pinned, place + line.offsetHeight / 2 - middle));
  }

  /** How far down the line stands on the sheet, no matter what is moving just now. */
  function placeOf(line) {
    let top = 0;
    for (let part = line; part !== scroller; part = part.offsetParent) top += part.offsetTop;
    return top;
  }

  /**
   * The sheet is at its new place at once. What is on it is shown where it was, and moves
   * from there. So a visitor who scrolls meanwhile is never pulled back, and it looks the
   * same in every browser.
   */
  function glide(top) {
    const end = scroller.scrollHeight - scroller.clientHeight;
    if (Math.abs(Math.min(top, end) - scroller.scrollTop) < 1) return; // it is there, or on its way
    const parts = [head, tabs, panel];
    const places = () => parts.map(part => part.getBoundingClientRect().top);
    const before = places();
    parts.forEach(stop);
    scroller.scrollTop = top;
    const ways = places().map((after, index) => before[index] - after);
    const duration = Math.min(900, 560 + Math.max(...ways.map(Math.abs)) / 2);
    for (const [index, way] of ways.entries()) {
      if (Math.abs(way) < 1) continue;
      run(parts[index], [{ transform: `translateY(${way}px)` }, { transform: 'none' }], { duration, easing: GLIDE });
    }
  }

  // ---- what the visitor does on the sheet

  function take() {
    theirs = true;
    touched = performance.now();
  }
  scroller.addEventListener('wheel', take, { passive: true });
  scroller.addEventListener('touchmove', take, { passive: true });
  scroller.addEventListener('pointerdown', event => {
    if (event.target === scroller || event.button === 1) take(); // the scrollbar, or the wheel as a button
  });
  scroller.addEventListener('keydown', event => {
    if (SCROLL_KEYS.includes(event.key) && !event.defaultPrevented) take();
  });
  scroller.addEventListener('scroll', () => {
    if (theirs) touched = performance.now(); // it rolls on after the finger has left it
  });

  player.on(type => {
    if (type !== 'volume') update();
  });

  // The phone was turned, or a typeface arrived: the lit line may have left its place.
  const sizes = new ResizeObserver(() => {
    clearTimeout(settling);
    settling = setTimeout(() => {
      shown = null;
      update();
    }, 120);
  });
  sizes.observe(scroller);
  sizes.observe(panel);

  return { read };
}
