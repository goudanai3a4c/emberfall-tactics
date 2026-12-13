// Emberfall Tactics — the battle state machine: phases, turn order,
// selection, movement, attacks, skills, the enemy phase, victory/defeat.
import { buildTerrainGrid, COMBAT, DEFAULT_SEED, STARS } from './config.js';
import { makeRng, tileKey } from './random.js';
import { moveRange, cheapestPath } from './map.js';
import { createArmy, resetUnitForRound, sortTurnOrder, abilityReady } from './units.js';
import { canAttack, resolveAttack, resolveFireball, resolveMend, attackPreview } from './combat.js';
import { decideEnemyTurn } from './ai.js';

export class Game {
  constructor(seed = DEFAULT_SEED) {
    this.seed = seed;
    this.reset();
  }

  reset() {
    this.rng = makeRng(this.seed);
    this.grid = buildTerrainGrid();
    this.units = createArmy();
    this.round = 1;
    this.phase = 'title'; // title | player | enemy | victory | defeat
    this.selected = null;
    this.hovered = null; // { x, y } board tile under the mouse
    this.targeting = null; // { abilityId, unit } while aiming a skill
    this.logLines = [];
    this.floaters = [];
    this.enemyQueue = [];
    this.enemyCurrent = null;
    this.damageDealt = 0;
    this.misses = 0;
    this.kills = 0;
    this.victoryStats = null;
    this.muted = false;
    this.audio = null; // wired up by main.js
  }

  // -- lifecycle -----------------------------------------------------------

  startGame() {
    this.reset();
    this.phase = 'player';
    this.log('Round 1 — hold the bridge of Cindral!');
    this.log('Four Wardens stand against the horde.');
  }

  toTitle() {
    this.reset();
    this.phase = 'title';
  }

  // -- queries -------------------------------------------------------------

  alive(side) {
    return this.units.filter((u) => u.side === side && u.alive);
  }

  unitAt(x, y) {
    return this.units.find((u) => u.alive && u.x === x && u.y === y) || null;
  }

  turnOrder() {
    return sortTurnOrder(this.units);
  }

  // The unit the turn-order bar highlights: the selected Warden in the
  // player phase, the acting raider in the enemy phase.
  currentUnit() {
    if (this.phase === 'player') return this.selected;
    if (this.phase === 'enemy') return this.enemyCurrent;
    return null;
  }

  moveRangeFor(unit) {
    return moveRange(this.grid, unit.x, unit.y, unit.move, (x, y) => {
      const other = this.unitAt(x, y);
      return other !== null && other !== unit;
    });
  }

  attackableFrom(unit) {
    return this.alive(unit.side === 'player' ? 'enemy' : 'player')
      .filter((f) => canAttack(this.grid, unit, f));
  }

  previewFor(target) {
    if (!this.selected || !target) return null;
    if (target.side === this.selected.side) return null;
    if (!canAttack(this.grid, this.selected, target)) return null;
    return attackPreview(this.grid, this.selected, target);
  }

  // -- logging and floating text ------------------------------------------

  log(text) {
    this.logLines.push(text);
    if (this.logLines.length > 40) this.logLines.shift();
  }

  floater(x, y, text, color) {
    this.floaters.push({ x, y, text, color, t: 0 });
  }

  update(dt) {
    for (const f of this.floaters) f.t += dt;
    this.floaters = this.floaters.filter((f) => f.t < 1.1);
  }

  // -- player actions ------------------------------------------------------

  select(unit) {
    if (this.phase !== 'player') return false;
    if (!unit || unit.side !== 'player' || !unit.alive || unit.acted) return false;
    this.selected = unit;
    this.targeting = null;
    if (this.audio) this.audio.select();
    return true;
  }

  deselect() {
    this.selected = null;
    this.targeting = null;
  }

  moveSelected(tx, ty) {
    const u = this.selected;
    if (!u || this.phase !== 'player' || u.acted || u.moved) return null;
    const range = this.moveRangeFor(u);
    const key = tileKey(tx, ty);
    if (!range.has(key)) return null;
    const path = cheapestPath(this.grid, u.x, u.y, tx, ty, u.move, (x, y) => {
      const other = this.unitAt(x, y);
      return other !== null && other !== u;
    });
    if (!path) return null;
    u.x = tx;
    u.y = ty;
    u.moved = true;
    this.log(`${u.name} moves to ${String.fromCharCode(65 + tx)}${ty + 1}.`);
    if (this.audio) this.audio.move();
    return path;
  }

