// Canvas 2D rendering: top bar with the turn-order strip, the board with
// hand-drawn terrain, range overlays, unit tokens (two passes: tokens first,
// then every HP bar and name, so no label is ever covered), the side panel,
// the bottom hint bar, floating combat text, and the title/end screens.
import {
  TILE, COLS, ROWS, BOARD_X, BOARD_Y, VIEW_W, VIEW_H,
  PANEL_X, PANEL_W, T, TERRAIN, CLASSES,
} from './config.js';
import { tileKey } from './random.js';
import { SKILL_BTN, END_BTN } from './input.js';
import { abilityReady } from './units.js';
import { canAttack } from './combat.js';

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, s, x, y, size, color, align = 'left', weight = 'normal') {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(s, x, y);
}

// -- unit token shapes and icons -------------------------------------------

function tokenPath(ctx, shape, cx, cy, r) {
  ctx.beginPath();
  if (shape === 'square') {
    rr(ctx, cx - r, cy - r, r * 2, r * 2, 6);
  } else if (shape === 'circle') {
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
  } else if (shape === 'diamond') {
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r, cy);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r, cy);
    ctx.closePath();
  } else if (shape === 'hex') {
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 6;
      const px = cx + r * Math.cos(a);
      const py = cy + r * Math.sin(a);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  } else if (shape === 'octagon') {
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI / 4) * i + Math.PI / 8;
      const px = cx + r * Math.cos(a);
      const py = cy + r * Math.sin(a);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }
}

