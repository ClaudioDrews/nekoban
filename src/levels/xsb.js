/**
 * XSB (ASCII Sokoban) parsing and serialisation.
 */
import { t } from "../i18n/index.js";
class LevelParseError extends Error {
  constructor(message, snippet) {
    super(message);
    this.snippet = snippet;
    this.name = "LevelParseError";
  }
}

function trimCommonIndent(lines) {
  let indent = Infinity;
  let width = -Infinity;
  for (const line of lines) {
    if (line.trim()) {
      indent = Math.min(indent, line.length - line.trimStart().length);
      width = Math.max(width, line.trimEnd().length);
    }
  }
  if (width < indent) {
    return lines;
  } else {
    return lines.map((line) => (line.length ? line.slice(indent, width) : line));
  }
}

export function parseLevel(name, rawLines) {
  // Blank lines around the level are dropped; blank lines inside it are kept,
  // because they are real rows of the map (an empty corridor between two
  // areas) and dropping them shifts every row below.
  const raw = rawLines.map((line) => line.replace(/\r/g, ""));
  const hasContent = (line) => line.trim().length > 0 || line.includes("#");
  let first = 0;
  let last = raw.length - 1;
  while (first <= last && !hasContent(raw[first])) {
    first++;
  }
  while (last >= first && !hasContent(raw[last])) {
    last--;
  }
  const lines = trimCommonIndent(first <= last ? raw.slice(first, last + 1) : []);
  if (!lines.length) {
    throw new LevelParseError(t("xsb.empty"), name);
  }
  const height = lines.length;
  const width = Math.max(...lines.map((line) => line.length));
  const walls = new Uint8Array(width * height);
  const targets = new Uint8Array(width * height);
  const boxes = [];
  let player = -1;
  for (let y = 0; y < height; y++) {
    const line = lines[y];
    for (let x = 0; x < width; x++) {
      const ch = line[x] ?? " ";
      const cell = y * width + x;
      switch (ch) {
        case "#":
          walls[cell] = 1;
          break;
        case ".":
          targets[cell] = 1;
          break;
        case "$":
          boxes.push(cell);
          break;
        case "*":
          targets[cell] = 1;
          boxes.push(cell);
          break;
        case "@":
          player = cell;
          break;
        case "+":
          targets[cell] = 1;
          player = cell;
          break;
      }
    }
  }
  if (player < 0) {
    throw new LevelParseError(t("xsb.noPlayer"), name);
  }
  if (boxes.length === 0) {
    throw new LevelParseError(t("xsb.noBoxes"), name);
  }
  if (targets.reduce((sum, v) => sum + v, 0) < boxes.length) {
    throw new LevelParseError(t("xsb.tooFewTargets"), name);
  }
  return {
    name,
    width,
    height,
    walls,
    targets,
    boxes,
    player,
  };
}

export function levelToXsb(level) {
  const boxSet = new Set(level.boxes);
  const rows = [];
  let maxLen = 0;
  for (let y = 0; y < level.height; y++) {
    let row = "";
    for (let x = 0; x < level.width; x++) {
      const cell = y * level.width + x;
      const isWall = level.walls[cell] === 1;
      const isTarget = level.targets[cell] === 1;
      const isBox = boxSet.has(cell);
      if (isBox) {
        // A box and the player on the same cell cannot be written in XSB. Keep
        // the box: the result then fails to parse (no player) instead of
        // silently losing a box.
        row += isTarget ? "*" : "$";
      } else if (level.player === cell) {
        row += isTarget ? "+" : "@";
      } else if (isWall) {
        row += "#";
      } else if (isTarget) {
        row += ".";
      } else {
        row += " ";
      }
    }
    rows.push(row);
    const trimmed = row.replace(/\s+$/, "");
    if (trimmed.length > maxLen) {
      maxLen = trimmed.length;
    }
  }
  return rows.map((row) => row.slice(0, maxLen)).join(`
`);
}
