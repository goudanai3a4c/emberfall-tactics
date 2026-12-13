// Map queries: terrain, Dijkstra movement range, cheapest path,
// Manhattan distance, Bresenham line of sight, tiles in weapon range.
import { COLS, ROWS, TERRAIN, T } from './config.js';
import { manhattan, tileKey, keyX, keyY } from './random.js';

export function inBounds(x, y) {
  return x >= 0 && x < COLS && y >= 0 && y < ROWS;
}

export function terrainAt(grid, x, y) {
  return inBounds(x, y) ? grid[y][x] : null;
}

export function moveCost(grid, x, y) {
  const t = terrainAt(grid, x, y);
  return t === null ? Infinity : TERRAIN[t].cost;
}

export function blocksSight(grid, x, y) {
  const t = terrainAt(grid, x, y);
  return t !== null && TERRAIN[t].blocksSight;
}

// Dijkstra movement range from (sx, sy) with `move` points of movement.
// `blocked(x, y)` marks tiles a unit may not step on (other units).
// Returns a Map tileKey -> cheapest cost. The start tile is not included.
export function moveRange(grid, sx, sy, move, blocked) {
  const dist = new Map();
  const start = tileKey(sx, sy, COLS);
  dist.set(start, 0);
  // Tiny priority queue: plain array, fine for a 12x9 board.
  const queue = [[0, start]];
  while (queue.length > 0) {
    let best = 0;
    for (let i = 1; i < queue.length; i++) {
      if (queue[i][0] < queue[best][0]) best = i;
    }
    const [cost, k] = queue.splice(best, 1)[0];
    if (cost > dist.get(k)) continue;
    const x = keyX(k, COLS);
    const y = keyY(k, COLS);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (!inBounds(nx, ny)) continue;
      const c = moveCost(grid, nx, ny);
      if (!Number.isFinite(c)) continue;
      if (blocked && blocked(nx, ny)) continue;
      const nk = tileKey(nx, ny, COLS);
      const nc = cost + c;
      if (nc > move) continue;
      if (!dist.has(nk) || nc < dist.get(nk)) {
        dist.set(nk, nc);
        queue.push([nc, nk]);
      }
    }
  }
  dist.delete(start);
  return dist;
}

// Cheapest path from (sx, sy) to (tx, ty) following terrain costs.
// Returns an array of [x, y] steps (start excluded, destination included),
// or null when unreachable. Occupied tiles are blocked, as in moveRange.
export function cheapestPath(grid, sx, sy, tx, ty, move, blocked) {
  if (sx === tx && sy === ty) return [];
  const dist = new Map();
  const prev = new Map();
  const start = tileKey(sx, sy, COLS);
  const goal = tileKey(tx, ty, COLS);
  dist.set(start, 0);
  const queue = [[0, start]];
  while (queue.length > 0) {
    let best = 0;
    for (let i = 1; i < queue.length; i++) {
      if (queue[i][0] < queue[best][0]) best = i;
    }
    const [cost, k] = queue.splice(best, 1)[0];
    if (cost > dist.get(k)) continue;
    if (k === goal) break;
    const x = keyX(k, COLS);
    const y = keyY(k, COLS);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (!inBounds(nx, ny)) continue;
      const c = moveCost(grid, nx, ny);
      if (!Number.isFinite(c)) continue;
      if (blocked && blocked(nx, ny)) continue;
      const nk = tileKey(nx, ny, COLS);
      const nc = cost + c;
      if (!dist.has(nk) || nc < dist.get(nk)) {
        dist.set(nk, nc);
        prev.set(nk, k);
        queue.push([nc, nk]);
      }
    }
  }
  if (!dist.has(goal) || dist.get(goal) > move) return null;
  const path = [];
  let k = goal;
  while (k !== start) {
    path.unshift([keyX(k, COLS), keyY(k, COLS)]);
    k = prev.get(k);
  }
  return path;
}

// Bresenham line of sight between two tiles. A ruined wall on any tile
// strictly between the two endpoints blocks the shot; other terrain does not.
export function hasLineOfSight(grid, ax, ay, bx, by) {
  let x0 = ax;
  let y0 = ay;
  const dx = Math.abs(bx - ax);
  const dy = -Math.abs(by - ay);
  const sx = ax < bx ? 1 : -1;
  const sy = ay < by ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    const isEndpoint = (x0 === ax && y0 === ay) || (x0 === bx && y0 === by);
    if (!isEndpoint && blocksSight(grid, x0, y0)) return false;
    if (x0 === bx && y0 === by) return true;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x0 += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y0 += sy;
    }
  }
}

// Tiles within `range` of (x, y) by Manhattan distance, in bounds.
export function tilesInRange(x, y, range) {
  const out = [];
  for (let ty = Math.max(0, y - range); ty <= Math.min(ROWS - 1, y + range); ty++) {
    for (let tx = Math.max(0, x - range); tx <= Math.min(COLS - 1, x + range); tx++) {
      if (manhattan(x, y, tx, ty) <= range) out.push([tx, ty]);
    }
  }
  return out;
}
