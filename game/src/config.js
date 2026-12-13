// Emberfall Tactics — all tunable numbers in one place.
// Map, terrain, classes, spawns, combat constants, star thresholds, shot seeds.
export const TILE = 64;
export const COLS = 12;
export const ROWS = 9;
export const BOARD_X = 16;
export const BOARD_Y = 64;
export const VIEW_W = 1280;
export const VIEW_H = 720;
export const PANEL_X = 800;
export const PANEL_W = 464;

// Terrain ids.
export const T = {
  PLAIN: 'plain',
  FOREST: 'forest',
  HIGHLAND: 'highland',
  RIVER: 'river',
  BRIDGE: 'bridge',
  WALL: 'wall',
};

// Move cost per terrain; Infinity means impassable.
export const TERRAIN = {
  [T.PLAIN]: { cost: 1, def: 0, dodge: 0, blocksSight: false, name: 'Plains' },
  [T.FOREST]: { cost: 2, def: 1, dodge: 12, blocksSight: false, name: 'Forest' },
  [T.HIGHLAND]: { cost: 2, def: 0, dodge: 6, blocksSight: false, name: 'Highland' },
  [T.RIVER]: { cost: Infinity, def: 0, dodge: 0, blocksSight: false, name: 'River' },
  [T.BRIDGE]: { cost: 1, def: 0, dodge: 0, blocksSight: false, name: 'Bridge' },
  [T.WALL]: { cost: Infinity, def: 0, dodge: 0, blocksSight: true, name: 'Ruined Wall' },
};

// Map rows, y = 0 is the top row. One letter per tile:
// . plain  F forest  H highland  ~ river  = bridge  # ruined wall
const MAP_ROWS = [
  '............',
  '..F....F....',
  '...HH....#..',
  '.~~=~~~~~~..',
  '............',
  '......F.....',
  '..HH....F...',
  '....#.......',
  '............',
];

export function buildTerrainGrid() {
  const grid = [];
  for (let y = 0; y < ROWS; y++) {
    const row = [];
    for (let x = 0; x < COLS; x++) {
      const ch = MAP_ROWS[y][x];
      row.push(
        ch === 'F' ? T.FOREST
        : ch === 'H' ? T.HIGHLAND
        : ch === '~' ? T.RIVER
        : ch === '=' ? T.BRIDGE
        : ch === '#' ? T.WALL
        : T.PLAIN,
      );
    }
    grid.push(row);
  }
  return grid;
}

// Bridge tile, the chokepoint over the river (used as an AI tie-breaker).
export const BRIDGE_TILE = { x: 3, y: 3 };

// Unit classes. shape: token silhouette; icon: white glyph drawn on the token.
export const CLASSES = {
  knight: {
    name: 'Knight', shape: 'square', icon: 'shield',
    hp: 26, move: 4, range: 1, atk: 8, def: 2, spd: 6,
    color: '#3b82f6',
    ability: { id: 'bulwark', name: 'Bulwark', cooldown: 3, desc: '+3 defense until your next turn.' },
  },
  archer: {
    name: 'Archer', shape: 'circle', icon: 'bow',
    hp: 17, move: 4, range: 3, atk: 7, def: 0, spd: 8,
    color: '#22c55e',
    ability: { id: 'doubleshot', name: 'Double Shot', cooldown: 3, desc: 'Attack the same foe twice.' },
  },
  mage: {
    name: 'Mage', shape: 'diamond', icon: 'flame',
    hp: 15, move: 3, range: 3, atk: 9, def: 0, spd: 7,
    color: '#a855f7',
    ability: { id: 'fireball', name: 'Fireball', cooldown: 3, desc: '5 fixed damage to a foe and its neighbours. Always hits.' },
  },
  cleric: {
    name: 'Cleric', shape: 'hex', icon: 'cross',
    hp: 17, move: 3, range: 2, atk: 5, def: 1, spd: 5,
    color: '#f59e0b',
    ability: { id: 'mend', name: 'Mend', cooldown: 2, desc: 'Heal an ally within 3 tiles for 9 HP.' },
  },
  raider: {
    name: 'Raider', shape: 'square', icon: 'axe',
    hp: 15, move: 4, range: 1, atk: 6, def: 1, spd: 6,
    color: '#ef4444',
    ability: null,
  },
  crossbow: {
    name: 'Crossbow', shape: 'circle', icon: 'bolts',
    hp: 13, move: 3, range: 3, atk: 6, def: 0, spd: 7,
    color: '#f97316',
    ability: null,
  },
  warlord: {
    name: 'Warlord', shape: 'octagon', icon: 'crown',
    hp: 32, move: 3, range: 1, atk: 9, def: 2, spd: 5,
    color: '#991b1b',
    ability: null,
  },
};

// Spawns: [classId, name, x, y]. y = 0 is the top row.
export const SPAWNS = [
  ['knight', 'Bram', 3, 7],
  ['archer', 'Lyra', 5, 8],
  ['mage', 'Ember', 7, 7],
  ['cleric', 'Mira', 9, 8],
  ['raider', 'Rusk', 2, 0],
  ['raider', 'Vex', 5, 1],
  ['raider', 'Durn', 9, 0],
  ['crossbow', 'Pell', 7, 0],
  ['warlord', 'Ghor', 5, 2],
];

// Combat constants.
export const COMBAT = {
  baseHit: 88,
  highlandAttackerHit: 8,
  highlandAttackerDamage: 1,
  minHit: 55,
  maxHit: 98,
  critChance: 0.12,
  critMult: 1.5,
  fireballDamage: 5,
  mendHeal: 9,
  mendRange: 3,
};

// Star thresholds for the victory screen.
export const STARS = { threeRounds: 8, twoRounds: 12 };

// Default battle seed; a ?seed= URL parameter overrides it.
export const DEFAULT_SEED = 20261213;

// Staged-shot seeds (see shots.json).
export const SHOT_SEEDS = { start: 1201, midfight: 1202, turnorder: 1203, victory: 1204 };
