// Bootstrap: build the game, wire input and sound, run the frame loop and
// the enemy-phase metronome, honour ?shot= / ?seed= for staged screenshots,
// and expose the game for playtests at window.__emberfall.
import { Game } from './game.js';
import { render } from './render.js';
import { attachInput } from './input.js';
import { SoundBank } from './audio.js';
import { runStagedShot } from './shots.js';
import { DEFAULT_SEED } from './config.js';

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed')) || DEFAULT_SEED;
const shot = params.get('shot');

const game = new Game(seed);
game.audio = new SoundBank();

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

attachInput(canvas, game);

if (shot) {
  game.startGame();
  runStagedShot(game, shot);
}

// The enemy phase steps one raider every 650 ms so the player can watch.
let enemyTimer = 0;
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  game.update(dt);
  if (game.phase === 'enemy') {
    enemyTimer += dt * 1000;
    if (enemyTimer >= 650) {
      enemyTimer = 0;
      game.stepEnemy();
    }
  } else {
    enemyTimer = 0;
  }
  render(ctx, game);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Playtest and screenshot drivers reach the live game here.
window.__emberfall = game;
