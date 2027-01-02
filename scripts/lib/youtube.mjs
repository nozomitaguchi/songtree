// The video of a song: `youtubeUrl` in data/tracks.json, pasted the way YouTube gives it.

const HOSTS = ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com'];

/** The id of the video an address leads to: from the address bar, "Share", a Short ... Null if it leads to none. */
export function videoId(address) {
  if (!URL.canParse(address)) return null;
  const { hostname, pathname, searchParams } = new URL(address);
  const [, first, second] = pathname.split('/');
  let id;
  if (hostname === 'youtu.be') id = first;
  else if (!HOSTS.includes(hostname)) return null;
  else if (first === 'watch') id = searchParams.get('v');
  else if (['shorts', 'live', 'embed'].includes(first)) id = second;
  return /^[\w-]{11}$/.test(id ?? '') ? id : null;
}

/** Without scripts the tab is a link. With them, the player takes its place (src/app/video.js). */
export const videoLink = id =>
  `<p class="video-link"><a href="https://www.youtube.com/watch?v=${id}" target="_blank" rel="noopener noreferrer">YouTubeで見る</a></p>`;

/** The id of a song's video, or null if it has none yet. An address that is none of a video stops the build. */
export function videoOf(track) {
  if (!track.youtubeUrl) return null;
  const id = videoId(track.youtubeUrl);
  if (!id) throw new Error(`${track.id}: youtubeUrl is not the address of a video on YouTube: ${track.youtubeUrl}`);
  return id;
}
