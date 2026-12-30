// Japanese text is set in Zen Kaku Gothic New. Google Fonts can send a face that holds
// only the characters asked for, so each page asks for exactly what it shows: one
// small file in place of the dozens that make up the complete face.
//
//   - the tree, on every page: its titles, regular weight (asked for by the build)
//   - a song's lyrics and notes: light weight, on the song's page and when its sheet opens
//
// The build imports this file too, so a song's own page and the sheet opened from the
// tree ask for the very same address. Nothing here may need a browser at import.

const API = 'https://fonts.googleapis.com/css2';
const FAMILY = 'Zen Kaku Gothic New';

// A longer address is refused or silently answered with the complete face. Past this
// length the complete face is asked for outright; it still works, only heavier.
const LIMIT = 6000;

export const QUICKSAND_URL = `${API}?family=Quicksand:wght@300..700&display=swap`;

/** The distinct characters of a text (or of HTML) that the Japanese face has to draw. */
export function glyphs(text) {
  return [...new Set(text)]
    .filter(char => char.codePointAt(0) > 0x7f && char.trim())
    .sort()
    .join('');
}

/** The stylesheet address for those characters in the given weights, e.g. '300' or '300;400'. */
export function fontUrl(weights, text) {
  const chars = encodeURIComponent(glyphs(text));
  if (!chars) return null;
  const subset = chars.length <= LIMIT ? `&text=${chars}` : '';
  return `${API}?family=${FAMILY.replaceAll(' ', '+')}:wght@${weights}&display=swap${subset}`;
}

/** For a song's lyrics and notes (HTML). Bold text and headings need the regular weight too. */
export function songFontUrl(html) {
  return fontUrl(/<(strong|b|h[1-6]|th)\b/.test(html) ? '300;400' : '300', html);
}

const asked = new Map(); // address → promise, settled when the face can be used

/**
 * Makes the face for a song's lyrics and notes available. The promise settles when the
 * text can be shown in it, or when that turned out to be impossible; it never rejects.
 */
export function loadSongFont(html) {
  const url = songFontUrl(html);
  if (!url) return Promise.resolve();
  if (!asked.has(url)) {
    const known = [...document.querySelectorAll('link[rel="stylesheet"]')].some(link => link.href === url);
    const sheet = known
      ? Promise.resolve()
      : new Promise(resolve => {
          const link = document.createElement('link');
          link.rel = 'stylesheet';
          link.href = url;
          link.onload = link.onerror = resolve;
          document.head.append(link);
        });
    asked.set(
      url,
      sheet.then(() => document.fonts.load(`300 1em "${FAMILY}"`, glyphs(html))).then(
        () => {},
        () => {},
      ),
    );
  }
  return asked.get(url);
}
