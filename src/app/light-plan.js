// Which line of the lyrics is lit at which moment of the song. Nothing here touches the page.

const EARLY = 0.2; // a line lights up just before the voice sets in, never after it
const PAUSE = 5; // over a shorter pause than this the light waits for the next line ...
const LINGER = 1; // ... before a longer one it goes out, this long after the voice

/** "16.23-21.36 23-27.1" → [[16.23, 21.36], [23, 27.1]], the way the build writes it onto a line. */
export const readTimes = text => text.split(' ').map(span => span.split('-').map(Number));

/**
 * When which line is lit: [{ line, from, to }] in the order of the song, never two at once.
 * @param sung  every time a line is heard, in seconds: [{ line, from, to }]
 */
export function lightPlan(sung) {
  const inOrder = [...sung].sort((a, b) => a.from - b.from);
  return inOrder.map(({ line, from, to }, index) => {
    const next = inOrder[index + 1]?.from ?? Infinity;
    return { line, from: from - EARLY, to: next - to < PAUSE ? next - EARLY : to + LINGER };
  });
}

/** What is lit at `time` (an entry of the plan, or null), and the moment when that changes. */
export function lightAt(plan, time) {
  const next = plan.findIndex(entry => entry.from > time);
  const last = plan[(next < 0 ? plan.length : next) - 1];
  if (last && time < last.to) return { lit: last, until: last.to };
  return { lit: null, until: next < 0 ? Infinity : plan[next].from };
}
