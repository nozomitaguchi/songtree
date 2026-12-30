// Starts Chrome for the scripts that draw pictures (make-icons.mjs, make-share-images.mjs).
// Building, checking and serving the site need no browser.
//
// Playwright is not a dependency of this project. It is looked for in the folder named by
// PLAYWRIGHT_FROM and in this project; Chrome in CHROME_PATH and the usual places.
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));

function loadPlaywright() {
  const places = [process.env.PLAYWRIGHT_FROM, root].filter(Boolean);
  for (const place of places) {
    try {
      return createRequire(join(place, 'package.json'))('playwright');
    } catch {
      // Not there: try the next place.
    }
  }
  throw new Error(
    `Playwright was not found in ${places.join(' or ')}. Set PLAYWRIGHT_FROM to a folder that has it installed.`,
  );
}

const chromePath = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].find(path => path && existsSync(path));

export function launchBrowser() {
  const { chromium } = loadPlaywright();
  return chromium.launch({ executablePath: chromePath, headless: true });
}
