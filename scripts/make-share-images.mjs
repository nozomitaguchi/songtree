// Makes the pictures that are drawn from the jackets and the tree:
//
//   public/share/<id>.jpg           1200x630, shown when a link to the song is posted on X,
//                                   LINE, Slack ...: the stretch of the tree around the song,
//                                   its title and its jacket
//   public/share/songtree.jpg       the same for the tree itself: the page on the iPad
//   public/jackets/<id>-cover.webp  512x512, the jacket on the lock screen while it plays
//   (the song's jacketDisplayUrl)   320x320, the jacket on the page; only if there is none yet
//
//   node scripts/make-share-images.mjs          makes the ones that are missing or out of date
//   node scripts/make-share-images.mjs --all    makes every one again
//
// Run it after adding a song, or after changing a title, a jacket or the order of the tree.
// Until then the build says which cards are out of date; the site itself is not affected.
//
// Needs Playwright and Chrome (see scripts/lib/browser.mjs), and the network for the fonts
// and for the jackets that live in the portfolio.
import { once } from 'node:events';
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { build } from './build.mjs';
import { launchBrowser } from './lib/browser.mjs';
import { escapeHtml } from './lib/head.mjs';
import { RECORD, SHARE_SIZE, MIDDLE, coverPath, fingerprint, shareLines, sharePath, slice } from './lib/share.mjs';
import { makeRows } from './lib/timeline.mjs';
import { createSiteServer } from './serve.mjs';

const root = new URL('../', import.meta.url);
const file = path => new URL(path, root);
const exists = path => access(file(path)).then(() => true, () => false);

// The colours of the page, from src/styles.css.
const COLORS = { main: '#6d8173', rock: '#806b74', felice: '#7d6f5e', patalp: '#65717d' };
const INK = '#1e1d19';
const MUTED = '#69685f';
const FONTS =
  'https://fonts.googleapis.com/css2?family=Quicksand:wght@400&family=Zen+Kaku+Gothic+New:wght@400&display=block';

const tracks = JSON.parse(await readFile(file('data/tracks.json'), 'utf8'));
const events = JSON.parse(await readFile(file('data/history.json'), 'utf8'));
const rows = makeRows(events, tracks);
const record = JSON.parse(await readFile(file(RECORD), 'utf8').catch(() => '{}'));
const all = process.argv.includes('--all');

const dataUrl = (buffer, type) => `data:${type};base64,${buffer.toString('base64')}`;

/** The original jacket: a file of this project, or a picture of the portfolio. */
async function jacket(track) {
  if (!/^https?:/.test(track.jacketUrl)) return readFile(file(`public/${track.jacketUrl}`));
  // The portfolio is served from its repository as it is, so that is the second address.
  const mirror = track.jacketUrl.replace(
    'https://nozomitaguchi.github.io/',
    'https://raw.githubusercontent.com/nozomitaguchi/nozomitaguchi.github.io/main/',
  );
  for (const url of [track.jacketUrl, mirror]) {
    const response = await fetch(url).catch(() => null);
    if (response?.ok) return Buffer.from(await response.arrayBuffer());
  }
  throw new Error(`${track.id}: could not fetch ${track.jacketUrl}`);
}

function songCard(track, picture, logo) {
  const { branch, dots, lines } = slice(rows, track.id);
  const color = COLORS[branch];
  const shapes = [
    ...lines.map(line => `<path d="${line.d}" fill="none" stroke="${COLORS[line.branch]}" stroke-width="5.6"/>`),
    ...dots.map(({ x, y, song, own, branch: lane }) => {
      if (!song) return `<circle cx="${x}" cy="${y}" r="8.5" fill="#faf7ee" stroke="${COLORS[lane]}" stroke-width="5"/>`;
      const halo = own ? `<circle cx="${x}" cy="${y}" r="34" fill="${COLORS[lane]}" opacity="0.18"/>` : '';
      return `${halo}<circle cx="${x}" cy="${y}" r="17" fill="${COLORS[lane]}"/>`;
    }),
  ];
  return `<!doctype html>
<html lang="ja"><head><meta charset="utf-8"><link rel="stylesheet" href="${FONTS}"><style>
* { box-sizing: border-box; margin: 0; }
body {
  position: relative; width: ${SHARE_SIZE.width}px; height: ${SHARE_SIZE.height}px; overflow: hidden;
  background:
    radial-gradient(circle at 12% 0%, rgba(255, 250, 240, 0.9), transparent 46%),
    linear-gradient(180deg, #f8f5ed 0%, #f4f0e7 40%, #f0ebdd 100%);
  color: ${INK}; font: 400 28px/1.3 Quicksand, "Zen Kaku Gothic New", sans-serif;
}
svg { position: absolute; inset: 0; mask-image: linear-gradient(to bottom, transparent 128px, #000 214px, #000 470px, transparent 610px); }
.site { position: absolute; top: 52px; left: 58px; display: flex; align-items: center; gap: 16px; }
.site img { width: 52px; height: 52px; border-radius: 9px; }
.words { position: absolute; top: ${MIDDLE}px; left: 266px; width: 402px; }
h1 { transform: translateY(-50%); color: ${branch === 'main' ? INK : color}; font-weight: 400; line-height: 1.3; }
h1 span { display: block; width: max-content; }
h1.long span { width: auto; word-break: auto-phrase; text-wrap: balance; }
.tags { position: absolute; display: flex; gap: 16px; color: ${branch === 'main' ? MUTED : color}; font-size: 25px; }
.jacket {
  position: absolute; top: 101px; right: 60px; width: 428px; height: 428px; border-radius: 20px; object-fit: cover;
  box-shadow: 0 30px 70px rgba(61, 49, 31, 0.2), 0 2px 6px rgba(61, 49, 31, 0.08);
}
</style></head><body>
<svg width="${SHARE_SIZE.width}" height="${SHARE_SIZE.height}">${shapes.join('')}</svg>
<div class="site"><img src="${logo}" alt=""><span>Songtree</span></div>
<div class="words"><h1>${shareLines(track).map(line => `<span>${escapeHtml(line)}</span>`).join('')}</h1>
<div class="tags">${(track.creatorCreditTags ?? []).map(tag => `<span>${escapeHtml(tag)}</span>`).join('')}</div></div>
<img class="jacket" src="${picture}" alt="">
</body></html>`;
}

