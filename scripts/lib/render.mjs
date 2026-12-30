// HTML of the parts that depend on the songs: the rows of the tree, the open song
// sheet of a song page, and the small data block the scripts read.
import { escapeHtml, scriptJson, site } from './head.mjs';
import { eventLabel, eventYear } from './timeline.mjs';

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
  const hasLyrics = Boolean(track?.lyricsByOwner && lyrics);
  const hasNotes = Boolean(notes);
  const jacket = track && jacketOf(track);
  const hidden = condition => (condition ? ' hidden' : '');
  return {
    detailOpen: track ? ' open' : '',
    detailClass: hasLyrics || hasNotes ? 'has-text' : '',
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
    detailTabsHidden: hidden(!(hasLyrics && hasNotes)),
    lyricsSelected: String(hasLyrics || !hasNotes),
    notesSelected: String(!hasLyrics && hasNotes),
    lyricsTabIndex: hasLyrics || !hasNotes ? '' : ' tabindex="-1"',
    notesTabIndex: !hasLyrics && hasNotes ? '' : ' tabindex="-1"',
    lyricsHidden: hidden(!hasLyrics),
    notesHidden: hidden(hasLyrics || !hasNotes),
    detailLyrics: hasLyrics ? lyrics : '',
    detailNotes: notes,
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
