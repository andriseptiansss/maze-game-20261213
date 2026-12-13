// Maze generation and pathfinding. Cells carry four wall flags; generation is
// a recursive-backtracker walk, then a few walls are braided away so loops
// exist and a wrong turn is a detour, not always a dead stop.
import { shuffle } from "./random.js";

export const DIRS = {
  up: { dx: 0, dy: -1, wall: "n", opposite: "s" },
  down: { dx: 0, dy: 1, wall: "s", opposite: "n" },
  left: { dx: -1, dy: 0, wall: "w", opposite: "e" },
  right: { dx: 1, dy: 0, wall: "e", opposite: "w" },
};

export function cellAt(maze, x, y) {
  if (x < 0 || y < 0 || x >= maze.cols || y >= maze.rows) return null;
  return maze.cells[y * maze.cols + x];
}

export function generateMaze(rng, cols, rows, braid) {
  const cells = [];
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++)
      cells.push({ x, y, walls: { n: true, e: true, s: true, w: true }, seen: false });
  const maze = { cols, rows, cells };
  const stack = [cells[0]];
  cells[0].seen = true;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = [];
    for (const dir of Object.values(DIRS)) {
      const next = cellAt(maze, cur.x + dir.dx, cur.y + dir.dy);
      if (next && !next.seen) options.push([dir, next]);
    }
    if (!options.length) { stack.pop(); continue; }
    const [dir, next] = options[Math.floor(rng() * options.length)];
    cur.walls[dir.wall] = false;
    next.walls[dir.opposite] = false;
    next.seen = true;
    stack.push(next);
  }
  // Braid: knock through a share of remaining inner walls to make loops.
  for (const cell of cells) {
    for (const name of ["e", "s"]) {
      const dir = name === "e" ? DIRS.right : DIRS.down;
      const next = cellAt(maze, cell.x + dir.dx, cell.y + dir.dy);
      if (next && cell.walls[name] && rng() < braid) {
        cell.walls[name] = false;
        next.walls[dir.opposite] = false;
      }
    }
    cell.seen = false;
  }
  return maze;
}

export function neighbours(maze, x, y) {
  const cell = cellAt(maze, x, y);
  const out = [];
  for (const [name, dir] of Object.entries(DIRS)) {
    if (!cell.walls[dir.wall]) out.push({ name, x: x + dir.dx, y: y + dir.dy });
  }
  return out;
}

// Breadth-first shortest path as a list of cells, start excluded, goal
// included. `blocked` holds cell keys the route must not pass through —
// the barred exit gate, when the goal lies beyond it.
export function findPath(maze, sx, sy, gx, gy, blocked = null) {
  if (sx === gx && sy === gy) return [];
  const key = (x, y) => y * maze.cols + x;
  const prev = new Map([[key(sx, sy), null]]);
  const queue = [{ x: sx, y: sy }];
  while (queue.length) {
    const cur = queue.shift();
    for (const next of neighbours(maze, cur.x, cur.y)) {
      if (prev.has(key(next.x, next.y))) continue;
      if (blocked && blocked.has(key(next.x, next.y)) && !(next.x === gx && next.y === gy)) continue;
      prev.set(key(next.x, next.y), cur);
      if (next.x === gx && next.y === gy) {
        const path = [];
        let node = next;
        while (node && !(node.x === sx && node.y === sy)) {
          path.unshift({ x: node.x, y: node.y });
          node = prev.get(key(node.x, node.y));
        }
        return path;
      }
      queue.push(next);
    }
  }
  return null;
}

export function distanceMap(maze, sx, sy, blocked = null) {
  const dist = new Map([[sy * maze.cols + sx, 0]]);
  const queue = [{ x: sx, y: sy }];
  while (queue.length) {
    const cur = queue.shift();
    const d = dist.get(cur.y * maze.cols + cur.x);
    for (const next of neighbours(maze, cur.x, cur.y)) {
      const k = next.y * maze.cols + next.x;
      if (blocked && blocked.has(k)) continue;
      if (!dist.has(k)) { dist.set(k, d + 1); queue.push(next); }
    }
  }
  return dist;
}

// Scatter pickups on far-apart cells: greedy max-min distance from the start
// and from each other, so embers pull the player across the whole maze.
export function scatterFar(rng, maze, count, fromX, fromY, banned, blocked = null) {
  const dist = distanceMap(maze, fromX, fromY, blocked);
  const candidates = maze.cells
    .filter((c) => !banned.has(c.y * maze.cols + c.x) && (dist.get(c.y * maze.cols + c.x) ?? 0) > 4)
    .map((c) => ({ x: c.x, y: c.y }));
  shuffle(rng, candidates);
  const chosen = [];
  while (chosen.length < count && candidates.length) {
    let best = null, bestScore = -1;
    for (const c of candidates) {
      let score = dist.get(c.y * maze.cols + c.x);
      for (const other of chosen)
        score = Math.min(score, Math.abs(c.x - other.x) + Math.abs(c.y - other.y) * 2);
      if (score > bestScore) { bestScore = score; best = c; }
    }
    chosen.push(best);
    candidates.splice(candidates.indexOf(best), 1);
  }
  return chosen;
}