/** Runs in the page: the title as large as it fits, the tags right below it. */
async function fitTitle({ largest, smallest, tallest }) {
  const title = document.querySelector('h1');
  await document.fonts.load(`400 80px Quicksand`, title.textContent);
  await document.fonts.load(`400 80px "Zen Kaku Gothic New"`, title.textContent);
  const room = title.parentElement.clientWidth;
  const widest = () => Math.max(...[...title.children].map(line => line.getBoundingClientRect().width));
  let size = largest;
  const shrinkUntil = fits => {
    for (title.style.fontSize = `${size}px`; !fits() && size > smallest; size -= 1) title.style.fontSize = `${size - 1}px`;
  };
  shrinkUntil(() => widest() <= room);
  if (widest() > room) {
    // Too long for the lines it has: it breaks between phrases, and may be larger again.
    title.className = 'long';
    size = 60;
    shrinkUntil(() => title.offsetHeight <= tallest);
  }
  document.querySelector('.tags').style.top = `${title.offsetHeight / 2 + 12}px`;
  return size;
}

/** Runs in the page: the jacket as a small square WebP. */
async function scaleJacket({ picture, size }) {
  const image = new Image();
  image.src = picture;
  await image.decode();
  const scaled = await createImageBitmap(image, { resizeWidth: size, resizeHeight: size, resizeQuality: 'high' });
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  canvas.getContext('2d').drawImage(scaled, 0, 0);
  return canvas.toDataURL('image/webp', 0.84);
}

// The page area of the iPad in sources/share/ipad.jpg: the corners of its screen below the
// browser's bar, clockwise from the top left. The photo has an empty screen; the page of the
// site is laid into it, so the picture always shows the site as it looks now.
const PHOTO = { width: 1672, height: 941, top: 26 };
const SCREEN = [[568.03, 312.78], [1341.35, 267.97], [1461.16, 758.08], [632.78, 834.79]];
const PAGE = { width: 1024, height: 656 };

/** Runs in the page: photo × screenshot, bent to the corners, scaled down smoothly. */
async function drawHome({ photo, shot, corners, crop, out }) {
  const load = async url => {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  };
  const [ground, screen] = [await load(photo), await load(shot)];
  const [w, h] = [ground.naturalWidth, ground.naturalHeight];

  // The map from a point of the photo to a point of the screenshot (inverse homography).
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = corners;
  const [dx1, dx2, dx3] = [x1 - x2, x3 - x2, x0 - x1 + x2 - x3];
  const [dy1, dy2, dy3] = [y1 - y2, y3 - y2, y0 - y1 + y2 - y3];
  const det = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / det;
  const k = (dx1 * dy3 - dx3 * dy1) / det;
  const m = [x1 - x0 + g * x1, x3 - x0 + k * x3, x0, y1 - y0 + g * y1, y3 - y0 + k * y3, y0, g, k, 1];
  const inverse = [
    m[4] * m[8] - m[5] * m[7], m[2] * m[7] - m[1] * m[8], m[1] * m[5] - m[2] * m[4],
    m[5] * m[6] - m[3] * m[8], m[0] * m[8] - m[2] * m[6], m[2] * m[3] - m[0] * m[5],
    m[3] * m[7] - m[4] * m[6], m[1] * m[6] - m[0] * m[7], m[0] * m[4] - m[1] * m[3],
  ];

  const pixels = (image, width, height) => {
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, 0, 0, width, height);
    return { canvas, context, data: context.getImageData(0, 0, width, height) };
  };
  const base = pixels(ground, w, h);
  const [sw, sh] = [screen.naturalWidth, screen.naturalHeight];
  const page = pixels(screen, sw, sh).data.data;
  const target = base.data.data;

  // Every pixel of the photo inside the screen takes the mean of 4x4 samples of the page.
  const STEPS = 4;
  const [left, right] = [Math.floor(Math.min(x0, x3)), Math.ceil(Math.max(x1, x2))];
  const [top, bottom] = [Math.floor(Math.min(y0, y1)), Math.ceil(Math.max(y2, y3))];
  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) {
      const sum = [0, 0, 0];
      for (let a = 0; a < STEPS; a++) {
        for (let b = 0; b < STEPS; b++) {
          const [px, py] = [x + (b + 0.5) / STEPS, y + (a + 0.5) / STEPS];
          const z = inverse[6] * px + inverse[7] * py + inverse[8];
          const u = ((inverse[0] * px + inverse[1] * py + inverse[2]) / z) * sw;
          const v = ((inverse[3] * px + inverse[4] * py + inverse[5]) / z) * sh;
          const inside = u >= 0 && v >= 0 && u < sw && v < sh;
          const at = inside ? (Math.floor(v) * sw + Math.floor(u)) * 4 : -1;
          for (let c = 0; c < 3; c++) sum[c] += inside ? page[at + c] : 255;
        }
      }
      const at = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) target[at + c] *= sum[c] / (255 * STEPS * STEPS);
    }
  }
  base.context.putImageData(base.data, 0, 0);

  const scaled = await createImageBitmap(base.canvas, 0, crop.top, w, crop.height, {
    resizeWidth: out.width,
    resizeHeight: out.height,
    resizeQuality: 'high',
  });
  const canvas = document.createElement('canvas');
  Object.assign(canvas, out);
  canvas.getContext('2d').drawImage(scaled, 0, 0);
  return canvas.toDataURL('image/jpeg', 0.88);
}