// White class glyph drawn on a token, centred at (cx, cy), size s.
function drawIcon(ctx, icon, cx, cy, s) {
  ctx.save();
  ctx.strokeStyle = '#fff';
  ctx.fillStyle = '#fff';
  ctx.lineWidth = Math.max(2, s * 0.14);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const u = s / 2;
  if (icon === 'shield') {
    ctx.beginPath();
    ctx.moveTo(cx - u * 0.7, cy - u * 0.7);
    ctx.lineTo(cx + u * 0.7, cy - u * 0.7);
    ctx.lineTo(cx + u * 0.7, cy + u * 0.1);
    ctx.quadraticCurveTo(cx + u * 0.7, cy + u * 0.8, cx, cy + u);
    ctx.quadraticCurveTo(cx - u * 0.7, cy + u * 0.8, cx - u * 0.7, cy + u * 0.1);
    ctx.closePath();
    ctx.fill();
  } else if (icon === 'bow') {
    ctx.beginPath();
    ctx.arc(cx - u * 0.2, cy, u * 0.9, -Math.PI * 0.45, Math.PI * 0.45);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - u * 0.2 + u * 0.9 * Math.cos(-Math.PI * 0.45), cy + u * 0.9 * Math.sin(-Math.PI * 0.45));
    ctx.lineTo(cx - u * 0.2 + u * 0.9 * Math.cos(Math.PI * 0.45), cy + u * 0.9 * Math.sin(Math.PI * 0.45));
    ctx.stroke();
  } else if (icon === 'flame') {
    ctx.beginPath();
    ctx.moveTo(cx, cy - u);
    ctx.quadraticCurveTo(cx + u * 0.8, cy - u * 0.2, cx + u * 0.6, cy + u * 0.4);
    ctx.quadraticCurveTo(cx + u * 0.5, cy + u, cx, cy + u);
    ctx.quadraticCurveTo(cx - u * 0.5, cy + u, cx - u * 0.6, cy + u * 0.4);
    ctx.quadraticCurveTo(cx - u * 0.8, cy - u * 0.2, cx, cy - u);
    ctx.fill();
  } else if (icon === 'cross') {
    const w = u * 0.36;
    ctx.fillRect(cx - w, cy - u, w * 2, u * 2);
    ctx.fillRect(cx - u, cy - w, u * 2, w * 2);
  } else if (icon === 'axe') {
    ctx.beginPath();
    ctx.moveTo(cx - u * 0.2, cy + u);
    ctx.lineTo(cx + u * 0.4, cy - u * 0.8);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + u * 0.4, cy - u * 0.8);
    ctx.quadraticCurveTo(cx + u, cy - u * 0.6, cx + u * 0.9, cy - u * 0.1);
    ctx.quadraticCurveTo(cx + u * 0.5, cy - u * 0.2, cx + u * 0.2, cy - u * 0.3);
    ctx.closePath();
    ctx.fill();
  } else if (icon === 'bolts') {
    ctx.beginPath();
    ctx.moveTo(cx - u * 0.8, cy - u * 0.8);
    ctx.lineTo(cx + u * 0.8, cy + u * 0.8);
    ctx.moveTo(cx + u * 0.8, cy - u * 0.8);
    ctx.lineTo(cx - u * 0.8, cy + u * 0.8);
    ctx.stroke();
  } else if (icon === 'crown') {
    ctx.beginPath();
    ctx.moveTo(cx - u * 0.8, cy + u * 0.6);
    ctx.lineTo(cx - u * 0.8, cy - u * 0.3);
    ctx.lineTo(cx - u * 0.4, cy + u * 0.1);
    ctx.lineTo(cx, cy - u * 0.6);
    ctx.lineTo(cx + u * 0.4, cy + u * 0.1);
    ctx.lineTo(cx + u * 0.8, cy - u * 0.3);
    ctx.lineTo(cx + u * 0.8, cy + u * 0.6);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// -- terrain ----------------------------------------------------------------

const TERRAIN_FILL = {
  [T.PLAIN]: ['#5b8c4a', '#547f45'],
  [T.FOREST]: '#2f6b3a',
  [T.HIGHLAND]: '#8a6d4b',
  [T.RIVER]: '#1d4e89',
  [T.BRIDGE]: '#9c7a4d',
  [T.WALL]: '#6b7280',
};

function drawTerrainTile(ctx, terrain, px, py, x, y) {
  if (terrain === T.PLAIN) {
    ctx.fillStyle = (x + y) % 2 === 0 ? TERRAIN_FILL[T.PLAIN][0] : TERRAIN_FILL[T.PLAIN][1];
    ctx.fillRect(px, py, TILE, TILE);
    // Grass speckles.
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    ctx.fillRect(px + 10, py + 14, 3, 3);
    ctx.fillRect(px + 40, py + 38, 3, 3);
    ctx.fillRect(px + 26, py + 50, 3, 3);
    return;
  }
  if (terrain === T.FOREST) {
    ctx.fillStyle = TERRAIN_FILL[T.FOREST];
    ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = '#1e4d29';
    for (const [tx, ty, s] of [[16, 20, 13], [40, 14, 15], [28, 40, 14]]) {
      ctx.beginPath();
      ctx.moveTo(px + tx, py + ty - s);
      ctx.lineTo(px + tx - s * 0.7, py + ty + s * 0.6);
      ctx.lineTo(px + tx + s * 0.7, py + ty + s * 0.6);
      ctx.closePath();
      ctx.fill();
    }
    return;
  }
  if (terrain === T.HIGHLAND) {
    ctx.fillStyle = TERRAIN_FILL[T.HIGHLAND];
    ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = '#6d543a';
    ctx.beginPath();
    ctx.moveTo(px + 8, py + 48);
    ctx.lineTo(px + 24, py + 18);
    ctx.lineTo(px + 40, py + 48);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#7d6244';
    ctx.beginPath();
    ctx.moveTo(px + 30, py + 52);
    ctx.lineTo(px + 46, py + 26);
    ctx.lineTo(px + 58, py + 52);
    ctx.closePath();
    ctx.fill();
    // Snow caps.
    ctx.fillStyle = '#e5e7eb';
    ctx.beginPath();
    ctx.moveTo(px + 20, py + 26);
    ctx.lineTo(px + 24, py + 18);
    ctx.lineTo(px + 28, py + 26);
    ctx.closePath();
    ctx.fill();
    return;
  }
  if (terrain === T.RIVER) {
    ctx.fillStyle = TERRAIN_FILL[T.RIVER];
    ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = 'rgba(147,197,253,0.7)';
    ctx.lineWidth = 2;
    for (const wy of [18, 34, 50]) {
      ctx.beginPath();
      for (let i = 0; i <= 4; i++) {
        const wx = px + i * 16;
        const wv = py + wy + (i % 2 === 0 ? -3 : 3);
        if (i === 0) ctx.moveTo(wx, wv);
        else ctx.lineTo(wx, wv);
      }
      ctx.stroke();
    }
    return;
  }
  if (terrain === T.BRIDGE) {
    ctx.fillStyle = '#1d4e89';
    ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = TERRAIN_FILL[T.BRIDGE];
    ctx.fillRect(px + 4, py, TILE - 8, TILE);
    ctx.strokeStyle = '#7c5f38';
    ctx.lineWidth = 2;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(px + 4, py + i * 16);
      ctx.lineTo(px + TILE - 4, py + i * 16);
      ctx.stroke();
    }
    // Rails.
    ctx.fillStyle = '#6d4c2f';
    ctx.fillRect(px + 2, py + 2, 4, TILE - 4);
    ctx.fillRect(px + TILE - 6, py + 2, 4, TILE - 4);
    return;
  }
  // Wall.
  ctx.fillStyle = TERRAIN_FILL[T.WALL];
  ctx.fillRect(px, py, TILE, TILE);
  ctx.strokeStyle = '#4b5563';
  ctx.lineWidth = 2;
  ctx.strokeRect(px + 4, py + 4, TILE - 8, TILE - 8);
  ctx.beginPath();
  ctx.moveTo(px + 4, py + TILE / 2);
  ctx.lineTo(px + TILE - 4, py + TILE / 2);
  ctx.moveTo(px + TILE / 2, py + 4);
  ctx.lineTo(px + TILE / 2, py + TILE / 2);
  ctx.moveTo(px + TILE / 4, py + TILE / 2);
  ctx.lineTo(px + TILE / 4, py + TILE - 4);
  ctx.moveTo(px + (TILE * 3) / 4, py + TILE / 2);
  ctx.lineTo(px + (TILE * 3) / 4, py + TILE - 4);
  ctx.stroke();
}

