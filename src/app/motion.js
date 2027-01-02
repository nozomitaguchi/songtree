// Short entrances and exits. Nothing here is needed to use the site: when the visitor
// asks for less motion, every call finishes at once and the page simply changes.

const reduced = matchMedia('(prefers-reduced-motion: reduce)');

export const EASE_OUT = 'cubic-bezier(0.22, 1, 0.36, 1)';
export const EASE_IN = 'cubic-bezier(0.5, 0, 0.75, 0)';

const running = new WeakMap();

/** Whether something `run` started on the element is still on its way. */
export const moving = element => running.has(element);

/** Ends whatever `run` started on the element and removes its effect. */
export function stop(element) {
  running.get(element)?.cancel();
  running.delete(element);
}

/**
 * Notes where the elements stand, and ends what `run` started on them. Once they have been
 * given a new place, the function it returns lets each be seen moving there from the old one.
 */
export function moveFrom(elements) {
  const places = () => elements.map(element => element.getBoundingClientRect().top);
  const before = places();
  elements.forEach(stop);
  return ({ duration, easing }) => {
    const ways = places().map((after, index) => before[index] - after);
    for (const [index, way] of ways.entries()) {
      if (Math.abs(way) < 1) continue;
      run(elements[index], [{ transform: `translateY(${way}px)` }, { transform: 'none' }], { duration, easing });
    }
  };
}

/**
 * Animates the element and resolves when the animation is over. An exit keeps its last
 * frame (`hold`) so the element does not flash back before the caller hides it; the
 * caller then calls `stop`.
 */
export function run(element, keyframes, { duration, easing = EASE_OUT, hold = false }) {
  stop(element);
  if (reduced.matches || typeof element.animate !== 'function') return Promise.resolve();
  const animation = element.animate(keyframes, { duration, easing, fill: hold ? 'forwards' : 'none' });
  running.set(element, animation);
  return animation.finished.then(
    () => {
      if (!hold && running.get(element) === animation) running.delete(element);
    },
    () => {},
  );
}
