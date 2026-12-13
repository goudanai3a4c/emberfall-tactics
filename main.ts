// Emberfall Tactics — the entrypoint.
// Copies game/ and screenshots/ from this repository into the output
// directory (MAKEFUN_OUTPUT_DIR, or /output) and writes dossier.json with
// buildDossier from vendor/makefun-game.ts. Node 22 standard library only.
// The output is fully deterministic: the same repository writes the same
// bytes on every run.
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = resolve(new URL('.', import.meta.url).pathname);
const outDir = resolve(process.env.MAKEFUN_OUTPUT_DIR || '/output');

function copyTree(name) {
  const src = join(repoRoot, name);
  const dst = join(outDir, name);
  if (!existsSync(src)) {
    throw new Error(`main.ts: ${name}/ is missing from the repository`);
  }
  cpSync(src, dst, { recursive: true });
}

// Screenshots must be real renders of the game: 3 or 4 images, no more.
function checkScreenshots() {
  const dir = join(repoRoot, 'screenshots');
  const shots = readdirSync(dir).filter((f) => /\.(png|jpe?g)$/i.test(f) && !f.startsWith('.'));
  if (shots.length < 3 || shots.length > 4) {
    throw new Error(`main.ts: screenshots/ holds ${shots.length} images, need 3 or 4`);
  }
  return shots.sort();
}

function main() {
  mkdirSync(outDir, { recursive: true });
  // Start clean so a stale file from an earlier run can never leak in.
  for (const entry of readdirSync(outDir)) {
    const p = join(outDir, entry);
    rmSync(p, { recursive: true, force: true });
  }
  copyTree('game');
  copyTree('screenshots');
  const shots = checkScreenshots();
  const dossier = buildDossier(outDir, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
  });
  writeFileSync(join(outDir, 'dossier.json'), dossier);
  console.log(`Emberfall Tactics: wrote ${outDir} (dossier.json ${dossier.length} bytes, screenshots: ${shots.join(', ')}).`);
}

try {
  main();
} catch (err) {
  console.error(`main.ts: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}
