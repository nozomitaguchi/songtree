// What search engines and link previews read: title, description, canonical URL,
// Open Graph, X card and structured data. One place for every page of the site.
//
// The rules are the same for all of nozomitaguchi's works (portfolio, Ohanashi Tantei,
// Yubisaki Canvas ...): every page names itself as canonical, because the share buttons of
// iPhone and Android send that address; the picture is a 1200x630 JPEG of this site whose
// address changes with its content; the author is the person the portfolio describes.
import { HOME_TITLE, SITE_NAME, songTitle } from '../../src/app/titles.js';
import { SHARE_SIZE, sharePath } from './share.mjs';

export const site = {
  url: 'https://nozomitaguchi.github.io/songtree/',
  name: SITE_NAME,
  description:
    'nozomitaguchiが作ってきた曲を、枝分かれする年表でたどる音楽サイト。音源・歌詞・Production notesを収録。',
  cardAlt: 'iPadに表示されたSongtreeの年表とギター',
  xAccount: '@nozomitaguchi',
  color: '#f4f0e7',
};

const PORTFOLIO = 'https://nozomitaguchi.github.io/';
const author = { '@type': 'Person', '@id': `${PORTFOLIO}#person`, name: 'nozomitaguchi', url: PORTFOLIO };

export const escapeHtml = value =>
  String(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

/** JSON that is safe inside a <script> element. */
export const scriptJson = value => JSON.stringify(value).replaceAll('<', '\\u003c');

const absolute = path => new URL(path, site.url).href;
export const trackUrl = track => absolute(`songs/${encodeURIComponent(track.id)}/`);

export function trackSummary(track, { lyrics = '', notes = '' } = {}) {
  const made = track.lyricsByOwner ? '作詞・作曲した曲' : '作曲した曲';
  const parts = [track.audioSrc && '音源', lyrics && '歌詞', notes && 'Production notes'].filter(Boolean);
  return `${track.title}。nozomitaguchiが${made}。${parts.length ? `${parts.join('・')}を、` : ''}枝分かれする曲の年表Songtreeで公開。`;
}

const crumbs = (...pages) => ({
  '@type': 'BreadcrumbList',
  itemListElement: [['nozomitaguchi', PORTFOLIO], [site.name, site.url], ...pages].map(([name, item], index) => ({
    '@type': 'ListItem',
    position: index + 1,
    name,
    item,
  })),
});

const website = {
  '@type': 'WebSite',
  '@id': `${site.url}#website`,
  name: site.name,
  url: site.url,
  inLanguage: 'ja',
  author,
};

/** Icons, manifest and colour: the same on every page. `stamp` adds ?v=<content> to a path. */
const iconLinks = stamp => [
  `<link rel="icon" sizes="32x32" href="${stamp('assets/favicon.ico')}">`,
  `<link rel="icon" type="image/svg+xml" href="${stamp('assets/favicon.svg')}">`,
  `<link rel="icon" type="image/png" sizes="96x96" href="${stamp('assets/favicon-96.png')}">`,
  `<link rel="apple-touch-icon" sizes="180x180" href="${stamp('assets/apple-touch-icon.png')}">`,
  `<link rel="manifest" href="${stamp('site.webmanifest')}">`,
  `<meta name="theme-color" content="${site.color}">`,
];

function head({ url, title, description, type, image, imageAlt, graph, stamp }) {
  const named = (name, value) => `<meta name="${name}" content="${escapeHtml(value)}">`;
  const property = (name, value) => `<meta property="${name}" content="${escapeHtml(value)}">`;
  return [
    `<title>${escapeHtml(title)}</title>`,
    named('description', description),
    named('robots', 'max-image-preview:large'),
    `<link rel="canonical" href="${escapeHtml(url)}">`,
    ...iconLinks(stamp),
    property('og:site_name', site.name),
    property('og:locale', 'ja_JP'),
    property('og:type', type),
    property('og:title', title),
    property('og:description', description),
    property('og:url', url),
    property('og:image', image),
    property('og:image:type', 'image/jpeg'),
    property('og:image:width', SHARE_SIZE.width),
    property('og:image:height', SHARE_SIZE.height),
    property('og:image:alt', imageAlt),
    named('twitter:card', 'summary_large_image'),
    named('twitter:site', site.xAccount),
    named('twitter:creator', site.xAccount),
    named('twitter:title', title),
    named('twitter:description', description),
    named('twitter:image', image),
    named('twitter:image:alt', imageAlt),
    `<script type="application/ld+json">${scriptJson({ '@context': 'https://schema.org', '@graph': graph })}</script>`,
  ].join('\n');
}

const homeCard = stamp => absolute(stamp(sharePath('songtree')));

/** The tree. `tracks` is the list in the order it should be given to search engines. */
export function homeHead({ tracks, stamp }) {
  const image = homeCard(stamp);
  const { url, description } = site;
  return head({
    url,
    title: HOME_TITLE,
    description,
    type: 'website',
    image,
    imageAlt: site.cardAlt,
    stamp,
    graph: [
      { ...website, description, image },
      {
        '@type': 'ItemList',
        name: `${site.name}の曲`,
        itemListElement: tracks.map((track, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: track.title,
          url: trackUrl(track),
        })),
      },
      crumbs(),
    ],
  });
}

