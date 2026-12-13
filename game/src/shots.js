// Staged screenshots and the greedy auto-player.
// Every staged shot drives the game through its own public methods —
// select / move / attack / useAbility / endPlayerPhase / runEnemyPhaseSync —
// never by editing state directly, so each picture is a real position the
// game itself reached. Targets are found adaptively (the horde's exact
// squares depend on the seed and on the Wardens' own moves), never hard-coded.
import { abilityReady } from './units.js';
import { hasLineOfSight } from './map.js';

function byName(game, name) {
  return game.units.find((u) => u.name === name);
}

function nearestFoe(game, unit) {
  let best = null;
  let bestD = Infinity;
  for (const f of game.alive('enemy')) {
    const d = Math.abs(unit.x - f.x) + Math.abs(unit.y - f.y);
    if (d < bestD) {
      bestD = d;
      best = f;
    }
  }
  return best;
}

// The reachable tile that best closes on `foe`: prefer a tile from which a
// foe can be attacked right away (weakest such foe first), otherwise the
// tile closest to the foe. Ties break on the lowest tile key: deterministic.
function stepTowardAttack(game, unit, foe) {
  const reach = game.moveRangeFor(unit);
  let best = null;
  let bestScore = null;
  for (const [k] of reach) {
    const x = k % 12;
    const y = Math.floor(k / 12);
    const moved = { ...unit, x, y };
    const hittable = game.alive('enemy')
      .filter((f) => {
        const d = Math.abs(x - f.x) + Math.abs(y - f.y);
        if (d > unit.range || d < 1) return false;
        if (unit.range > 1 && !hasLineOfSight(game.grid, x, y, f.x, f.y)) return false;
        return true;
      })
      .sort((a, b) => a.hp - b.hp)[0];
    const dist = Math.abs(x - foe.x) + Math.abs(y - foe.y);
    const score = hittable ? [0, hittable.hp, dist, k] : [1, 0, dist, k];
    if (bestScore === null
      || score[0] < bestScore[0]
      || (score[0] === bestScore[0] && score[1] < bestScore[1])
      || (score[0] === bestScore[0] && score[1] === bestScore[1] && score[2] < bestScore[2])
      || (score[0] === bestScore[0] && score[1] === bestScore[1] && score[2] === bestScore[2] && score[3] < bestScore[3])) {
      bestScore = score;
      best = [x, y];
    }
  }
  return best;
}

// One greedy turn for one Warden: heal first as the Cleric, throw the
// Fireball as the Mage, otherwise close on the nearest foe and hit the
// weakest foe in range, or hold when nothing can be done.
export function greedyUnitTurn(game, unit) {
  if (game.phase !== 'player' || unit.acted || unit.hp <= 0) return;
  game.select(unit);
  const foe = nearestFoe(game, unit);
  if (!foe) {
    game.wait(unit);
    return;
  }
  if (unit.classId === 'mage' && abilityReady(unit)) {
    const inRange = game.alive('enemy')
      .filter((f) => Math.abs(unit.x - f.x) + Math.abs(unit.y - f.y) <= unit.range)
      .sort((a, b) => a.hp - b.hp)[0];
    if (inRange && game.useAbility(unit, inRange)) return;
  }
  if (unit.classId === 'cleric' && abilityReady(unit)) {
    const hurt = game.alive('player')
      .filter((a) => a.hp < a.maxHp)
      .sort((a, b) => (a.hp / a.maxHp) - (b.hp / b.maxHp))[0];
    if (hurt && hurt !== unit && Math.abs(unit.x - hurt.x) + Math.abs(unit.y - hurt.y) <= 3) {
      if (game.useAbility(unit, hurt)) return;
    }
  }
  let target = game.attackableFrom(unit).sort((a, b) => a.hp - b.hp)[0];
  if (!target) {
    const step = stepTowardAttack(game, unit, foe);
    if (step) game.moveSelected(step[0], step[1]);
    target = game.attackableFrom(unit).sort((a, b) => a.hp - b.hp)[0];
  }
  if (target) game.attack(unit, target);
  else if (!unit.acted) game.wait(unit);
}

// A whole player phase, driven by the greedy player.
export function autoPlayerTurn(game) {
  for (const unit of [...game.alive('player')]) {
    if (game.phase !== 'player') return;
    greedyUnitTurn(game, unit);
  }
}