const bytes = url => Buffer.from(url.split(',')[1], 'base64');

const wanted = [];
for (const row of rows) {
  if (row.kind !== 'song') continue;
  const { track } = row;
  const madeFrom = fingerprint(rows, track);
  const files = [sharePath(track.id), coverPath(track.id), track.jacketDisplayUrl].filter(Boolean);
  const there = await Promise.all(files.map(path => exists(`public/${path}`)));
  if (all || record[track.id] !== madeFrom || there.includes(false)) wanted.push({ track, madeFrom });
}

await mkdir(file('public/share/'), { recursive: true });
const browser = await launchBrowser();
try {
  const logo = dataUrl(await readFile(file('public/assets/logo.webp')), 'image/webp');
  const page = await browser.newPage({ viewport: SHARE_SIZE, deviceScaleFactor: 1 });
  for (const { track, madeFrom } of wanted) {
    const picture = dataUrl(await jacket(track), 'image/png');
    await page.setContent(songCard(track, picture, logo), { waitUntil: 'networkidle' });
    const size = await page.evaluate(fitTitle, { largest: 88, smallest: 44, tallest: 320 });
    await page.screenshot({ path: decodeURIComponent(file(`public/${sharePath(track.id)}`).pathname), type: 'jpeg', quality: 90 });
    const small = async size => bytes(await page.evaluate(scaleJacket, { picture, size }));
    await writeFile(file(`public/${coverPath(track.id)}`), await small(512));
    const display = track.jacketDisplayUrl && `public/${track.jacketDisplayUrl}`;
    if (display && !(await exists(display))) await writeFile(file(display), await small(320));
    record[track.id] = madeFrom;
    console.log(`${track.title}  (${size}px)`);
  }

  if (all || wanted.length || !(await exists(`public/${sharePath('songtree')}`))) {
    const target = join(await mkdtemp(join(tmpdir(), 'songtree-')), 'dist');
    await build({ target });
    const server = createSiteServer(target).listen(0, '127.0.0.1');
    await once(server, 'listening');
    const site = await browser.newPage({ viewport: PAGE, deviceScaleFactor: 2 });
    await site.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: 'networkidle' });
    // On white, because the picture is multiplied onto the lit screen of the photo.
    await site.addStyleTag({
      content: 'body{background:#fff!important}.site-header{background:none!important;backdrop-filter:none!important}html{scrollbar-gutter:auto!important}',
    });
    const shot = dataUrl(await site.screenshot(), 'image/png');
    const photo = dataUrl(await readFile(file('sources/share/ipad.jpg')), 'image/jpeg');
    const crop = { top: PHOTO.top, height: Math.round((PHOTO.width * SHARE_SIZE.height) / SHARE_SIZE.width) };
    const home = await page.evaluate(drawHome, { photo, shot, corners: SCREEN, crop, out: SHARE_SIZE });
    await writeFile(file(`public/${sharePath('songtree')}`), bytes(home));
    console.log('Songtree');
    server.close();
    server.closeAllConnections();
    await rm(dirname(target), { recursive: true });
  }
} finally {
  await browser.close();
}

const ids = new Set(tracks.map(track => track.id));
const kept = Object.entries(record).filter(([id]) => ids.has(id)).sort(([a], [b]) => a.localeCompare(b));
await writeFile(file(RECORD), `${JSON.stringify(Object.fromEntries(kept), null, 2)}\n`);