  attack(attacker, target) {
    if (!canAttack(this.grid, attacker, target)) return null;
    const result = resolveAttack(this.grid, this.rng, attacker, target);
    if (attacker.side === 'player') {
      if (result.hit) this.damageDealt += result.damage;
      else this.misses += 1;
    }
    if (result.hit) {
      this.log(`${attacker.name} hits ${target.name} for ${result.damage}${result.crit ? ' — CRITICAL!' : ''}.`);
      this.floater(target.x, target.y, `-${result.damage}${result.crit ? '!' : ''}`, result.crit ? '#fbbf24' : '#fca5a5');
      if (this.audio) this.audio.hit(result.crit);
    } else {
      this.log(`${attacker.name} misses ${target.name}.`);
      this.floater(target.x, target.y, 'MISS', '#e5e7eb');
      if (this.audio) this.audio.miss();
    }
    if (!target.alive) {
      if (attacker.side === 'player') this.kills += 1;
      this.log(`${target.name} falls!`);
      this.floater(target.x, target.y, '☠', '#f87171');
    }
    attacker.acted = true;
    if (this.selected === attacker) this.selected = null;
    this.afterPlayerAction();
    return result;
  }

  useAbility(unit, target) {
    if (!unit || !unit.ability || unit.acted || !abilityReady(unit)) return false;
    const id = unit.ability.id;
    if (id === 'bulwark') {
      unit.bulwark = true;
      unit.ability.cooldownLeft = unit.ability.cooldown;
      unit.acted = true;
      this.log(`${unit.name} raises Bulwark (+3 defense).`);
      this.floater(unit.x, unit.y, '+DEF', '#93c5fd');
      if (this.audio) this.audio.skill();
      if (this.selected === unit) this.selected = null;
      this.afterPlayerAction();
      return true;
    }
    if (id === 'doubleshot') {
      if (!target || !canAttack(this.grid, unit, target)) return false;
      unit.ability.cooldownLeft = unit.ability.cooldown;
      this.log(`${unit.name} fires a Double Shot at ${target.name}!`);
      if (this.audio) this.audio.skill();
      // Two attacks on the same foe; the second is skipped if it fell.
      this.attackOnce(unit, target);
      if (target.alive) this.attackOnce(unit, target);
      unit.acted = true;
      if (this.selected === unit) this.selected = null;
      this.afterPlayerAction();
      return true;
    }
    if (id === 'fireball') {
      if (!target || target.side !== 'enemy' || !target.alive) return false;
      const dist = Math.abs(unit.x - target.x) + Math.abs(unit.y - target.y);
      if (dist > unit.range || dist < 1) return false;
      unit.ability.cooldownLeft = unit.ability.cooldown;
      const struck = resolveFireball(this.grid, unit, target, this.alive('enemy'));
      let total = 0;
      for (const foe of struck) {
        total += COMBAT.fireballDamage;
        this.floater(foe.x, foe.y, '-5 🔥', '#fb923c');
        if (!foe.alive) {
          this.kills += 1;
          this.log(`${foe.name} falls to the fire!`);
        }
      }
      this.damageDealt += total;
      this.log(`${unit.name} casts Fireball — ${struck.length} foe${struck.length === 1 ? '' : 's'} scorched for 5 each.`);
      if (this.audio) this.audio.skill();
      unit.acted = true;
      if (this.selected === unit) this.selected = null;
      this.afterPlayerAction();
      return true;
    }
    if (id === 'mend') {
      if (!target || target.side !== 'player' || !target.alive) return false;
      const dist = Math.abs(unit.x - target.x) + Math.abs(unit.y - target.y);
      if (dist > COMBAT.mendRange) return false;
      if (target.hp >= target.maxHp) return false;
      unit.ability.cooldownLeft = unit.ability.cooldown;
      const healed = resolveMend(unit, target);
      this.log(`${unit.name} mends ${target.name} for +${healed} HP.`);
      this.floater(target.x, target.y, `+${healed}`, '#4ade80');
      if (this.audio) this.audio.heal();
      unit.acted = true;
      if (this.selected === unit) this.selected = null;
      this.afterPlayerAction();
      return true;
    }
    return false;
  }

  // One attack roll without ending the attacker's turn (Double Shot's halves).
  attackOnce(attacker, target) {
    const result = resolveAttack(this.grid, this.rng, attacker, target);
    if (attacker.side === 'player') {
      if (result.hit) this.damageDealt += result.damage;
      else this.misses += 1;
    }
    if (result.hit) {
      this.log(`${attacker.name} hits ${target.name} for ${result.damage}${result.crit ? ' — CRITICAL!' : ''}.`);
      this.floater(target.x, target.y, `-${result.damage}${result.crit ? '!' : ''}`, result.crit ? '#fbbf24' : '#fca5a5');
      if (this.audio) this.audio.hit(result.crit);
    } else {
      this.log(`${attacker.name} misses ${target.name}.`);
      this.floater(target.x, target.y, 'MISS', '#e5e7eb');
      if (this.audio) this.audio.miss();
    }
    if (!target.alive) {
      if (attacker.side === 'player') this.kills += 1;
      this.log(`${target.name} falls!`);
    }
    return result;
  }

