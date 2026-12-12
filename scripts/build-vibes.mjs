#!/usr/bin/env node
/**
 * Builds the Game Vibes version of Nekoban: Omarchy's Game Vibes launcher
 * lists every game in ~/Games/vibes/<name>/ (an index.html opened from disk,
 * and an icon.svg).
 *
 * The page is the offline build (docs/nekoban-offline.html), which already
 * opens from disk with nothing fetched; the Game Vibes behaviour in it
 * switches on only when Game Vibes opens it with #palette=. This script gives
 * it the title and description Game Vibes shows in its list, writes it with
 * the icon to vibes/. --install copies both to ~/Games/vibes/nekoban/, and
 * --out <dir> to another folder, such as the omarchy-nekoban-game repository
 * that Omarchy users install the game from.
 *
 *   node scripts/build-vibes.mjs [--install] [--out <dir>]
 *
 * Run `npm run build` (or build:offline) first.
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = join(root, "docs", "nekoban-offline.html");
const outDir = join(root, "vibes");
const iconSource = join(root, "scripts", "vibes-icon.svg");
const NAME = "nekoban";
// What Game Vibes shows under the name. Game Vibes reads it from the file, so
// it is written here, in English, like the rest of its list.
const DESCRIPTION = "Push every box onto a target with Neko the cat: 44,000 Sokoban levels";

if (!existsSync(source)) {
  console.error(`${source} is missing: run npm run build first.`);
  process.exit(1);
}

let html = readFileSync(source, "utf8");
const escaped = DESCRIPTION.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
const descriptionTag = /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/;
if (!descriptionTag.test(html)) {
  console.error("The offline page has no description meta to replace.");
  process.exit(1);
}
// Game Vibes reads the description with a one-line pattern: keep it on one line.
html = html.replace(descriptionTag, `<meta name="description" content="${escaped}" />`);
if (!/<title>Nekoban<\/title>/.test(html)) {
  console.error("The offline page has no <title>Nekoban</title>.");
  process.exit(1);
}

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "index.html"), html);
copyFileSync(iconSource, join(outDir, "icon.svg"));
console.log(`vibes/index.html (${(html.length / 1024 / 1024).toFixed(1)} MB) and vibes/icon.svg`);

const outIndex = process.argv.indexOf("--out");
if (outIndex >= 0) {
  const dir = process.argv[outIndex + 1];
  if (!dir) {
    console.error("--out needs a folder.");
    process.exit(1);
  }
  const target = resolve(dir);
  mkdirSync(target, { recursive: true });
  copyFileSync(join(outDir, "index.html"), join(target, "index.html"));
  copyFileSync(join(outDir, "icon.svg"), join(target, "icon.svg"));
  console.log(`Copied to ${target}`);
}

if (process.argv.includes("--install")) {
  const target = join(homedir(), "Games", "vibes", NAME);
  mkdirSync(target, { recursive: true });
  copyFileSync(join(outDir, "index.html"), join(target, "index.html"));
  copyFileSync(join(outDir, "icon.svg"), join(target, "icon.svg"));
  console.log(`Installed in ${target}`);
}
