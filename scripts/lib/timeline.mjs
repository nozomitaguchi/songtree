// The order of the tree: which rows exist, on which branch, from newest to oldest.
// The build runs this once and writes the rows into the HTML, so the page shows the
// tree before any script has run. The order on the page is also the play order.

/** Events that get a lane of their own. Every other event sits on the main line. */
const BRANCH_EVENTS = new Set(['rock', 'felice', 'patalp']);

export const branchOf = event => (BRANCH_EVENTS.has(event?.id) ? event.id : 'main');

const eventRow = event => ({ kind: 'event', key: event.id, branch: branchOf(event), event });

function songRows(event, tracksById) {
  return (event.trackIds ?? [])
    .map(id => tracksById.get(id))
    .filter(Boolean)
    .map(track => ({ kind: 'song', key: `song-${track.id}`, branch: branchOf(event), track, event }));
}

/**
 * Rows of the tree, newest first.
 *
 * history.json is written oldest first, and so are the trackIds of each event. Units
 * that were active at the same time (`concurrentWith`) are woven together song by song,
 * because nobody knows the exact order between them. `displayAfterTrackId` then pins a
 * song directly below another one on the page, across units.
 */
export function makeRows(events, tracks) {
  const tracksById = new Map(tracks.map(track => [track.id, track]));
  const eventsById = new Map(events.map(event => [event.id, event]));
  const woven = new Set();
  const rows = [];

  for (const event of events) {
    if (woven.has(event.id)) continue;
    const partner = eventsById.get(event.concurrentWith);
    if (partner && !woven.has(partner.id)) {
      woven.add(partner.id);
      rows.push(eventRow(event), eventRow(partner));
      const mine = songRows(event, tracksById);
      const theirs = songRows(partner, tracksById);
      for (let i = 0; i < Math.max(mine.length, theirs.length); i++) {
        if (mine[i]) rows.push(mine[i]);
        if (theirs[i]) rows.push(theirs[i]);
      }
      continue;
    }
    if (event.displayMilestone !== false) rows.push(eventRow(event));
    rows.push(...songRows(event, tracksById));
  }

  rows.reverse();

  for (const track of tracks) {
    if (!track.displayAfterTrackId) continue;
    const from = rows.findIndex(row => row.kind === 'song' && row.track.id === track.id);
    if (from < 0) continue;
    const [row] = rows.splice(from, 1);
    const after = rows.findIndex(row => row.kind === 'song' && row.track.id === track.displayAfterTrackId);
    rows.splice(after < 0 ? from : after + 1, 0, row);
  }
  return rows;
}

/** The year shown beside a milestone. A placeholder year is for layout only. */
export const eventYear = event => String(event.displayYear ?? event.year ?? '—');

export const eventLabel = event => event.shortLabel || event.title;

/** Songs in the order they are played: the order of the tree, without the ones that have no audio. */
export const playlist = rows => rows.filter(row => row.kind === 'song' && row.track.audioSrc).map(row => row.track);
