// Units: creation, effective defense, skill readiness, per-round reset.
import { CLASSES, SPAWNS, TERRAIN } from './config.js';

let nextId = 1;

export function createUnit(classId, name, x, y, side) {
  const c = CLASSES[classId];
  const ability = c.ability
    ? { id: c.ability.id, name: c.ability.name, desc: c.ability.desc, cooldown: c.ability.cooldown, cooldownLeft: 0 }
    : null;
  return {
    id: nextId++,
    side,
    classId,
    name,
    x,
    y,
    hp: c.hp,
    maxHp: c.hp,
    move: c.move,
    range: c.range,
    atk: c.atk,
    def: c.def,
    spd: c.spd,
    ability,
    // Per-turn state.
    acted: false,
    moved: false,
    bulwark: false,
    alive: true,
  };
}

export function createArmy() {
  nextId = 1;
  const units = [];
  for (const [classId, name, x, y] of SPAWNS) {
    const side = classId === 'raider' || classId === 'crossbow' || classId === 'warlord' ? 'enemy' : 'player';
    units.push(createUnit(classId, name, x, y, side));
  }
  return units;
}

// Defense counting terrain (+1 in forest) and Bulwark (+3 while active).
export function effectiveDefense(unit, grid) {
  const terrain = grid[unit.y][unit.x];
  let d = unit.def + TERRAIN[terrain].def;
  if (unit.bulwark) d += 3;
  return d;
}

export function abilityReady(unit) {
  return unit.ability !== null && unit.ability.cooldownLeft <= 0;
}

// Start-of-round reset for one unit: fresh action, Bulwark wears off,
// skill cooldowns tick down by one.
export function resetUnitForRound(unit) {
  unit.acted = false;
  unit.moved = false;
  unit.bulwark = false;
  if (unit.ability && unit.ability.cooldownLeft > 0) unit.ability.cooldownLeft -= 1;
}

// Turn order: speed descending; ties go to the player side, then lower id.
export function sortTurnOrder(units) {
  return [...units]
    .filter((u) => u.alive)
    .sort((a, b) => {
      if (b.spd !== a.spd) return b.spd - a.spd;
      if (a.side !== b.side) return a.side === 'player' ? -1 : 1;
      return a.id - b.id;
    });
}