// -- the whole frame ---------------------------------------------------------

export function render(ctx, game) {
  // Backdrop.
  ctx.fillStyle = '#111827';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  drawTopBar(ctx, game);
  drawBoard(ctx, game);
  drawSidePanel(ctx, game);
  drawBottomBar(ctx, game);

  if (game.phase === 'title') drawTitle(ctx, game);
  if (game.phase === 'victory' || game.phase === 'defeat') drawEndScreen(ctx, game);
}

function drawTopBar(ctx, game) {
  ctx.fillStyle = '#1f2937';
  ctx.fillRect(0, 0, VIEW_W, 56);
  ctx.fillStyle = '#374151';
  ctx.fillRect(0, 56, VIEW_W, 2);

  text(ctx, '⚔ EMBERFALL TACTICS', 16, 26, 20, '#fbbf24', 'left', 'bold');
  text(ctx, 'Hold the bridge of Cindral', 16, 46, 12, '#9ca3af');

  const phaseText = game.phase === 'enemy'
    ? `ROUND ${game.round} · ENEMY TURN`
    : game.phase === 'player'
      ? `ROUND ${game.round} · YOUR TURN`
      : game.phase === 'title'
        ? 'EMBERFALL TACTICS'
        : `ROUND ${game.round} · ${game.phase === 'victory' ? 'VICTORY' : 'DEFEAT'}`;
  text(ctx, phaseText, 640, 34, 17, '#f9fafb', 'center', 'bold');

  // Turn-order strip on the right of the top bar.
  text(ctx, 'TURN ORDER', 800, 20, 10, '#9ca3af', 'left', 'bold');
  const order = game.turnOrder();
  const current = game.currentUnit();
  let bx = 800;
  for (const u of order) {
    const cls = CLASSES[u.classId];
    const isCurrent = current === u;
    const dim = u.acted ? 0.35 : 1;
    ctx.save();
    ctx.globalAlpha = dim;
    ctx.fillStyle = cls.color;
    rr(ctx, bx, 24, 40, 26, 5);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = isCurrent ? '#fbbf24' : '#4b5563';
    ctx.lineWidth = isCurrent ? 3 : 1;
    rr(ctx, bx, 24, 40, 26, 5);
    ctx.stroke();
    if (isCurrent) {
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.moveTo(bx + 14, 16);
      ctx.lineTo(bx + 26, 16);
      ctx.lineTo(bx + 20, 22);
      ctx.closePath();
      ctx.fill();
    }
    drawIcon(ctx, cls.icon, bx + 20, 37, 18);
    // Mini HP bar.
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(bx + 2, 46, 36, 3);
    ctx.fillStyle = u.hp / u.maxHp > 0.5 ? '#4ade80' : u.hp / u.maxHp > 0.25 ? '#facc15' : '#ef4444';
    ctx.fillRect(bx + 2, 46, 36 * Math.max(0, u.hp / u.maxHp), 3);
    bx += 48;
  }
}

