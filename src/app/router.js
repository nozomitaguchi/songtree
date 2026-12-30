// The address and the sheet say the same thing. /songs/<id>/ is a song's own page and
// its sheet; the folder above is the tree. Opening a song from the tree adds one step
// to the browser's history and closing it goes that step back, so Back and Forward
// move between the tree and the song the way they do between two pages.

import { homeUrl, publicUrl, songAt, songNear, songUrl } from './data.js';
import { HOME_TITLE, songTitle } from './titles.js';

const FROM_TREE = 'from-tree'; // marks a history entry that has the tree right behind it

export function mountRouter({ sheet }) {
  let leaving = false; // history.back() is on its way

  const canonical = document.querySelector('link[rel="canonical"]');

  const openedFromTree = () => history.state?.songtree === FROM_TREE;

  /**
   * Names the page after what it shows. The share buttons of iPhone and Android send the
   * canonical address, not the one in the address bar, so it moves along with the song.
   */
  function describe(track) {
    document.title = track ? songTitle(track.title) : HOME_TITLE;
    if (canonical) canonical.href = publicUrl(track);
  }

  /** Makes the sheet match the address. */
  function sync({ animate = true } = {}) {
    const track = songAt(location.href);
    describe(track);
    if (track) sheet.show(track, { animate });
    else sheet.hide({ animate });
    return track;
  }

  /** Opens a song: from its row in the tree, or from the player bar. */
  function open(track) {
    if (sheet.track === track) return;
    if (sheet.shown) history.replaceState(history.state, '', songUrl(track.id));
    else history.pushState({ songtree: FROM_TREE }, '', songUrl(track.id));
    describe(track);
    sheet.show(track);
  }

  /** The open sheet moves on to another song, e.g. when the next one starts playing. */
  function follow(track) {
    if (!sheet.shown || sheet.track === track) return;
    history.replaceState(history.state, '', songUrl(track.id));
    describe(track);
    sheet.show(track);
  }

  function close() {
    if (leaving) return;
    if (openedFromTree()) {
      leaving = true;
      history.back();
    } else {
      // Arrived straight at the song: closing is a step forward, to the tree.
      history.pushState(null, '', homeUrl());
      sync();
    }
  }

  addEventListener('popstate', () => {
    leaving = false;
    sync();
  });
  addEventListener('pageshow', () => {
    leaving = false;
  });

  // First look at the address. An old ?song= link becomes the song's own address. One that
  // leads nowhere (the not-found page) goes on to the song that was probably meant, or
  // else shows the tree under the tree's address.
  const url = new URL(location.href);
  const track = songAt(url.href);
  const meant = track ? null : url.pathname !== homeUrl().pathname && songNear(url.href);
  if (meant) {
    location.replace(songUrl(meant.id));
  } else {
    const own = track ? songUrl(track.id) : homeUrl();
    if (url.pathname !== own.pathname || url.searchParams.has('song')) {
      own.hash = track ? '' : url.hash;
      history.replaceState(history.state, '', own);
    }
  }
  sync({ animate: false });

  return { open, follow, close };
}
