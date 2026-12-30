// The play order is the tree as it is shown: from the top (newest) to the bottom.
// Songs without a registered recording are passed over.

/** The songs that can be played, in tree order. */
export const playable = tracks => tracks.filter(track => track.audio);

/** The playable song `offset` places after the given one; null at either end. */
export function adjacent(tracks, id, offset) {
  const list = playable(tracks);
  const index = list.findIndex(track => track.id === id);
  return index < 0 ? null : (list[index + offset] ?? null);
}
