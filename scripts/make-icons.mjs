// Draws the icons of the site. Run it when the drawing below changes:
//
//   node scripts/make-icons.mjs
//
// The icon is the tree of the page: the trunk on the left, felice and patalp leaving it
// upwards, a dot where a song is. At 16 to 32 pixels three lanes turn into a blur, so the
// small icons show the trunk and one branch, bolder and a little darker.
//
// It writes (all in public/assets/)      for
//   favicon.ico   16, 32 and 48          browser tabs
//   favicon.svg   the small drawing      sharper tabs, where SVG is understood
//   favicon-96.png                       search results, bookmarks
//   apple-touch-icon.png                 the iPhone and iPad home screen (iOS rounds it)
//   icon-192.png, icon-512.png           the Android home screen (site.webmanifest)
//   icon-maskable-512.png                the same, where Android cuts its own shape
//
// Needs Playwright and Chrome, see scripts/lib/browser.mjs.
import { writeFile } from 'node:fs/promises';
import { launchBrowser } from './lib/browser.mjs';

const assets = new URL('../public/assets/', import.meta.url);
const GROUND = '#f4f0e7'; // --bg in src/styles.css

const dot = (x, y, r, fill) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;

/** The trunk and both branches, in the colours of the page. */
function tree() {
  const [main, felice, patalp] = ['#6d8173', '#7d6f5e', '#65717d'];
  return [
    '<g fill="none" stroke-width="4">',
    `<path d="M15 51C15 38 49 42 49 26V18" stroke="${patalp}"/>`,
    `<path d="M15 42C15 33 32 41 32 31V27" stroke="${felice}"/>`,
    `<path d="M15 51V13" stroke="${main}"/>`,
    '</g>',
    dot(15, 13, 6, main),
    dot(15, 51, 6, main),
    dot(32, 27, 6, felice),
    dot(49, 18, 6, patalp),
  ].join('');
}

/** The trunk and one branch. The trunk falls on whole pixels at 16 and 32. */
function smallTree() {
  const [main, branch] = ['#5d7363', '#546475'];
  return [
    '<g fill="none" stroke-width="8">',
    `<path d="M20 50C20 34 44 42 44 20" stroke="${branch}"/>`,
    `<path d="M20 50V14" stroke="${main}"/>`,
    '</g>',
    dot(20, 14, 10, main),
    dot(20, 50, 10, main),
    dot(44, 20, 10, branch),
  ].join('');
}

/** `corner` rounds the ground; `scale` makes the drawing smaller around the middle. */
function icon(drawing, { corner = 0, scale = 1 } = {}) {
  const inner = scale === 1 ? drawing : `<g transform="translate(32 32) scale(${scale}) translate(-32 -32)">${drawing}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64"${corner ? ` rx="${corner}"` : ''} fill="${GROUND}"/>${inner}</svg>`;
}

/** An .ico file that holds PNG pictures, which every current browser reads. */
function packIco(pictures) {
  const header = Buffer.alloc(6 + 16 * pictures.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pictures.length, 4);
  let offset = header.length;
  pictures.forEach(({ size, png }, index) => {
    const entry = 6 + 16 * index;
    header.writeUInt8(size, entry);
    header.writeUInt8(size, entry + 1);
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(png.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += png.length;
  });
  return Buffer.concat([header, ...pictures.map(({ png }) => png)]);
}

const browser = await launchBrowser();
const page = await browser.newPage();

async function png(svg, size) {
  const url = await page.evaluate(
    async ({ svg, size }) => {
      const image = new Image();
      image.src = `data:image/svg+xml,${encodeURIComponent(svg)}`;
      image.width = image.height = size;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      canvas.getContext('2d').drawImage(image, 0, 0, size, size);
      return canvas.toDataURL('image/png');
    },
    { svg, size },
  );
  return Buffer.from(url.split(',')[1], 'base64');
}

const tab = icon(smallTree(), { corner: 14 });
const tile = icon(tree(), { corner: 14 });
const plain = icon(tree(), { scale: 0.92 });
const files = {
  'favicon.svg': `${tab}\n`,
  'favicon.ico': packIco([
    { size: 16, png: await png(tab, 16) },
    { size: 32, png: await png(tab, 32) },
    { size: 48, png: await png(tile, 48) },
  ]),
  'favicon-96.png': await png(tile, 96),
  'apple-touch-icon.png': await png(plain, 180),
  'icon-192.png': await png(tile, 192),
  'icon-512.png': await png(tile, 512),
  // Whatever shape Android cuts, the circle of 80% in the middle is kept.
  'icon-maskable-512.png': await png(icon(tree(), { scale: 0.74 }), 512),
};
await browser.close();

for (const [name, content] of Object.entries(files)) await writeFile(new URL(name, assets), content);
console.log(`Wrote ${Object.keys(files).join(', ')}`);
