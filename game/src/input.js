// Input: mouse clicks and keyboard, translated into game actions.
// The button rectangles here are the same ones render.js draws.
import { BOARD_X, BOARD_Y, TILE, COLS, ROWS } from './config.js';

// Right-panel buttons (x, y, width, height).
export const SKILL_BTN = { x: 816, y: 540, w: 432, h: 40 };
export const END_BTN = { x: 816, y: 596, w: 432, h: 40 };

function inside(rect, px, py) {
  return px >= rect.x && px < rect.x + rect.w && py >= rect.y && py < rect.y + rect.h;
}

function tileFromPixel(px, py) {
  const tx = Math.floor((px - BOARD_X) / TILE);
  const ty = Math.floor((py - BOARD_Y) / TILE);
  if (tx < 0 || tx >= COLS || ty < 0 || ty >= ROWS) return null;
  return { x: tx, y: ty };
}

function firstUnacted(game) {
  return game.turnOrder().find((u) => u.side === 'player' && !u.acted) || null;
}

export function attachInput(canvas, game) {
  function onClick(px, py) {
    if (game.phase === 'title') {
      game.startGame();
      return;
    }
    if (game.phase === 'victory' || game.phase === 'defeat') return;
    if (game.phase !== 'player') return;

    // Aiming a skill: a click on a legal target casts it, anywhere else
    // cancels the aim.
    if (game.targeting) {
      const t = tileFromPixel(px, py);
      if (t) {
        const target = game.unitAt(t.x, t.y);
        if (target && game.useAbility(game.targeting.unit, target)) return;
      }
      game.targeting = null;
      return;
    }

    if (inside(END_BTN, px, py)) {
      game.endPlayerPhase();
      return;
    }
    if (inside(SKILL_BTN, px, py)) {
      const u = game.selected;
      if (u && u.ability && u.ability.cooldownLeft <= 0 && !u.acted) {
        if (u.ability.id === 'bulwark') {
          game.useAbility(u, null);
        } else {
          game.targeting = { abilityId: u.ability.id, unit: u };
          game.log(`${u.name}: choose a target for ${u.ability.name}.`);
        }
      }
      return;
    }

    const t = tileFromPixel(px, py);
    if (!t) {
      game.deselect();
      return;
    }
    const clicked = game.unitAt(t.x, t.y);
    const sel = game.selected;
    if (sel && clicked && clicked.side === 'enemy') {
      if (game.attack(sel, clicked)) return;
    }
    if (sel && !clicked) {
      if (game.moveSelected(t.x, t.y)) return;
    }
    if (clicked && clicked.side === 'player') {
      game.select(clicked);
      return;
    }
    game.deselect();
  }

  function onMove(px, py) {
    const t = tileFromPixel(px, py);
    game.hovered = t;
  }

  canvas.addEventListener('click', (e) => {
    const r = canvas.getBoundingClientRect();
    onClick(e.clientX - r.left, e.clientY - r.top);
  });
  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    onMove(e.clientX - r.left, e.clientY - r.top);
  });
  canvas.addEventListener('mouseleave', () => {
    game.hovered = null;
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'm' || e.key === 'M') {
      game.muted = !game.muted;
      if (game.audio) game.audio.setMuted(game.muted);
      game.log(game.muted ? 'Sound muted.' : 'Sound on.');
      return;
    }
    if (e.key === 'r' || e.key === 'R') {
      if (game.phase !== 'title') game.toTitle();
      return;
    }
    if (game.phase === 'title') {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        game.startGame();
      }
      return;
    }
    if (game.phase === 'victory' || game.phase === 'defeat') return;
    if (game.phase !== 'player') return;

    if (e.key === 'Escape') {
      game.deselect();
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      const unacted = game.turnOrder().filter((u) => u.side === 'player' && !u.acted);
      if (unacted.length === 0) return;
      const idx = game.selected ? unacted.indexOf(game.selected) : -1;
      game.select(unacted[(idx + 1) % unacted.length]);
      return;
    }
    if (e.key >= '1' && e.key <= '4') {
      const roster = game.units.filter((u) => u.side === 'player');
      const u = roster[Number(e.key) - 1];
      if (u) game.select(u);
      return;
    }
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      if (game.selected) {
        game.wait(game.selected);
      } else {
        const next = firstUnacted(game);
        if (next) game.select(next);
      }
    }
  });
}