function drawBoard(ctx, game) {
  // Board frame.
  ctx.fillStyle = '#0b1220';
  ctx.fillRect(BOARD_X - 4, BOARD_Y - 4, COLS * TILE + 8, ROWS * TILE + 8);

  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const px = BOARD_X + x * TILE;
      const py = BOARD_Y + y * TILE;
      drawTerrainTile(ctx, game.grid[y][x], px, py, x, y);
      ctx.strokeStyle = 'rgba(0,0,0,0.25)';
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
    }
  }

  // Column letters (top row) and row numbers (first column).
  ctx.font = `bold 10px ${FONT}`;
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.textAlign = 'center';
  for (let x = 0; x < COLS; x++) {
    ctx.fillText(String.fromCharCode(65 + x), BOARD_X + x * TILE + TILE / 2, BOARD_Y + 12);
  }
  for (let y = 0; y < ROWS; y++) {
    ctx.fillText(String(y + 1), BOARD_X + 10, BOARD_Y + y * TILE + TILE / 2 + 3);
  }

  const sel = game.selected;
  const inPlayerPhase = game.phase === 'player';

  // Move-range overlay.
  if (sel && inPlayerPhase && !sel.acted) {
    const range = game.moveRangeFor(sel);
    ctx.fillStyle = 'rgba(59,130,246,0.35)';
    for (const [k] of range) {
      const x = k % COLS;
      const y = Math.floor(k / COLS);
      ctx.fillRect(BOARD_X + x * TILE + 2, BOARD_Y + y * TILE + 2, TILE - 4, TILE - 4);
    }
  }

  // Skill-target highlights while aiming.
  if (game.targeting && inPlayerPhase) {
    const u = game.targeting.unit;
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 3;
    if (game.targeting.abilityId === 'mend') {
      for (const ally of game.alive('player')) {
        if (ally.hp < ally.maxHp && Math.abs(ally.x - u.x) + Math.abs(ally.y - u.y) <= 3) {
          ctx.strokeRect(BOARD_X + ally.x * TILE + 3, BOARD_Y + ally.y * TILE + 3, TILE - 6, TILE - 6);
        }
      }
    } else {
      for (const foe of game.attackableFrom(u)) {
        ctx.strokeRect(BOARD_X + foe.x * TILE + 3, BOARD_Y + foe.y * TILE + 3, TILE - 6, TILE - 6);
      }
    }
  }

  // Attackable foes get a red frame.
  if (sel && inPlayerPhase && !sel.acted) {
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 3;
    for (const foe of game.attackableFrom(sel)) {
      ctx.strokeRect(BOARD_X + foe.x * TILE + 3, BOARD_Y + foe.y * TILE + 3, TILE - 6, TILE - 6);
    }
  }

  // Hovered foe: gold frame + dashed aim line from the selected unit.
  let hoverFoe = null;
  if (game.hovered) {
    const h = game.unitAt(game.hovered.x, game.hovered.y);
    if (h && h.side === 'enemy') hoverFoe = h;
  }
  if (hoverFoe && sel && inPlayerPhase && canAttack(game.grid, sel, hoverFoe)) {
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 3;
    ctx.strokeRect(BOARD_X + hoverFoe.x * TILE + 3, BOARD_Y + hoverFoe.y * TILE + 3, TILE - 6, TILE - 6);
    ctx.save();
    ctx.setLineDash([8, 6]);
    ctx.strokeStyle = 'rgba(251,191,36,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(BOARD_X + sel.x * TILE + TILE / 2, BOARD_Y + sel.y * TILE + TILE / 2);
    ctx.lineTo(BOARD_X + hoverFoe.x * TILE + TILE / 2, BOARD_Y + hoverFoe.y * TILE + TILE / 2);
    ctx.stroke();
    ctx.restore();
  }

  // Selected unit: gold frame.
  if (sel && inPlayerPhase) {
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 3;
    ctx.strokeRect(BOARD_X + sel.x * TILE + 3, BOARD_Y + sel.y * TILE + 3, TILE - 6, TILE - 6);
  }

  // Pass 1: every token.
  for (const u of game.units) {
    if (!u.alive) continue;
    const cls = CLASSES[u.classId];
    const cx = BOARD_X + u.x * TILE + TILE / 2;
    const cy = BOARD_Y + u.y * TILE + TILE / 2;
    const r = u.classId === 'warlord' ? 26 : 22;
    tokenPath(ctx, cls.shape, cx, cy, r);
    ctx.fillStyle = cls.color;
    ctx.fill();
    ctx.strokeStyle = '#f9fafb';
    ctx.lineWidth = 2;
    ctx.stroke();
    if (u.bulwark) {
      ctx.strokeStyle = '#93c5fd';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
      ctx.stroke();
    }
    drawIcon(ctx, cls.icon, cx, cy, 24);
  }

  // Pass 2: every HP bar and name, so no label is ever covered by a token.
  for (const u of game.units) {
    if (!u.alive) continue;
    const cx = BOARD_X + u.x * TILE + TILE / 2;
    const top = BOARD_Y + u.y * TILE;
    // HP bar above the token.
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(cx - 22, top + 2, 44, 5);
    ctx.fillStyle = u.hp / u.maxHp > 0.5 ? '#4ade80' : u.hp / u.maxHp > 0.25 ? '#facc15' : '#ef4444';
    ctx.fillRect(cx - 22, top + 2, 44 * Math.max(0, u.hp / u.maxHp), 5);
    // Name below the token, on a dark backing.
    ctx.font = `bold 11px ${FONT}`;
    const w = ctx.measureText(u.name).width;
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.fillRect(cx - w / 2 - 4, top + TILE - 15, w + 8, 14);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.fillText(u.name, cx, top + TILE - 4);
  }

  // Floating combat text.
  for (const f of game.floaters) {
    const cx = BOARD_X + f.x * TILE + TILE / 2;
    const cy = BOARD_Y + f.y * TILE + TILE / 2 - f.t * 34;
    ctx.globalAlpha = Math.max(0, 1 - f.t / 1.1);
    text(ctx, f.text, cx, cy, 20, f.color, 'center', 'bold');
    ctx.globalAlpha = 1;
  }
}

