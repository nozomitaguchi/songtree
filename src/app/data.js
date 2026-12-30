// What the build wrote into the page about the songs, in the order of the tree.
// Lyrics and notes are not in the page: they are fetched once, when first needed.

const data = JSON.parse(document.getElementById('songtree-data').textContent);

/** Every song, from the top of the tree (newest) to the bottom. */
export const tracks = data.tracks;

const byId = new Map(tracks.map(track => [track.id, track]));
export const trackById = id => byId.get(id) ?? null;

// The address bar changes without a page load when a song opens, and relative
// addresses would then start from the wrong folder. So the root is fixed now.
const root = new URL('./', document.baseURI);
const base = document.querySelector('base');
if (base) base.href = root.href;

export const homeUrl = () => new URL(root);
export const songUrl = id => new URL(`songs/${encodeURIComponent(id)}/`, root);
export const absoluteUrl = path => new URL(path, root).href;

/** The address search engines and share buttons should use, wherever this copy is served from. */
export const publicUrl = track => new URL(track ? `songs/${encodeURIComponent(track.id)}/` : './', data.site).href;

/** The song an address points to: /songs/<id>/, or the older ?song=<id>. Null for none. */
export function songAt(address) {
  const url = new URL(address);
  const [, id] = url.pathname.match(/\/songs\/([^/]+)\/?$/) ?? [];
  return trackById(url.searchParams.get('song')) ?? trackById(id);
}

/** The song somebody probably meant: /matane, /songs/Matane.html ... */
export function songNear(address) {
  const last = new URL(address).pathname.split('/').filter(Boolean).pop() ?? '';
  return trackById(last.toLowerCase().replace(/\.html?$/, ''));
}

let content = null;

/** Lyrics and notes of every song as HTML: { id: { lyrics, notes } }. */
export function loadContent() {
  if (!content) {
    content = fetch(absoluteUrl(data.content)).then(response => {
      if (!response.ok) throw new Error(`Song content: ${response.status}`);
      return response.json();
    });
    content.catch(() => {
      content = null; // the next opening tries again
    });
  }
  return content;
}