/** One song. Without a card or a cover of its own yet, it borrows the site's card. */
export function songHead({ track, content, card, cover, stamp }) {
  const url = trackUrl(track);
  const description = trackSummary(track, content);
  const image = card ? absolute(card) : homeCard(stamp);
  return head({
    url,
    title: songTitle(track.title),
    description,
    type: 'music.song',
    image,
    imageAlt: card ? `${track.title}のジャケットと、年表でのその曲の場所` : site.cardAlt,
    stamp,
    graph: [
      {
        '@type': 'MusicComposition',
        '@id': `${url}#song`,
        name: track.title,
        url,
        description,
        image: cover ? absolute(cover) : image,
        composer: author,
        ...(track.lyricsByOwner ? { lyricist: author } : {}),
        ...(track.audioSrc
          ? {
              recordedAs: {
                '@type': 'MusicRecording',
                name: track.title,
                url,
                associatedMedia: {
                  '@type': 'AudioObject',
                  contentUrl: absolute(track.audioSrc),
                  encodingFormat: 'audio/mpeg',
                },
              },
            }
          : {}),
        isPartOf: website,
      },
      crumbs([track.title, url]),
    ],
  });
}

/** The page for addresses that do not exist: not to be indexed, and no address of its own. */
export const missingHead = ({ stamp }) =>
  [
    `<title>${escapeHtml(`ページが見つかりません｜${site.name}`)}</title>`,
    '<meta name="robots" content="noindex">',
    ...iconLinks(stamp),
  ].join('\n');

export function sitemap(tracks) {
  const urls = [site.url, ...tracks.map(trackUrl)];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
    .map(url => `  <url><loc>${escapeHtml(url)}</loc></url>`)
    .join('\n')}\n</urlset>\n`;
}

export function webManifest(stamp) {
  // No `id`: it would be resolved from the top of the host, where the portfolio is.
  const scope = new URL(site.url).pathname;
  const icon = (path, size, purpose) => ({ src: stamp(path), sizes: `${size}x${size}`, type: 'image/png', purpose });
  return {
    name: site.name,
    short_name: site.name,
    description: site.description,
    lang: 'ja',
    start_url: scope,
    scope,
    display: 'browser',
    background_color: site.color,
    theme_color: site.color,
    categories: ['music'],
    icons: [
      icon('assets/icon-192.png', 192, 'any'),
      icon('assets/icon-512.png', 512, 'any'),
      icon('assets/icon-maskable-512.png', 512, 'maskable'),
    ],
  };
}
