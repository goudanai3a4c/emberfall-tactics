// Seeded randomness (mulberry32) and small helpers.
// Every random draw in a battle comes from one of these, so a fixed seed
// always replays the same fight.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A tiny RNG object: next() in [0, 1), chance(p) for a probability,
// pick(list) for one element, int(n) for 0..n-1.
export function makeRng(seed) {
  const next = mulberry32(seed);
  return {
    next,
    chance(p) { return next() < p; },
    int(n) { return Math.floor(next() * n); },
    pick(list) { return list[Math.floor(next() * list.length)]; },
  };
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function manhattan(ax, ay, bx, by) {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

// Tile key for Maps/Sets: k = x + y * COLS.
export function tileKey(x, y, cols = 12) {
  return x + y * cols;
}
export function keyX(k, cols = 12) {
  return k % cols;
}
export function keyY(k, cols = 12) {
  return Math.floor(k / cols);
}
