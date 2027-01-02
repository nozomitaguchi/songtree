// A small page that answers in the place of YouTube's player, so that the browser tests need
// no network and no real video. It speaks the messages of the real one: it is silent until it
// has been called with "listening", and then tells its state (-1 not started, 1 runs, 2 waits).

const page = ({ answers }) => `<!doctype html><meta charset="utf-8"><title>player</title>
<style>
  html, body { margin: 0; height: 100%; background: #222; }
  button { position: absolute; inset: 0; width: 68px; height: 48px; margin: auto; }
</style>
<button>play</button>
<script>
  let heard = false;
  let state = -1;
  const tell = (event, info) => parent.postMessage(JSON.stringify({ event, info, channel: 'widget' }), '*');
  const turn = next => {
    document.body.dataset.state = state = next;
    if (heard) tell('infoDelivery', { playerState: state });
  };
  document.querySelector('button').addEventListener('click', () => state !== 1 && turn(1));
  if (${answers}) {
    tell('onReady', null); // the real one may speak up by itself too
    addEventListener('message', message => {
      const { event, func } = JSON.parse(message.data);
      if (event === 'listening' && !heard) {
        heard = true;
        tell('initialDelivery', { playerState: state });
      }
      if (func === 'playVideo') turn(1);
      if (func === 'pauseVideo' && state === 1) turn(2);
    });
  }
</script>`;

const PICTURE = '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360"><rect width="480" height="360" fill="#789"/></svg>';

/**
 * Takes the place of YouTube for every page of a browser context.
 * `asked` fills with the addresses that the pages wanted from it. What `until` promises is
 * waited for before the player arrives; with `answers: false` it never says a word.
 */
export async function standInForYouTube(context, { until, answers = true } = {}) {
  const asked = [];
  await context.route(/^https:\/\/([\w-]+\.)*(youtube(-nocookie)?\.com|youtu\.be|ytimg\.com)\//, async route => {
    const url = route.request().url();
    asked.push(url);
    if (url.includes('ytimg.com/')) return route.fulfill({ contentType: 'image/svg+xml', body: PICTURE });
    await until;
    await route.fulfill({ contentType: 'text/html', body: page({ answers }) }).catch(() => {}); // the tab may be closed by then
  });
  return asked;
}
