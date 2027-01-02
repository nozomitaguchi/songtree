// The YouTube tab: the video of the song on the sheet, in YouTube's own player.
//
// Nothing is asked of YouTube before the visitor opens the tab. The player is then fetched
// at once, without starting it: on a phone, one that is already there starts with a single
// tap, and one that is fetched by the tap often needs a second. Until it has come, the
// picture of the video stands in its place.
//
// Only one thing sounds at a time. A video that starts pauses the song, and a song that
// starts pauses the video. For this the page and the player talk in the messages that
// YouTube's own script uses, so that no foreign script has to run on this site.

/** Home of the player: the same one as on youtube.com, without its cookies. */
const PLAYER_ORIGIN = 'https://www.youtube-nocookie.com';

/** The player. `origin` is the site it may take commands from; at the end it suggests only our own videos. */
const playerUrl = id =>
  `${PLAYER_ORIGIN}/embed/${id}?${new URLSearchParams({ enablejsapi: 1, origin: location.origin, playsinline: 1, rel: 0 })}`;

/** The picture of a video: there for every one, 480 pixels wide, with black bars above and below. */
const pictureUrl = id => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

const PLAYING = 1; // the player's word for a video that runs
const CALL = 250; // ms between two calls to a player that has not answered yet ...
const CALLS = 12; // ... and after how many of them it is shown as it is

/**
 * @param player   from player.js
 * @param panel    the place of the video on the sheet
 * @param onStart  called when the video starts
 */
export function mountVideo({ player, panel, onStart }) {
  let song = null; // whose video belongs in the panel
  let frame = null; // YouTube's player, once the tab has been opened
  let asked = 0; // when that was
  let here = false; // it has come, and listens
  let playing = false;
  let wanted = false; // the visitor pressed the picture before the player had come
  let calling = 0;

  const say = message => frame.contentWindow?.postMessage(JSON.stringify(message), PLAYER_ORIGIN);
  const command = func => say({ event: 'command', func, args: [] });

  /** Makes room for the video of a song, without asking YouTube for anything yet. */
  function set(next) {
    clear();
    song = next;
    const box = document.createElement('div');
    box.className = 'video';
    panel.replaceChildren(...(song.youtube ? [box] : []));
  }

  /** The panel can be seen: the player is fetched. */
  function open() {
    if (frame || !song?.youtube) return;
    const picture = new Image();
    picture.alt = '';
    picture.src = pictureUrl(song.youtube);
    picture.addEventListener('click', () => (wanted = true));

    frame = document.createElement('iframe');
    frame.title = `${song.title}の動画（YouTube）`;
    frame.allow = 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture';
    frame.referrerPolicy = 'strict-origin-when-cross-origin'; // without a referrer YouTube does not play
    frame.src = playerUrl(song.youtube);
    frame.addEventListener('load', call, { once: true });
    asked = performance.now();
    const ring = document.createElement('span');
    ring.className = 'spinner';
    panel.querySelector('.video').append(picture, ring, frame);
  }

  /** How far down the sheet the video ends, with a little air below it. */
  function end() {
    const box = panel.querySelector('.video');
    return box.offsetTop + box.offsetHeight + 12;
  }

  /** Calls the player until it answers. From then on it tells what it does. */
  function call() {
    let calls = 0;
    const hail = () => (++calls > CALLS ? show() : say({ event: 'listening' }));
    calling = setInterval(hail, CALL);
    hail();
  }

  /**
   * The player has come: a tap reaches it. What can be seen changes a moment later, because it
   * draws the picture of the video only after its answer, the later the slower the connection is.
   */
  function show() {
    clearInterval(calling);
    if (here) return;
    here = true;
    frame.style.transitionDelay = `${Math.min(1000, (performance.now() - asked) / 8)}ms`;
    frame.dataset.here = '';
    if (wanted) command('playVideo');
  }

  addEventListener('message', event => {
    if (!frame || event.source !== frame.contentWindow || event.origin !== PLAYER_ORIGIN) return;
    let info;
    try {
      ({ info } = JSON.parse(event.data));
    } catch {
      return; // not one of the player's messages
    }
    if (!info || typeof info !== 'object') return; // it is there, but has not heard the call yet
    show();
    if (!('playerState' in info)) return;
    const started = info.playerState === PLAYING && !playing;
    playing = info.playerState === PLAYING;
    if (!started) return;
    frame.style.transition = 'none'; // it runs: now it has to be seen at once
    player.pause();
    onStart();
  });

  /** The video is out of sight, or the song is to be heard: it waits where it is. */
  function pause() {
    wanted = false;
    if (here) command('pauseVideo');
  }

  /** Nothing of YouTube is left on the page. */
  function clear() {
    clearInterval(calling);
    frame?.remove();
    frame = null;
    here = playing = wanted = false;
  }

  player.on(type => {
    if (type === 'state' && player.phase !== 'paused') pause();
  });

  return { set, open, end, pause, clear };
}
