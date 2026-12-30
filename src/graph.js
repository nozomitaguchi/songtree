// The lines of the tree: the trunk, one lane per branch, and the curve where a branch
// leaves the trunk. The rows and their dots are plain HTML; this only draws what
// connects them, from where the browser actually placed each row.
//
// The build puts this file inline, right after the list, so the lines are part of the
// first paint. It must stay free of imports.

/**
 * @param rows   every row from top (newest) to bottom (oldest): { branch, y }
 * @param laneX  x of each branch's lane: { main, rock, felice, patalp }
 * @returns      [{ branch, d }], each path running from its oldest point upward
 */
export function graphPaths(rows, laneX) {
  const paths = [];
  const branches = [];
  let top = null;
  let bottom = null;
  for (const row of rows) {
    if (row.branch === 'main') {
      if (top === null) top = row.y;
      bottom = row.y;
    } else if (!branches.includes(row.branch)) {
      branches.push(row.branch);
    }
  }
  if (top !== null) paths.push({ branch: 'main', d: `M${laneX.main} ${bottom}V${top}` });

  for (const branch of branches) {
    let newest = -1;
    let oldest = -1;
    for (let i = 0; i < rows.length; i++) {
      if (rows[i].branch !== branch) continue;
      if (newest < 0) newest = i;
      oldest = i;
    }
    // A branch leaves the trunk at the first main row older than its own oldest row.
    let origin = null;
    for (let i = oldest + 1; i < rows.length && !origin; i++) {
      if (rows[i].branch === 'main') origin = rows[i];
    }
    if (!origin) continue;
    const x = laneX[branch];
    const first = rows[oldest].y;
    const bend = origin.y - Math.min(30, (origin.y - first) / 2);
    paths.push({
      branch,
      d: `M${laneX.main} ${origin.y}C${laneX.main} ${bend} ${x} ${bend} ${x} ${first}V${rows[newest].y}`,
    });
  }
  return paths;
}

/** Draws the lines now, and again whenever the rows move. */
export function mountGraph() {
  const tree = document.getElementById('tree');
  const svg = document.getElementById('graph');
  const list = document.getElementById('history-list');
  if (!tree || !svg || !list) return;
  let frame = 0;
  let drawn = '';

  function draw() {
    frame = 0;
    const style = getComputedStyle(tree);
    const laneX = {};
    const rows = [];
    for (const row of list.children) {
      const branch = row.dataset.branch;
      const anchor = row.firstElementChild;
      if (!(branch in laneX)) laneX[branch] = parseFloat(style.getPropertyValue(`--lane-${branch}`));
      rows.push({ branch, y: row.offsetTop + anchor.offsetTop + anchor.offsetHeight / 2 });
    }
    const paths = graphPaths(rows, laneX);
    const signature = paths.map(path => path.d).join('|');
    if (signature === drawn) return;
    drawn = signature;
    svg.replaceChildren(
      ...paths.map(({ branch, d }) => {
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', d);
        path.setAttribute('class', 'graph-line');
        path.setAttribute('data-branch', branch);
        return path;
      }),
    );
  }

  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(draw);
  };
  draw();
  if (typeof ResizeObserver === 'function') new ResizeObserver(schedule).observe(tree);
  addEventListener('resize', schedule);
}
