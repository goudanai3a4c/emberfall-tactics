// Combat: hit chance, damage, attack legality, previews and resolution.
import { COMBAT, TERRAIN, T } from './config.js';
import { clamp, manhattan } from './random.js';
import { hasLineOfSight } from './map.js';
import { effectiveDefense } from './units.js';

export function terrainOf(grid, unit) {
  return grid[unit.y][unit.x];
}

// Hit chance: 88% base, +8% when the attacker stands on highland,
// -12% when the target hides in a forest, -6% when the target is on
// highland. Clamped to 55–98%.
export function hitChance(grid, attacker, target) {
  let hit = COMBAT.baseHit;
  if (terrainOf(grid, attacker) === T.HIGHLAND) hit += COMBAT.highlandAttackerHit;
  const targetTerrain = terrainOf(grid, target);
  if (targetTerrain === T.FOREST) hit -= TERRAIN[T.FOREST].dodge;
  if (targetTerrain === T.HIGHLAND) hit -= TERRAIN[T.HIGHLAND].dodge;
  return clamp(hit, COMBAT.minHit, COMBAT.maxHit);
}

// Base damage before the hit roll: attack minus effective defense,
// +1 when the attacker stands on highland, at least 1.
export function baseDamage(grid, attacker, target) {
  let dmg = attacker.atk - effectiveDefense(target, grid);
  if (terrainOf(grid, attacker) === T.HIGHLAND) dmg += COMBAT.highlandAttackerDamage;
  return Math.max(1, dmg);
}

// A normal attack is legal when the target is alive, in range, and — for
// ranged weapons — visible (no ruined wall on the line between them).
export function canAttack(grid, attacker, target) {
  if (!attacker.alive || !target.alive) return false;
  if (attacker.side === target.side) return false;
  if (attacker.acted) return false;
  const dist = manhattan(attacker.x, attacker.y, target.x, target.y);
  if (dist > attacker.range || dist < 1) return false;
  if (attacker.range > 1 && !hasLineOfSight(grid, attacker.x, attacker.y, target.x, target.y)) return false;
  return true;
}

// What the side panel shows when the player hovers a foe.
export function attackPreview(grid, attacker, target) {
  const hit = hitChance(grid, attacker, target);
  const dmg = baseDamage(grid, attacker, target);
  const crit = Math.round(dmg * COMBAT.critMult);
  return { hit, dmg, crit, kills: crit >= target.hp, hitsToKill: Math.ceil(target.hp / dmg) };
}

// Resolve one attack. Returns { hit, crit, damage } and mutates the target.
// Rolls come from the game's seeded RNG, so a fixed seed replays the fight.
export function resolveAttack(grid, rng, attacker, target) {
  const hit = hitChance(grid, attacker, target);
  if (!rng.chance(hit / 100)) {
    return { hit: false, crit: false, damage: 0 };
  }
  const crit = rng.chance(COMBAT.critChance);
  const dmg = crit
    ? Math.round(baseDamage(grid, attacker, target) * COMBAT.critMult)
    : baseDamage(grid, attacker, target);
  target.hp = Math.max(0, target.hp - dmg);
  if (target.hp === 0) target.alive = false;
  return { hit: true, crit, damage: dmg };
}

// Fireball: the target and every enemy orthogonally adjacent to it each
// take 5 fixed damage. Always hits. Returns the list of struck units.
export function resolveFireball(grid, mage, target, enemies) {
  const struck = [];
  const hitTiles = [[target.x, target.y], [target.x + 1, target.y], [target.x - 1, target.y], [target.x, target.y + 1], [target.x, target.y - 1]];
  for (const foe of enemies) {
    if (!foe.alive) continue;
    if (hitTiles.some(([x, y]) => foe.x === x && foe.y === y)) {
      foe.hp = Math.max(0, foe.hp - COMBAT.fireballDamage);
      if (foe.hp === 0) foe.alive = false;
      struck.push(foe);
    }
  }
  return struck;
}

// Mend: heal an ally for 9 HP, capped at the ally's maximum.
export function resolveMend(cleric, ally) {
  const healed = Math.min(COMBAT.mendHeal, ally.maxHp - ally.hp);
  ally.hp += healed;
  return healed;
}