// Play until the battle ends, alternating greedy player phases with the
// enemy phase. Returns the ending phase.
export function autoPlayToEnd(game, maxRounds = 40) {
  let guard = 0;
  while (game.phase !== 'victory' && game.phase !== 'defeat' && guard++ < maxRounds) {
    if (game.phase === 'player') {
      autoPlayerTurn(game);
      if (game.phase === 'player') game.endPlayerPhase();
    }
    if (game.phase === 'enemy') game.runEnemyPhaseSync();
  }
  return game.phase;
}

// -- staged shots ------------------------------------------------------------

// Round 1: all four Wardens march toward the river.
function stageRound1Advance(game) {
  const moves = [['Bram', 3, 5], ['Lyra', 5, 6], ['Ember', 6, 5], ['Mira', 8, 7]];
  for (const [name, x, y] of moves) {
    const u = byName(game, name);
    if (!u || !u.alive) continue;
    game.select(u);
    const path = game.moveSelected(x, y);
    if (!path) game.log(`Staging: ${name} could not reach (${x},${y}).`);
  }
  game.endPlayerPhase();
  game.runEnemyPhaseSync();
}

// Round 2: Lyra closes and shoots, Ember throws a Fireball, Bram closes
// and hovers the weakest foe he can hit so the preview shows.
function stageMidfight(game) {
  stageRound1Advance(game);
  if (game.phase !== 'player') return;
  const lyra = byName(game, 'Lyra');
  if (lyra && lyra.alive) {
    game.select(lyra);
    const foe = nearestFoe(game, lyra);
    if (foe) {
      let target = game.attackableFrom(lyra).sort((a, b) => a.hp - b.hp)[0];
      if (!target) {
        const step = stepTowardAttack(game, lyra, foe);
        if (step) game.moveSelected(step[0], step[1]);
        target = game.attackableFrom(lyra).sort((a, b) => a.hp - b.hp)[0];
      }
      if (target) game.attack(lyra, target);
    }
  }
  const ember = byName(game, 'Ember');
  if (ember && ember.alive && game.phase === 'player') {
    game.select(ember);
    let target = game.alive('enemy')
      .filter((f) => Math.abs(ember.x - f.x) + Math.abs(ember.y - f.y) <= ember.range)
      .sort((a, b) => a.hp - b.hp)[0];
    if (!target) {
      const foe = nearestFoe(game, ember);
      if (foe) {
        const step = stepTowardAttack(game, ember, foe);
        if (step) game.moveSelected(step[0], step[1]);
        target = game.alive('enemy')
          .filter((f) => Math.abs(ember.x - f.x) + Math.abs(ember.y - f.y) <= ember.range)
          .sort((a, b) => a.hp - b.hp)[0];
      }
    }
    if (target) game.useAbility(ember, target);
  }
  const bram = byName(game, 'Bram');
  if (bram && bram.alive && game.phase === 'player') {
    game.select(bram);
    const foe = nearestFoe(game, bram);
    if (foe) {
      const step = stepTowardAttack(game, bram, foe);
      if (step) game.moveSelected(step[0], step[1]);
      const target = game.attackableFrom(bram).sort((a, b) => a.hp - b.hp)[0];
      if (target) {
        game.hovered = { x: target.x, y: target.y };
      } else {
        // No foe in reach yet: hover the nearest one anyway.
        game.hovered = { x: foe.x, y: foe.y };
      }
    }
  }
}

// Round 3: Bram has acted (his badge dims), Mira is selected, Mend ready.
function stageTurnorder(game) {
  stageMidfight(game);
  if (game.phase !== 'player') return;
  game.endPlayerPhase();
  game.runEnemyPhaseSync();
  if (game.phase !== 'player') return;
  const bram = byName(game, 'Bram');
  if (bram && bram.alive && !bram.acted) game.wait(bram);
  const mira = byName(game, 'Mira');
  if (mira && mira.alive) game.select(mira);
}

// Run one staged shot by name. The caller starts the game first.
export function runStagedShot(game, name) {
  if (name === 'start') {
    const bram = byName(game, 'Bram');
    if (bram) game.select(bram);
    return;
  }
  if (name === 'midfight') {
    stageMidfight(game);
    return;
  }
  if (name === 'turnorder') {
    stageTurnorder(game);
    return;
  }
  if (name === 'victory') {
    autoPlayToEnd(game);
  }
}
