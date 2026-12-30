// Local preview: builds the site, serves dist/, and builds again when a source changes.
//   npm start            http://localhost:3000
//   PORT=8080 npm start
// The server listens on every address of the machine so that a phone on the same
// network, or a remote preview, can open it.
import { spawn } from 'node:child_process';
import { createReadStream, watch } from 'node:fs';
import { stat } from 'node:fs/promises';
import http from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { site } from './lib/head.mjs';

const projectRoot = fileURLToPath(new URL('../', import.meta.url));
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
};

// On GitHub Pages the site lives in a folder. Here both / and that folder work.
const FOLDER = new URL(site.url).pathname.slice(0, -1);

/** An HTTP server for the built site that behaves like GitHub Pages where it matters. */
export function createSiteServer(root = resolve(projectRoot, 'dist')) {
  const send = (request, response, status, headers, path, range) => {
    response.writeHead(status, headers);
    if (request.method === 'HEAD') response.end();
    else createReadStream(path, range).on('error', () => response.destroy()).pipe(response); // e.g. rebuilt just now
  };

  return http.createServer(async (request, response) => {
    try {
      const url = new URL(request.url, 'http://localhost');
      let pathname = decodeURIComponent(url.pathname);
      if (pathname === FOLDER || pathname.startsWith(`${FOLDER}/`)) pathname = pathname.slice(FOLDER.length);
      const path = resolve(root, `.${pathname}`);
      if (path !== root && !path.startsWith(root + sep)) {
        response.writeHead(403).end();
        return;
      }
      let info = await stat(path);
      if (info.isDirectory() && !pathname.endsWith('/')) {
        response.writeHead(301, { Location: `${url.pathname}/${url.search}` }).end();
        return;
      }
      const file = info.isDirectory() ? resolve(path, 'index.html') : path;
      if (info.isDirectory()) info = await stat(file);

      const headers = {
        'Content-Type': types[extname(file)] || 'application/octet-stream',
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'no-cache',
      };
      // Seeking in a song asks for a part of the file, as it does on the real site.
      const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.range ?? '');
      if (range && (range[1] || range[2])) {
        const start = range[1] ? Number(range[1]) : Math.max(0, info.size - Number(range[2]));
        const end = range[1] && range[2] ? Math.min(Number(range[2]), info.size - 1) : info.size - 1;
        if (start > end || start >= info.size) {
          response.writeHead(416, { 'Content-Range': `bytes */${info.size}` }).end();
          return;
        }
        headers['Content-Range'] = `bytes ${start}-${end}/${info.size}`;
        send(request, response, 206, { ...headers, 'Content-Length': end - start + 1 }, file, { start, end });
        return;
      }
      send(request, response, 200, { ...headers, 'Content-Length': info.size }, file);
    } catch {
      const missing = resolve(root, '404.html');
      const info = await stat(missing).catch(() => null);
      if (info) send(request, response, 404, { 'Content-Type': types['.html'], 'Content-Length': info.size }, missing);
      else response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not found');
    }
  });
}

/** Builds in a process of its own, so that a change to the build scripts counts as well. */
function rebuild(reason) {
  if (reason) console.log(`Changed: ${reason}`);
  const script = fileURLToPath(new URL('build.mjs', import.meta.url));
  return new Promise(resolve => {
    spawn(process.execPath, [script], { stdio: 'inherit' }).on('close', resolve);
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await rebuild();
  let timer;
  let building = Promise.resolve();
  for (const dir of ['src', 'content', 'data', 'public', 'scripts']) {
    watch(resolve(projectRoot, dir), { recursive: true }, (event, file) => {
      clearTimeout(timer);
      timer = setTimeout(() => (building = building.then(() => rebuild(`${dir}/${file}`))), 120);
    });
  }
  const port = Number(process.env.PORT) || 3000;
  createSiteServer().listen(port, '0.0.0.0', () => console.log(`Songtree: http://localhost:${port}`));
}
