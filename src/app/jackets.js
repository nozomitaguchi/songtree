// Jacket images of the sheet and the player. A jacket is shown only once it has fully
// arrived, and only if the element is still waiting for that one: a slow earlier
// request never replaces the jacket of a song chosen after it.

const loads = new Map(); // address → promise of the decoded image
const requests = new WeakMap(); // <img> → the request it is waiting for

export function loadJacket(url) {
  if (!loads.has(url)) {
    const pending = new Promise((resolve, reject) => {
      const loader = new Image();
      loader.decoding = 'async';
      loader.onload = async () => {
        try {
          await loader.decode();
          resolve(url);
        } catch (error) {
          reject(error);
        }
      };
      loader.onerror = () => reject(new Error('Jacket unavailable'));
      loader.src = url;
    });
    loads.set(url, pending);
    pending.catch(() => loads.delete(url)); // a failed load may be tried again
  }
  return loads.get(url);
}

/** Fetches a song's jacket ahead of need, e.g. when the pointer reaches its row. */
export function warmJacket(track) {
  if (track?.jacket) loadJacket(track.jacket).catch(() => {});
}

/** Shows the song's jacket in the image element, or hides the element if there is none. */
export function setJacket(image, track) {
  const url = track.jacket;
  const request = {};
  requests.set(image, request);
  image.hidden = !url;
  if (!url) {
    image.removeAttribute('src');
    image.alt = '';
    return;
  }
  const alt = `${track.title}のジャケット`;
  if (image.getAttribute('src') === url) {
    image.alt = alt; // already showing it
    return;
  }
  image.removeAttribute('src'); // the previous song's jacket must not linger
  image.alt = '';
  loadJacket(url).then(
    () => {
      if (requests.get(image) !== request) return;
      image.src = url;
      image.alt = alt;
    },
    () => {
      if (requests.get(image) === request) image.hidden = true;
    },
  );
}
