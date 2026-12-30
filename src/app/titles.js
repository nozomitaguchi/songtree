// How a page is named in the tab, in search results and in link previews. The build
// writes these into the pages; the router uses the same words when the address changes.

export const SITE_NAME = 'Songtree';
export const HOME_TITLE = 'Songtree｜nozomitaguchiの曲の年表';

export const songTitle = title => `${title}｜${SITE_NAME}`;
