// Builds the site into dist/.
//
//   data/      tracks.json and history.json: the songs and the milestones
//   content/   lyrics and Production notes, one folder of Markdown per song
//   src/       the page template, the stylesheet and the scripts
//   public/    files served as they are: audio, jackets, icons
//
// dist/ is only ever written by this script. Do not edit it by hand.
import { createHash } from 'node:crypto';
import { access, cp, mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { QUICKSAND_URL, fontUrl, songFontUrl } from '../src/app/fonts.js';
import { escapeHtml, homeHead, missingHead, site, sitemap, songHead, webManifest } from './lib/head.mjs';
import { renderSongContent } from './lib/markdown.mjs';
import { serveRecording } from './lib/mp3.mjs';
import { detailValues, fill, runtimeData, treeRows } from './lib/render.mjs';
import { RECORD, coverPath, fingerprint, sharePath } from './lib/share.mjs';
import { eventLabel, makeRows } from './lib/timeline.mjs';

const root = new URL('../', import.meta.url);
const hash = (...parts) => {
  const digest = createHash('sha256');
  for (const part of parts) digest.update(part);
  return digest.digest('hex').slice(0, 10);
};

// Japanese words that the page itself (not a song's text) shows in the regular weight.
// The tree's titles are added to these; see src/app/fonts.js.
const PAGE_WORDS = '歌詞';
const stylesheet = url => `<link rel="stylesheet" href="${escapeHtml(url)}">`;

/** Relative imports get the build's version, so a new deploy never mixes old and new modules. */
function stampImports(source, version, file) {
  const stamped = source.replace(
    /(\bfrom\s*|\bimport\s*\(?\s*)(['"])(\.\.?\/[^'"?]+\.js)\2/g,
    (match, keyword, quote, specifier) => `${keyword}${quote}${specifier}?v=${version}${quote}`,
  );
  const missed = stamped.match(/['"]\.\.?\/[^'"?]+\.js['"]/);
  if (missed) throw new Error(`${file}: could not add the version to ${missed[0]}`);
  return stamped;
}

/** Puts the finished folder in the place of the last one. Another build may be doing the same. */
async function replace(target, finished) {
  const last = `${finished}.last`;
  for (let attempt = 1; ; attempt++) {
    await rename(target, last).catch(error => {
      if (error.code !== 'ENOENT') throw error;
    });
    try {
      await rename(finished, target);
      return;
    } catch (error) {
      if (attempt === 5 || !['ENOTEMPTY', 'EEXIST', 'EPERM'].includes(error.code)) throw error;
    } finally {
      await rm(last, { recursive: true, force: true });
    }
  }
}

/** Builds everything into `target`, which is replaced as a whole once all of it is ready. */
export async function build({ target = fileURLToPath(new URL('dist', root)) } = {}) {
  const workshop = `${target}.${process.pid}-${Date.now()}`;
  try {
    const result = await write(pathToFileURL(`${workshop}/`));
    await replace(target, workshop);
    return result;
  } catch (error) {
    await rm(workshop, { recursive: true, force: true });
    throw error;
  }
}

async function write(outDir) {
  const read = path => readFile(new URL(path, root), 'utf8');
  const tracks = JSON.parse(await read('data/tracks.json'));
  const events = JSON.parse(await read('data/history.json'));
  const files = async folder =>
    (await readdir(new URL(`public/${folder}/`, root), { withFileTypes: true }))
      .filter(entry => entry.isFile())
      .map(entry => `${folder}/${entry.name}`);

  // Things that need attention but never hold up the site are reported, not thrown.
  const notices = [];

  // The same sound in a file that suits the page, see lib/mp3.mjs.
  const recordings = new Map(); // path → { bytes, seconds, drift }
  const lengths = {}; // track id → seconds
  for (const path of (await files('audio')).filter(path => path.endsWith('.mp3'))) {
    const id = path.slice('audio/'.length, -'.mp3'.length);
    const timed = await access(new URL(`content/songs/${id}/lyrics.lrc`, root)).then(() => true, () => false);
    const recording = serveRecording(await readFile(new URL(`public/${path}`, root)), { steady: timed });
    if (timed && recording.drift === null) notices.push(`${id}: after a jump in the song, its lyrics may be a moment off`);
    recordings.set(path, recording);
    lengths[id] = recording.seconds;
  }

  const content = await renderSongContent(tracks, { lengths, notices });
  const rows = makeRows(events, tracks);
  const placed = new Set(rows.filter(row => row.kind === 'song').map(row => row.track.id));
  const unplaced = tracks.filter(track => !placed.has(track.id)).map(track => track.id);
  if (unplaced.length) {
    throw new Error(`Not on the tree: ${unplaced.join(', ')}. Add each song to the trackIds of an event in data/history.json.`);
  }

  const template = await read('src/index.html');
  const styles = await read('src/styles.css');
  const graph = await read('src/graph.js');
  const moduleNames = (await readdir(new URL('src/app/', root))).filter(name => name.endsWith('.js')).sort();
  const modules = await Promise.all(moduleNames.map(async name => [name, await read(`src/app/${name}`)]));
  const version = hash(styles, graph, ...modules.flat());

  const contentJson = `${JSON.stringify(content)}\n`;
  const contentUrl = `song-content.json?v=${hash(contentJson)}`;

  // Icons and share pictures are kept for a long time by browsers and by X, LINE ...:
  // their addresses carry a mark of their content, so a new picture has a new address.
  const marks = new Map();
  const stamp = path => {
    if (!marks.has(path)) throw new Error(`No file for ${path}`);
    return `${path}?v=${marks.get(path)}`;
  };
  for (const path of [...(await files('assets')), ...(await files('share'))]) {
    marks.set(path, hash(await readFile(new URL(`public/${path}`, root))));
  }
  // What scripts/make-share-images.mjs draws for a song. A new song does without for a while:
  // it shares the site's card, and its page shows the original jacket.
  const jackets = new Set(await files('jackets'));
  const cardOf = track => (marks.has(sharePath(track.id)) ? stamp(sharePath(track.id)) : null);
  const coverOf = track => (jackets.has(coverPath(track.id)) ? coverPath(track.id) : null);
  const jacketOf = track => (jackets.has(track.jacketDisplayUrl) ? track.jacketDisplayUrl : track.jacketUrl) || null;
  const manifest = `${JSON.stringify(webManifest(stamp), null, 2)}\n`;
  marks.set('site.webmanifest', hash(manifest));

  await mkdir(new URL('app/', outDir), { recursive: true });
  await cp(new URL('public/', root), outDir, { recursive: true });
  for (const [path, { bytes }] of recordings) await writeFile(new URL(path, outDir), bytes);
  await writeFile(new URL('styles.css', outDir), styles);
  for (const [name, source] of modules) {
    await writeFile(new URL(`app/${name}`, outDir), stampImports(source, version, name));
  }
  await writeFile(new URL('song-content.json', outDir), contentJson);

  // graph.js is a module for the tests; inline it runs as a plain script, without comments.
  const graphScript = `(() => {\n${graph
    .replace(/^export /gm, '')
    .replace(/^ *(\/\*\*[\s\S]*?\*\/|\/\/.*)\n/gm, '')
    .trim()}\nmountGraph();\n})();`;
  const modulePreloads = moduleNames
    .filter(name => name !== 'main.js')
    .map(name => `<link rel="modulepreload" href="app/${name}?v=${version}">`)
    .join('\n');
  const shared = {
    version,
    graphScript,
    modulePreloads,
    rows: treeRows(rows),
    data: runtimeData({ rows, content, contentUrl, jacketOf, coverOf }),
  };
  // Latin letters, then the Japanese characters of the tree; a song page adds its text.
  const words = rows.map(row => (row.kind === 'song' ? row.track.title : eventLabel(row.event))).join('');
  const pageFonts = [QUICKSAND_URL, fontUrl('400', words + PAGE_WORDS)];
  const fontLinks = track => {
    const text = track ? content[track.id] : null;
    const song = text && songFontUrl((track.lyricsByOwner ? text.lyrics : '') + text.notes);
    return [...pageFonts, song].filter(Boolean).map(stylesheet).join('\n');
  };

  const songRows = rows.filter(row => row.kind === 'song');
  const listed = songRows.map(row => row.track);
  const page = (row, values) =>
    fill(template, {
      ...shared,
      ...detailValues(row, content, jacketOf),
      base: row ? '../../' : './',
      pageClass: row ? 'song-page' : 'tree-page',
      brandTag: row ? 'p' : 'h1',
      notice: '',
      fontLinks: fontLinks(row?.track),
      head: row
        ? songHead({ track: row.track, content: content[row.track.id], card: cardOf(row.track), cover: coverOf(row.track), stamp })
        : homeHead({ tracks: listed, stamp }),
      ...values,
    });

  await writeFile(new URL('index.html', outDir), page(null));
  for (const row of songRows) {
    const dir = new URL(`songs/${row.track.id}/`, outDir);
    await mkdir(dir, { recursive: true });
    await writeFile(new URL('index.html', dir), page(row));
  }
  // The answer to an address that does not exist, at any depth: the tree, with a word about it.
  const missing = {
    base: new URL(site.url).pathname,
    brandTag: 'p',
    notice: '<h1 class="notice">お探しのページは見つかりませんでした。</h1>',
    head: missingHead({ stamp }),
  };
  await writeFile(new URL('404.html', outDir), page(null, missing));
  await writeFile(new URL('sitemap.xml', outDir), sitemap(listed));
  await writeFile(new URL('site.webmanifest', outDir), manifest);

  // A changed title or jacket still needs a new card. That never holds up the site itself.
  const record = JSON.parse(await read(RECORD).catch(() => '{}'));
  const current = track =>
    cardOf(track) && coverOf(track) && jacketOf(track) === track.jacketDisplayUrl && record[track.id] === fingerprint(rows, track);
  const staleCards = listed.filter(track => !current(track)).map(track => track.id);
  if (staleCards.length) {
    notices.push(`Share pictures are out of date: ${staleCards.join(', ')}. Run node scripts/make-share-images.mjs.`);
  }
  return { tracks, events, rows, content, version, notices };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { tracks, version, notices } = await build();
  console.log(`Built the tree and ${tracks.length} song pages into dist/ (version ${version}).`);
  for (const notice of notices) console.warn(notice);
}