function drawSidePanel(ctx, game) {
  ctx.fillStyle = '#1f2937';
  ctx.fillRect(PANEL_X, 64, PANEL_W, 576);
  ctx.strokeStyle = '#374151';
  ctx.lineWidth = 1;
  ctx.strokeRect(PANEL_X + 0.5, 64.5, PANEL_W - 1, 575);

  const sel = game.selected;
  const px = PANEL_X + 16;

  // -- Selected unit card (y 64–270).
  text(ctx, 'SELECTED UNIT', px, 88, 11, '#9ca3af', 'left', 'bold');
  if (sel) {
    const cls = CLASSES[sel.classId];
    ctx.fillStyle = cls.color;
    rr(ctx, px, 98, 44, 44, 6);
    ctx.fill();
    drawIcon(ctx, cls.icon, px + 22, 120, 24);
    text(ctx, `${sel.name} — ${cls.name}`, px + 56, 116, 18, '#f9fafb', 'left', 'bold');
    text(ctx, `${sel.hp} / ${sel.maxHp} HP`, px + 56, 136, 13, '#d1d5db');
    // HP bar.
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(px, 152, 432, 10);
    ctx.fillStyle = sel.hp / sel.maxHp > 0.5 ? '#4ade80' : sel.hp / sel.maxHp > 0.25 ? '#facc15' : '#ef4444';
    ctx.fillRect(px, 152, 432 * Math.max(0, sel.hp / sel.maxHp), 10);
    // Stats row.
    const stats = [
      ['Move', sel.move], ['Range', sel.range], ['Attack', sel.atk],
      ['Defense', sel.def + (game.grid[sel.y][sel.x] === T.FOREST ? 1 : 0) + (sel.bulwark ? 3 : 0)],
      ['Speed', sel.spd],
    ];
    let sx = px;
    for (const [label, val] of stats) {
      text(ctx, label.toUpperCase(), sx, 186, 10, '#9ca3af');
      text(ctx, String(val), sx, 206, 18, '#f9fafb', 'left', 'bold');
      sx += 88;
    }
    if (sel.ability) {
      const ready = abilityReady(sel) && !sel.acted;
      text(ctx, `Skill: ${sel.ability.name} ${ready ? '(ready)' : `(cooldown ${sel.ability.cooldownLeft})`}`,
        px, 232, 13, ready ? '#4ade80' : '#9ca3af', 'left', 'bold');
      text(ctx, sel.ability.desc, px, 252, 12, '#d1d5db');
    } else {
      text(ctx, 'No skill.', px, 232, 13, '#9ca3af');
    }
    text(ctx, sel.acted ? 'This unit has acted.' : sel.moved ? 'Moved — attack, skill or wait.' : 'Click a blue tile to move, a red-framed foe to attack.',
      px, 270, 12, '#9ca3af');
  } else {
    text(ctx, 'No unit selected.', px, 116, 15, '#d1d5db');
    text(ctx, 'Click one of your Wardens, or press Tab to cycle.', px, 138, 12, '#9ca3af');
    text(ctx, `Wardens alive: ${game.alive('player').length} / 4    Foes left: ${game.alive('enemy').length} / 5`,
      px, 168, 13, '#f9fafb');
    text(ctx, 'Objective: wipe out the horde before it crosses the bridge.', px, 192, 12, '#9ca3af');
    text(ctx, 'Terrain: forest +1 def & −12% to be hit · highland +8% to hit, +1 dmg ·', px, 216, 12, '#9ca3af');
    text(ctx, 'river blocks movement · ruined walls block ranged sight.', px, 234, 12, '#9ca3af');
  }

  // -- Target preview (from y ≈ 280).
  ctx.fillStyle = '#374151';
  ctx.fillRect(PANEL_X, 280, PANEL_W, 1);
  text(ctx, 'TARGET PREVIEW', px, 302, 11, '#9ca3af', 'left', 'bold');
  const hoverUnit = game.hovered ? game.unitAt(game.hovered.x, game.hovered.y) : null;
  const preview = hoverUnit && sel ? game.previewFor(hoverUnit) : null;
  if (preview) {
    const cls = CLASSES[hoverUnit.classId];
    text(ctx, `${sel.name} → ${hoverUnit.name} (${cls.name})`, px, 326, 15, '#f9fafb', 'left', 'bold');
    text(ctx, `Hit chance: ${preview.hit}%`, px, 350, 13, '#d1d5db');
    text(ctx, `Damage: ${preview.dmg}  ·  Critical: ${preview.crit}`, px, 372, 13, '#d1d5db');
    text(ctx, preview.kills ? 'This shot can finish the foe!' : `About ${preview.hitsToKill} hit${preview.hitsToKill === 1 ? '' : 's'} to finish the foe.`,
      px, 394, 13, preview.kills ? '#fbbf24' : '#d1d5db', 'left', 'bold');
  } else if (hoverUnit) {
    const cls = CLASSES[hoverUnit.classId];
    text(ctx, `${hoverUnit.name} — ${cls.name} (${hoverUnit.side === 'player' ? 'Warden' : 'Horde'})`, px, 326, 15, '#f9fafb', 'left', 'bold');
    text(ctx, `HP ${hoverUnit.hp}/${hoverUnit.maxHp} · Move ${hoverUnit.move} · Range ${hoverUnit.range} · Atk ${hoverUnit.atk} · Def ${hoverUnit.def} · Spd ${hoverUnit.spd}`,
      px, 350, 13, '#d1d5db');
    text(ctx, hoverUnit.acted ? 'Has acted this round.' : 'Ready to act.', px, 372, 13, '#9ca3af');
  } else if (game.hovered) {
    const terrain = game.grid[game.hovered.y][game.hovered.x];
    const t = TERRAIN[terrain];
    const label = `${String.fromCharCode(65 + game.hovered.x)}${game.hovered.y + 1} — ${t.name}`;
    text(ctx, label, px, 326, 15, '#f9fafb', 'left', 'bold');
    const notes = {
      [T.PLAIN]: 'Open ground. Move cost 1.',
      [T.FOREST]: 'Move cost 2. +1 defense, −12% to be hit.',
      [T.HIGHLAND]: 'Move cost 2. Attacking from here: +8% to hit, +1 damage.',
      [T.RIVER]: 'Impassable water. Cross at the bridge (C4).',
      [T.BRIDGE]: 'Move cost 1. The only way across the river.',
      [T.WALL]: 'Impassable ruin. Blocks ranged sight.',
    };
    text(ctx, notes[terrain], px, 350, 13, '#d1d5db');
  } else {
    text(ctx, 'Hover a tile to inspect it. Hover a foe while a', px, 326, 13, '#9ca3af');
    text(ctx, 'Warden is selected to preview the attack.', px, 346, 13, '#9ca3af');
  }

  // -- Battle log (from y ≈ 400; at most 5 lines, 18 px apart, ending above y 540).
  ctx.fillStyle = '#374151';
  ctx.fillRect(PANEL_X, 400, PANEL_W, 1);
  text(ctx, 'BATTLE LOG', px, 422, 11, '#9ca3af', 'left', 'bold');
  const lines = game.logLines.slice(-5);
  lines.forEach((line, i) => {
    text(ctx, line.length > 62 ? line.slice(0, 59) + '…' : line, px, 444 + i * 18, 13, '#d1d5db');
  });

  // -- Buttons.
  drawButton(ctx, SKILL_BTN, game);
  drawButton(ctx, END_BTN, game);
}