  wait(unit) {
    if (!unit || unit.side !== 'player' || unit.acted) return false;
    unit.acted = true;
    this.log(`${unit.name} holds position.`);
    if (this.selected === unit) this.selected = null;
    this.afterPlayerAction();
    return true;
  }

  afterPlayerAction() {
    if (this.phase !== 'player') return;
    this.checkEnd();
    if (this.phase !== 'player') return;
    if (this.alive('player').every((u) => u.acted)) {
      this.endPlayerPhase();
    }
  }

  endPlayerPhase() {
    if (this.phase !== 'player') return;
    this.selected = null;
    this.targeting = null;
    this.phase = 'enemy';
    this.enemyQueue = this.turnOrder().filter((u) => u.side === 'enemy');
    this.enemyCurrent = null;
    this.log('— Enemy phase: the horde advances. —');
  }

  // -- enemy phase ---------------------------------------------------------

  // Run one enemy's whole turn (move and maybe attack). Returns false when
  // the phase is over or not running.
  stepEnemy() {
    if (this.phase !== 'enemy') return false;
    // Skip the fallen.
    while (this.enemyQueue.length > 0 && !this.enemyQueue[0].alive) {
      this.enemyQueue.shift();
    }
    if (this.enemyQueue.length === 0) {
      this.finishEnemyPhase();
      return false;
    }
    const enemy = this.enemyQueue.shift();
    this.enemyCurrent = enemy;
    const steps = decideEnemyTurn(this, enemy);
    for (const step of steps) {
      if (!enemy.alive) break;
      if (step.move) {
        const [tx, ty] = step.move;
        const path = cheapestPath(this.grid, enemy.x, enemy.y, tx, ty, enemy.move, (x, y) => {
          const other = this.unitAt(x, y);
          return other !== null && other !== enemy;
        });
        if (path) {
          enemy.x = tx;
          enemy.y = ty;
          enemy.moved = true;
          this.log(`${enemy.name} advances to ${String.fromCharCode(65 + tx)}${ty + 1}.`);
          if (this.audio) this.audio.move();
        }
      }
      if (step.attack) {
        const target = step.attack;
        if (target.alive && canAttack(this.grid, enemy, target)) {
          const result = resolveAttack(this.grid, this.rng, enemy, target);
          if (result.hit) {
            this.log(`${enemy.name} hits ${target.name} for ${result.damage}${result.crit ? ' — CRITICAL!' : ''}.`);
            this.floater(target.x, target.y, `-${result.damage}${result.crit ? '!' : ''}`, '#fca5a5');
            if (this.audio) this.audio.hit(result.crit);
          } else {
            this.log(`${enemy.name} misses ${target.name}.`);
            this.floater(target.x, target.y, 'MISS', '#e5e7eb');
            if (this.audio) this.audio.miss();
          }
          if (!target.alive) this.log(`${target.name} falls!`);
        }
      }
      if (this.checkEnd()) return false;
    }
    enemy.acted = true;
    if (this.enemyQueue.length === 0) this.finishEnemyPhase();
    return true;
  }

  // Run the whole enemy phase at once (staged shots and playtests).
  runEnemyPhaseSync() {
    let guard = 0;
    while (this.phase === 'enemy' && guard++ < 100) {
      this.stepEnemy();
    }
  }

  finishEnemyPhase() {
    if (this.checkEnd()) return;
    this.round += 1;
    for (const u of this.units) {
      if (u.alive) resetUnitForRound(u);
    }
    this.enemyCurrent = null;
    this.phase = 'player';
    this.log(`— Round ${this.round}: your turn. —`);
  }

  // -- endings -------------------------------------------------------------

  checkEnd() {
    if (this.phase === 'victory' || this.phase === 'defeat') return true;
    const foesLeft = this.alive('enemy').length;
    const wardensLeft = this.alive('player').length;
    if (foesLeft === 0) {
      this.phase = 'victory';
      const survivors = wardensLeft;
      let stars = 1;
      if (this.round <= STARS.threeRounds && survivors === 4) stars = 3;
      else if (this.round <= STARS.twoRounds) stars = 2;
      this.victoryStats = {
        rounds: this.round,
        survivors,
        kills: this.kills,
        damage: this.damageDealt,
        misses: this.misses,
        stars,
      };
      this.log(`Victory! The bridge holds — ${stars} star${stars === 1 ? '' : 's'}.`);
      if (this.audio) this.audio.victory();
      return true;
    }
    if (wardensLeft === 0) {
      this.phase = 'defeat';
      this.victoryStats = {
        rounds: this.round,
        survivors: 0,
        kills: this.kills,
        damage: this.damageDealt,
        misses: this.misses,
        stars: 0,
      };
      this.log('Defeat — the Wardens have fallen.');
      if (this.audio) this.audio.defeat();
      return true;
    }
    return false;
  }
}
