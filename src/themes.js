/**
 * Themes: built-in sprite sheets, custom (AI-generated) themes, image loading
 * and sheet normalisation. A theme has two sheets: tiles (4×2) and Neko (4×8).
 */
import { getCustomThemes } from "./storage.js";
import candyTiles from "./assets/themes/candy-tiles.png";
import candyNeko from "./assets/themes/candy-neko.png";
import classicTiles from "./assets/themes/classic-tiles.png";
import classicNeko from "./assets/themes/classic-neko.png";
import guideTilesImage from "./assets/guides/guide-tiles.png";
import guideNekoImage from "./assets/guides/guide-neko.png";
import lavaTiles from "./assets/themes/lava-tiles.png";
import lavaNeko from "./assets/themes/lava-neko.png";
import minimalTiles from "./assets/themes/minimal-tiles.png";
import minimalNeko from "./assets/themes/minimal-neko.png";
import neonTiles from "./assets/themes/neon-tiles.png";
import neonNeko from "./assets/themes/neon-neko.png";
import spaceTiles from "./assets/themes/space-tiles.png";
import spaceNeko from "./assets/themes/space-neko.png";

const TILE_COLS = 4;
const TILE_ROWS = 2;
const NEKO_COLS = 4;
const NEKO_ROWS = 8;

export var Tile = ((Tile) => {
  Tile[(Tile.Floor = 0)] = "Floor";
  Tile[(Tile.Wall = 1)] = "Wall";
  Tile[(Tile.Target = 2)] = "Target";
  Tile[(Tile.Box = 3)] = "Box";
  Tile[(Tile.BoxOnTarget = 4)] = "BoxOnTarget";
  Tile[(Tile.Player = 5)] = "Player";
  Tile[(Tile.PlayerOnTarget = 6)] = "PlayerOnTarget";
  Tile[(Tile.WallVariant = 7)] = "WallVariant";
  return Tile;
})(Tile || {});

const BUILTIN_THEMES = [
  {
    id: "classic",
    name: "Clássico",
    image: classicTiles,
    character: classicNeko,
    cols: 4,
    rows: 2,
    tileSize: 64,
    charTileSize: 32,
  },
  {
    id: "neon",
    name: "Neon",
    image: neonTiles,
    character: neonNeko,
    cols: 4,
    rows: 2,
    tileSize: 64,
    charTileSize: 32,
  },
  {
    id: "candy",
    name: "Candy",
    image: candyTiles,
    character: candyNeko,
    cols: 4,
    rows: 2,
    tileSize: 64,
    charTileSize: 32,
  },
  {
    id: "space",
    name: "Espaço",
    image: spaceTiles,
    character: spaceNeko,
    cols: 4,
    rows: 2,
    tileSize: 64,
    charTileSize: 32,
  },
  {
    id: "lava",
    name: "Lava",
    image: lavaTiles,
    character: lavaNeko,
    cols: 4,
    rows: 2,
    tileSize: 64,
    charTileSize: 32,
  },
  {
    id: "minimal",
    name: "Minimal",
    image: minimalTiles,
    character: minimalNeko,
    cols: 4,
    rows: 2,
    tileSize: 64,
    charTileSize: 32,
  },
];

export const GUIDE_TILES = guideTilesImage;
export const GUIDE_NEKO = guideNekoImage;

function resolveAssetUrl(url) {
  try {
    return new URL(url, document.baseURI).href;
  } catch {
    return url;
  }
}

function customThemes() {
  return getCustomThemes().map((theme) => ({
    id: theme.id,
    name: theme.name,
    image: theme.image,
    character: theme.character,
    cols: TILE_COLS,
    rows: TILE_ROWS,
    tileSize: 64,
    charTileSize: 32,
    custom: true,
  }));
}

export function allThemes() {
  return [...BUILTIN_THEMES, ...customThemes()];
}

export function getTheme(id) {
  return allThemes().find((theme) => theme.id === id) ?? BUILTIN_THEMES[0];
}

const imageCache = new Map();

export function loadThemeImage(theme) {
  const src = theme.image.startsWith("data:") ? theme.image : resolveAssetUrl(theme.image);
  const cached = imageCache.get(src);
  if (cached && cached.complete && cached.naturalWidth > 0) {
    return Promise.resolve(cached);
  } else {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        imageCache.set(src, img);
        resolve(img);
      };
      img.onerror = () => reject(new Error(`Não foi possível carregar o tema "${theme.name}"`));
      img.src = src;
    });
  }
}

export function preloadTheme(theme) {
  loadThemeImage(theme).catch(() => {});
  loadCharacterSheet(theme).catch(() => {});
}

export function loadCharacterSheet(theme) {
  if (!theme.character) {
    return Promise.resolve(null);
  }
  const src = theme.character.startsWith("data:")
    ? theme.character
    : resolveAssetUrl(theme.character);
  const cached = imageCache.get(src);
  if (cached && cached.complete && cached.naturalWidth > 0) {
    return Promise.resolve(cached);
  } else {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        imageCache.set(src, img);
        resolve(img);
      };
      img.onerror = () =>
        reject(new Error(`Não foi possível carregar o personagem do tema "${theme.name}"`));
      img.src = src;
    });
  }
}

async function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Falha ao carregar a imagem gerada"));
    img.src = src;
  });
}

async function normalizeSheet(src, cols, rows) {
  const img = await loadImage(src);
  const cellW = Math.floor(img.naturalWidth / cols);
  const cellH = Math.floor(img.naturalHeight / rows);
  const canvas = document.createElement("canvas");
  canvas.width = cellW * cols;
  canvas.height = cellH * rows;
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      ctx.drawImage(
        img,
        col * cellW,
        row * cellH,
        cellW,
        cellH,
        col * cellW,
        row * cellH,
        cellW,
        cellH,
      );
    }
  }
  return canvas.toDataURL("image/png");
}

export async function drawThemePreview(theme, canvas) {
  const cols = TILE_COLS;
  const rows = TILE_ROWS;
  const cell = 32;
  canvas.width = cols * cell;
  canvas.height = rows * cell;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return;
  }
  const tiles = await loadThemeImage(theme).catch(() => null);
  if (tiles) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(
      tiles,
      0,
      0,
      tiles.naturalWidth,
      tiles.naturalHeight,
      0,
      0,
      canvas.width,
      canvas.height,
    );
  }
  ctx.drawImage(canvas, 0, 0, cell, cell, cell, cell, cell, cell);
  ctx.drawImage(canvas, cell * 2, 0, cell, cell, cell * 3, cell, cell, cell);
  const sheet = await loadCharacterSheet(theme).catch(() => null);
  if (sheet) {
    const fw = sheet.naturalWidth / NEKO_COLS;
    const fh = sheet.naturalHeight / NEKO_ROWS;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sheet, 0, 0, fw, fh, cell, cell, cell, cell);
    ctx.drawImage(sheet, 0, 0, fw, fh, cell * 3, cell, cell, cell);
  }
}

export async function normalizeTileSheet(src) {
  return normalizeSheet(src, TILE_COLS, TILE_ROWS);
}

export async function normalizeNekoSheet(src) {
  return normalizeSheet(src, NEKO_COLS, NEKO_ROWS);
}