function drawButton(ctx, rect, game) {
  const isEnd = rect === END_BTN;
  let label;
  let enabled = game.phase === 'player';
  let bg = '#374151';
  if (isEnd) {
    label = 'END TURN';
    bg = enabled ? '#b45309' : '#374151';
  } else {
    const u = game.selected;
    if (u && u.ability) {
      label = `${u.ability.name.toUpperCase()}${u.ability.cooldownLeft > 0 ? ` (${u.ability.cooldownLeft})` : ''}`;
      bg = enabled && u.ability.cooldownLeft <= 0 && !u.acted ? '#1d4ed8' : '#374151';
      enabled = enabled && !!u && u.ability.cooldownLeft <= 0 && !u.acted;
    } else {
      label = 'SKILL';
      enabled = false;
    }
  }
  ctx.fillStyle = bg;
  rr(ctx, rect.x, rect.y, rect.w, rect.h, 6);
  ctx.fill();
  ctx.strokeStyle = enabled ? '#f9fafb' : '#4b5563';
  ctx.lineWidth = 1;
  rr(ctx, rect.x, rect.y, rect.w, rect.h, 6);
  ctx.stroke();
  text(ctx, label, rect.x + rect.w / 2, rect.y + 26, 15, enabled ? '#fff' : '#9ca3af', 'center', 'bold');
}

