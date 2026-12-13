// Enemy AI: if a Warden is in weapon range, strike the weakest one
// (ties go to the nearest); otherwise march toward the nearest Warden along
// the cheapest path, then strike if the move brought one in range.
// Ties between equally good march tiles go to the tile nearest the bridge,
// so the horde funnels through the chokepoint.
import { BRIDGE_TILE } from './config.js';
import { manhattan } from './random.js';
import { canAttack } from './combat.js';

// Decide one enemy's turn. `game` supplies the board and the helpers.
// Returns a list of steps the game then executes: { move: [x, y] } and/or
// { attack: unit }. The game applies them one at a time.
export function decideEnemyTurn(game, enemy) {
  const foes = game.alive('player');
  if (foes.length === 0) return [];

  const inRange = foes.filter((f) => canAttack(game.grid, enemy, f));
  if (inRange.length > 0) {
    inRange.sort((a, b) => {
      if (a.hp !== b.hp) return a.hp - b.hp;
      return manhattan(enemy.x, enemy.y, a.x, a.y) - manhattan(enemy.x, enemy.y, b.x, b.y);
    });
    return [{ attack: inRange[0] }];
  }

  // Nearest Warden by Manhattan distance (ties: lowest HP, then lowest id).
  let target = foes[0];
  for (const f of foes) {
    const d = manhattan(enemy.x, enemy.y, f.x, f.y);
    const bd = manhattan(enemy.x, enemy.y, target.x, target.y);
    if (d < bd || (d === bd && (f.hp < target.hp || (f.hp === target.hp && f.id < target.id)))) {
      target = f;
    }
  }

  // March to the reachable tile closest to that Warden; ties go to the
  // tile nearest the bridge, then to the lowest tile key for determinism.
  const reach = game.moveRangeFor(enemy);
  let best = null;
  let bestScore = null;
  for (const [k] of reach) {
    const x = k % 12;
    const y = Math.floor(k / 12);
    const dFoe = manhattan(x, y, target.x, target.y);
    const dBridge = manhattan(x, y, BRIDGE_TILE.x, BRIDGE_TILE.y);
    const score = [dFoe, dBridge, k];
    if (bestScore === null
      || score[0] < bestScore[0]
      || (score[0] === bestScore[0] && score[1] < bestScore[1])
      || (score[0] === bestScore[0] && score[1] === bestScore[1] && score[2] < bestScore[2])) {
      bestScore = score;
      best = [x, y];
    }
  }

  const steps = [];
  if (best) {
    steps.push({ move: best });
    // After the march, strike if a Warden came into range.
    const moved = { ...enemy, x: best[0], y: best[1] };
    const after = foes.filter((f) => canAttack(game.grid, moved, f));
    if (after.length > 0) {
      after.sort((a, b) => {
        if (a.hp !== b.hp) return a.hp - b.hp;
        return manhattan(best[0], best[1], a.x, a.y) - manhattan(best[0], best[1], b.x, b.y);
      });
      steps.push({ attack: after[0] });
    }
  }
  return steps;
}
