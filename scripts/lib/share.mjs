// The pictures of the songs that are made from their jackets, and how to tell whether
// they are still right. scripts/make-share-images.mjs draws them; the build uses them.
//
//   public/share/<id>.jpg          what a link to the song shows on X, LINE, Slack ...
//   public/share/songtree.jpg      the same for the tree itself
//   public/jackets/<id>-cover.webp the jacket on the lock screen while the song plays
import { createHash } from 'node:crypto';
import { graphPaths } from '../../src/graph.js';

export const SHARE_SIZE = { width: 1200, height: 630 };
export const RECORD = 'sources/share/made-from.json';

// Change this when the look of the cards changes: every card is then made again.
const LOOK = '1';

export const sharePath = id => `share/${id}.jpg`;
export const coverPath = id => `jackets/${id}-cover.webp`;

// The tree on a card: its lanes, and the distance between two rows.
const LANES = { main: 84, rock: 142, felice: 142, patalp: 200 };
const ROW = 112;
export const MIDDLE = 336; // where the song's own row lies

/** The stretch of the tree around one song, as it is on the page: lines and dots. */
export function slice(rows, id) {
  const own = rows.findIndex(row => row.kind === 'song' && row.track.id === id);
  const placed = rows.map((row, index) => ({
    branch: row.branch,
    x: LANES[row.branch],
    y: MIDDLE + (index - own) * ROW,
    song: row.kind === 'song',
    own: index === own,
  }));
  const visible = placed.filter(row => row.y > -ROW && row.y < SHARE_SIZE.height + ROW);
  // Lines are cut to the card, so that a change far away in the tree changes nothing here.
  const lines = graphPaths(placed, LANES).map(({ branch, d }) => ({ branch, d }));
  return { branch: rows[own].branch, dots: visible, lines };
}

/** The title on a card. `shareTitle` says with a slash where it may break. */
export const shareLines = track => (track.shareTitle ?? track.title).split('/');

/** Two cards with the same fingerprint look the same. */
export function fingerprint(rows, track) {
  const { branch, dots, lines } = slice(rows, track.id);
  const near = lines.map(line => [line.branch, clip(line.d)]);
  const parts = [LOOK, shareLines(track), track.creatorCreditTags, track.jacketUrl, branch, dots, near];
  return createHash('sha256').update(JSON.stringify(parts)).digest('hex').slice(0, 12);
}

/** Points of a line that lie far outside the card count as "off the card". */
const clip = d =>
  d.replace(/-?\d+(\.\d+)?/g, number => (Number(number) < -ROW || Number(number) > 1000 ? 'off' : number));