function drawBottomBar(ctx, game) {
  ctx.fillStyle = '#1f2937';
  ctx.fillRect(0, 664, VIEW_W, 56);
  ctx.fillStyle = '#374151';
  ctx.fillRect(0, 664, VIEW_W, 1);
  const hints = game.phase === 'title'
    ? 'Click or press Enter to deploy your Wardens.'
    : 'Click a Warden to select · blue tile to move · red-framed foe to attack · Tab cycle · Space wait · Esc cancel · R restart · M mute';
  text(ctx, hints, 16, 698, 13, '#9ca3af');
  text(ctx, `Damage dealt ${game.damageDealt} · Misses ${game.misses} · Foes felled ${game.kills}`,
    VIEW_W - 16, 698, 13, '#9ca3af', 'right');
}

function drawTitle(ctx, game) {
  ctx.fillStyle = 'rgba(2,6,23,0.88)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  text(ctx, '⚔ EMBERFALL TACTICS', 640, 210, 52, '#fbbf24', 'center', 'bold');
  text(ctx, 'Hold the bridge of Cindral', 640, 252, 20, '#e5e7eb', 'center');
  text(ctx, 'Four Wardens stand on the south bank. Five raiders of the Ashen Horde', 640, 320, 16, '#d1d5db', 'center');
  text(ctx, 'are crossing the river. Only the wooden bridge at C4 lets anyone through.', 640, 346, 16, '#d1d5db', 'center');
  text(ctx, 'Move, strike, and spend your skills wisely — every Warden acts once per round.', 640, 386, 16, '#d1d5db', 'center');
  text(ctx, 'CLICK OR PRESS ENTER TO DEPLOY', 640, 470, 20, '#fbbf24', 'center', 'bold');
  text(ctx, 'Mouse + keyboard · no downloads · sound on (M to mute)', 640, 512, 13, '#9ca3af', 'center');
}

