// The mine is an N x N grid of tiles: 1 = open tunnel, 0 = solid rock.
export const N = 19;
export const LANTERNS = 6;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export const isOpen = (g, x, y) => x >= 0 && y >= 0 && x < N && y < N && g[y][x] === 1;

/** Steps from (sx, sy) to every tile; -1 where unreachable. */
export function distances(g, sx, sy) {
  const d = new Int16Array(N * N).fill(-1);
  if (!isOpen(g, sx, sy)) return d;
  const q = [[sx, sy]];
  d[sy * N + sx] = 0;
  for (let i = 0; i < q.length; i++) {
    const [x, y] = q[i];
    for (const [dx, dy] of DIRS) {
      const a = x + dx, b = y + dy;
      if (isOpen(g, a, b) && d[b * N + a] < 0) {
        d[b * N + a] = d[y * N + x] + 1;
        q.push([a, b]);
      }
    }
  }
  return d;
}

export function generateMine(rnd = Math.random) {
  const g = Array.from({ length: N }, () => new Uint8Array(N));
  const pick = (a) => a[Math.floor(rnd() * a.length)];

  // Carve a perfect maze with a depth-first walk.
  const stack = [[1, 1]];
  g[1][1] = 1;
  while (stack.length) {
    const [x, y] = stack[stack.length - 1];
    const next = DIRS.filter(([dx, dy]) => {
      const a = x + dx * 2, b = y + dy * 2;
      return a > 0 && b > 0 && a < N - 1 && b < N - 1 && !g[b][a];
    });
    if (!next.length) { stack.pop(); continue; }
    const [dx, dy] = pick(next);
    g[y + dy][x + dx] = 1;
    g[y + dy * 2][x + dx * 2] = 1;
    stack.push([x + dx * 2, y + dy * 2]);
  }

  // Knock through most dead ends, so there is nearly always a way to loop round him.
  for (let y = 1; y < N; y += 2) for (let x = 1; x < N; x += 2) {
    const exits = DIRS.filter(([dx, dy]) => isOpen(g, x + dx, y + dy));
    if (exits.length > 1 || rnd() > 0.75) continue;
    const walls = DIRS.filter(([dx, dy]) => {
      const a = x + dx * 2, b = y + dy * 2;
      return a > 0 && b > 0 && a < N - 1 && b < N - 1 && !isOpen(g, x + dx, y + dy);
    });
    if (walls.length) { const [dx, dy] = pick(walls); g[y + dy][x + dx] = 1; }
  }

  // Lift shaft in the south wall; the player starts in front of it, facing north.
  const start = { x: 9, y: N - 2 };
  const lift = { x: 9, y: N - 1 };
  g[start.y - 1][start.x] = 1;
  g[lift.y][lift.x] = 1;

  // Spread the lanterns: repeatedly take the best-separated of a few random tiles.
  const fromStart = distances(g, start.x, start.y);
  const tiles = [];
  for (let y = 1; y < N; y += 2) for (let x = 1; x < N; x += 2)
    if (fromStart[y * N + x] >= 5) tiles.push({ x, y });
  const lanterns = [];
  const fields = [];
  while (lanterns.length < LANTERNS) {
    let best = null, bestScore = -1;
    for (let i = 0; i < 14; i++) {
      const t = pick(tiles);
      const score = Math.min(fromStart[t.y * N + t.x], ...fields.map((f) => f[t.y * N + t.x]));
      if (score > bestScore) { best = t; bestScore = score; }
    }
    if (bestScore <= 0) continue;
    lanterns.push(best);
    fields.push(distances(g, best.x, best.y));
  }
  return { g, start, lift, lanterns };
}
