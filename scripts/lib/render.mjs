// HTML of the parts that depend on the songs: the rows of the tree, the open song
// sheet of a song page, and the small data block the scripts read.
import { escapeHtml, scriptJson, site } from './head.mjs';
import { eventLabel, eventYear } from './timeline.mjs';
import { videoLink, videoOf } from './youtube.mjs';

/** What each credit tag says, for people who hear the page instead of seeing it. */
const CREDIT_WORDS = { '#Music': '作曲', '#Lyrics': '作詞' };

const node = radius =>
  `<svg class="node" viewBox="-12 -12 24 24" aria-hidden="true" focusable="false">${
    radius > 4 ? '<circle class="node-halo" r="11"/>' : ''
  }<circle class="node-dot" r="${radius}"/></svg>`;

export const creditTags = tags => tags.map(tag => `<span class="credit-tag">${escapeHtml(tag)}</span>`).join('');

function songRow({ branch, track }) {
  const tags = track.creatorCreditTags ?? [];
  const words = tags.map(tag => CREDIT_WORDS[tag]).filter(Boolean);
  return [
    `<li class="log-row song-row" data-branch="${branch}" data-id="${escapeHtml(track.id)}">`,
    `<a class="song-link" href="songs/${encodeURIComponent(track.id)}/">`,
    node(5.5),
    `<span class="commit-title">${escapeHtml(track.title)}</span>`,
    tags.length ? `<span class="credit-tags" aria-hidden="true">${creditTags(tags)}</span>` : '',
    words.length ? `<span class="sr-only">（${words.join('・')}）</span>` : '',
    '</a></li>',
  ].join('');
}

function eventRow({ branch, event }) {
  return [
    `<li class="log-row event-row" data-branch="${branch}">`,
    '<div class="event-line">',
    node(3),
    `<span class="log-year">${escapeHtml(eventYear(event))}</span>`,
    `<span class="event-label">${escapeHtml(eventLabel(event))}</span>`,
    '</div></li>',
  ].join('');
}

export const treeRows = rows => rows.map(row => (row.kind === 'song' ? songRow(row) : eventRow(row))).join('\n');

/** The values of the song sheet. With no track the sheet is empty and closed. */
export function detailValues(row, content, jacketOf = () => null) {
  const track = row?.track;
  const { lyrics = '', notes = '' } = (track && content[track.id]) || {};
  const video = track && videoOf(track);
  const jacket = track && jacketOf(track);
  const hidden = condition => (condition ? ' hidden' : '');

  // What there is to read and to watch, in the order of the tabs. The first one is in view.
  const parts = { lyrics: Boolean(track?.lyricsByOwner && lyrics), notes: Boolean(notes), youtube: Boolean(video) };
  const present = Object.keys(parts).filter(name => parts[name]);
  const first = present[0] ?? 'lyrics';
  const tab = name =>
    ` aria-selected="${name === first}"${name === first ? '' : ' tabindex="-1"'}${hidden(present.length && !parts[name])}`;
  const panelHidden = name => hidden(name !== first || !parts[name]);
  return {
    detailOpen: track ? ' open' : '',
    detailClass: present.length ? 'has-text' : '',
    detailBranch: row?.branch ?? 'main',
    detailSong: track ? escapeHtml(track.id) : '',
    detailTitleTag: track ? 'h1' : 'h2',
    detailTitle: track ? escapeHtml(track.title) : '',
    detailCredits: track ? creditTags(track.creatorCreditTags ?? []) : '',
    detailJacketSrc: jacket ? ` src="${escapeHtml(jacket)}"` : ' hidden',
    detailJacketAlt: jacket ? escapeHtml(`${track.title}のジャケット`) : '',
    detailPlayHidden: hidden(track && !track.audioSrc),
    detailNoScriptAudio: track?.audioSrc
      ? `<noscript><audio controls preload="none" src="${escapeHtml(track.audioSrc)}"></audio></noscript>`
      : '',
    detailTabsHidden: hidden(present.length < 2),
    lyricsTab: tab('lyrics'),
    notesTab: tab('notes'),
    youtubeTab: tab('youtube'),
    lyricsHidden: panelHidden('lyrics'),
    notesHidden: panelHidden('notes'),
    youtubeHidden: panelHidden('youtube'),
    detailLyrics: parts.lyrics ? lyrics : '',
    detailNotes: notes,
    detailYoutube: video ? videoLink(video) : '',
  };
}

/**
 * What the scripts need to know about the songs, in the order of the tree.
 * Lyrics and notes are not in here: they are fetched from `content` when needed.
 */
export function runtimeData({ rows, content, contentUrl, jacketOf, coverOf }) {
  const tracks = rows
    .filter(row => row.kind === 'song')
    .map(({ branch, track }) => {
      const text = content[track.id] ?? {};
      return {
        id: track.id,
        title: track.title,
        branch,
        tags: track.creatorCreditTags ?? [],
        audio: track.audioSrc || null,
        jacket: jacketOf(track),
        cover: coverOf(track),
        lyrics: Boolean(track.lyricsByOwner && text.lyrics),
        notes: Boolean(text.notes),
        youtube: videoOf(track),
      };
    });
  return scriptJson({ site: site.url, content: contentUrl, tracks });
}

/** Replaces every {{name}} of the template. A name without a value is a mistake. */
export function fill(template, values) {
  return template.replace(/\{\{(\w+)\}\}/g, (match, name) => {
    if (!(name in values)) throw new Error(`The template asks for {{${name}}}, which the build does not provide`);
    return values[name];
  });
}