function drawEndScreen(ctx, game) {
  ctx.fillStyle = 'rgba(2,6,23,0.82)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const victory = game.phase === 'victory';
  const stats = game.victoryStats || { rounds: 0, survivors: 0, kills: 0, damage: 0, misses: 0, stars: 0 };
  const cx = VIEW_W / 2;
  const cy = VIEW_H / 2;
  ctx.fillStyle = '#1f2937';
  rr(ctx, cx - 260, cy - 190, 520, 380, 12);
  ctx.fill();
  ctx.strokeStyle = victory ? '#fbbf24' : '#ef4444';
  ctx.lineWidth = 3;
  rr(ctx, cx - 260, cy - 190, 520, 380, 12);
  ctx.stroke();
  text(ctx, victory ? 'VICTORY' : 'DEFEAT', cx, cy - 140, 36, victory ? '#fbbf24' : '#ef4444', 'center', 'bold');
  text(ctx, victory ? 'The bridge holds. Cindral is safe.' : 'The Wardens have fallen. The bridge is lost.',
    cx, cy - 106, 15, '#e5e7eb', 'center');
  if (victory) {
    const stars = '★★★'.slice(0, stats.stars) + '☆☆☆'.slice(0, 3 - stats.stars);
    text(ctx, stars, cx, cy - 66, 30, '#fbbf24', 'center');
  }
  const rows = [
    ['Rounds', String(stats.rounds)],
    ['Wardens alive', `${stats.survivors} / 4`],
    ['Foes felled', `${stats.kills} / 5`],
    ['Damage dealt', String(stats.damage)],
    ['Shots missed', String(stats.misses)],
  ];
  rows.forEach(([label, value], i) => {
    const y = cy - 20 + i * 30;
    text(ctx, label, cx - 180, y, 15, '#9ca3af');
    text(ctx, value, cx + 180, y, 15, '#f9fafb', 'right', 'bold');
  });
  text(ctx, 'PRESS R TO PLAY AGAIN', cx, cy + 156, 16, '#fbbf24', 'center', 'bold');
}
