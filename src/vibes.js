/**
 * Game Vibes support. Omarchy's Game Vibes launcher opens a game as
 * `index.html#palette=<the desktop theme as JSON>` and expects it to follow
 * that palette and to give the way back to its list (`history.back()`).
 *
 * Everything here switches on only when the page was opened that way, so the
 * web and offline versions behave exactly as before.
 */

function hashParam(name) {
  try {
    return new URLSearchParams(globalThis.location?.hash.slice(1) ?? "").get(name);
  } catch {
    return null;
  }
}

const rawPalette = hashParam("palette");

/** True when Game Vibes opened the game. */
export const inGameVibes = rawPalette !== null;

/** Stand-in colours for keys the palette leaves out (the Game Vibes template's). */
const FALLBACK = {
  mode: "dark",
  background: "#1a1b26",
  foreground: "#a9b1d6",
  accent: "#7aa2f7",
  muted: "#414868",
  red: "#f7768e",
  green: "#9ece6a",
  yellow: "#e0af68",
  blue: "#7aa2f7",
  magenta: "#ad8ee6",
  cyan: "#449dab",
  orange: "#eb927b",
};

function parsePalette(raw) {
  let given = {};
  try {
    given = JSON.parse(raw ?? "{}") ?? {};
  } catch {}
  const palette = { ...FALLBACK };
  for (const key of Object.keys(FALLBACK)) {
    const value = given[key];
    if (key === "mode" ? value === "light" || value === "dark" : /^#[0-9a-f]{6}$/i.test(value ?? "")) {
      palette[key] = value;
    }
  }
  return palette;
}

/** The desktop's palette, or the stand-in colours outside Game Vibes. */
export const palette = parsePalette(rawPalette);

/**
 * Whether there is a Game Vibes list to go back to: it opens the game with
 * history, so a game opened on its own has none.
 */
export function canLeave() {
  return inGameVibes && history.length > 1;
}

/** Goes back to the Game Vibes list. Returns false when there is none. */
export function leaveToGameVibes() {
  if (!canLeave()) {
    return false;
  }
  history.back();
  return true;
}

function rgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function hex([r, g, b]) {
  return `#${[r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("")}`;
}

/** Mixes colour a toward colour b by amount (0 = a, 1 = b). */
export function mix(a, b, amount) {
  const ca = rgb(a);
  const cb = rgb(b);
  return hex(ca.map((v, i) => v + (cb[i] - v) * amount));
}

function alpha(color, amount) {
  const [r, g, b] = rgb(color);
  return `rgba(${r}, ${g}, ${b}, ${amount})`;
}

/** Relative luminance, to pick readable text on a colour. */
function luminance(color) {
  const [r, g, b] = rgb(color).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Puts the palette into the interface's colour variables and marks the page
 * with the `vibes` class (and `vibes-light` in a light theme), for the few
 * styles that need more than the variables.
 */
export function applyPalette() {
  if (!inGameVibes) {
    return;
  }
  const p = palette;
  const root = document.documentElement;
  const vars = {
    "--bg": p.background,
    "--bg-soft": mix(p.background, p.foreground, 0.04),
    "--card": mix(p.background, p.foreground, 0.07),
    "--card-2": mix(p.background, p.foreground, 0.13),
    "--line": alpha(p.foreground, 0.14),
    "--line-strong": alpha(p.foreground, 0.26),
    "--text": p.foreground,
    "--muted": mix(p.foreground, p.background, 0.38),
    "--accent": p.accent,
    "--accent-ink": luminance(p.accent) > 0.4 ? "#111111" : "#ffffff",
    "--accent-2": p.blue,
    "--danger": p.red,
    "--ok": p.green,
    "--hud-bg": alpha(p.background, 0.78),
    // The home screen's logo gradient.
    "--logo-a": p.mode === "light" ? p.orange : p.yellow,
    "--logo-b": p.mode === "light" ? p.red : p.orange,
  };
  for (const [name, value] of Object.entries(vars)) {
    root.style.setProperty(name, value);
  }
  root.classList.add("vibes");
  root.classList.toggle("vibes-light", p.mode === "light");
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", p.background);
  document.querySelector('meta[name="color-scheme"]')?.setAttribute("content", p.mode);
}

/** The Omarchy theme's id: the default theme in Game Vibes. */
export const OMARCHY_THEME_ID = "omarchy";

const TILE = 64;

/**
 * The Omarchy theme's tile sheet (4×2 tiles of 64 px, in the order of the Tile
 * enum: floor, wall, target, box, box on target, player, player on target,
 * wall variant), drawn from the palette.
 */
function drawOmarchyTiles() {
  const p = palette;
  const canvas = document.createElement("canvas");
  canvas.width = TILE * 4;
  canvas.height = TILE * 2;
  const ctx = canvas.getContext("2d");
  const at = (index) => [(index % 4) * TILE, Math.floor(index / 4) * TILE];
  const floorA = mix(p.background, p.foreground, 0.05);
  const floorB = mix(p.background, p.foreground, 0.08);
  const wallFace = mix(p.background, p.muted, 0.85);
  const wallLight = mix(wallFace, p.foreground, 0.22);
  const wallDark = mix(wallFace, p.background, 0.55);

  // Floor: a quiet two-tone checker.
  {
    const [x, y] = at(0);
    ctx.fillStyle = floorA;
    ctx.fillRect(x, y, TILE, TILE);
    ctx.fillStyle = floorB;
    ctx.fillRect(x, y, TILE / 2, TILE / 2);
    ctx.fillRect(x + TILE / 2, y + TILE / 2, TILE / 2, TILE / 2);
  }
  // Walls: a bevelled block; the variant is split into bricks.
  const wall = (index, bricks) => {
    const [x, y] = at(index);
    ctx.fillStyle = wallDark;
    ctx.fillRect(x, y, TILE, TILE);
    ctx.fillStyle = wallFace;
    ctx.fillRect(x + 3, y + 3, TILE - 6, TILE - 6);
    ctx.fillStyle = wallLight;
    ctx.fillRect(x + 3, y + 3, TILE - 6, 4);
    ctx.fillRect(x + 3, y + 3, 4, TILE - 6);
    if (bricks) {
      ctx.fillStyle = wallDark;
      ctx.fillRect(x + 3, y + TILE / 2 - 1, TILE - 6, 3);
      ctx.fillRect(x + TILE / 2 - 1, y + 3, 3, TILE / 2 - 4);
    }
  };
  wall(1, false);
  wall(7, true);
  // Target: a ring in the accent colour, drawn over the floor.
  const ring = (x, y, color, width) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(x + TILE / 2, y + TILE / 2, TILE * 0.22, 0, Math.PI * 2);
    ctx.stroke();
  };
  {
    const [x, y] = at(2);
    ring(x, y, p.accent, 6);
    ctx.fillStyle = alpha(p.accent, 0.35);
    ctx.beginPath();
    ctx.arc(x + TILE / 2, y + TILE / 2, TILE * 0.09, 0, Math.PI * 2);
    ctx.fill();
  }
  // Boxes: a framed crate with a cross brace; green with a glow once on a target.
  // Boxes and the player stand-ins carry their own floor: the board draws no
  // floor under them.
  const floorUnder = (index) => {
    const [x, y] = at(index);
    ctx.drawImage(canvas, 0, 0, TILE, TILE, x, y, TILE, TILE);
  };
  const crate = (index, face, glow) => {
    floorUnder(index);
    if (index === 4) {
      ctx.drawImage(canvas, at(2)[0], at(2)[1], TILE, TILE, at(4)[0], at(4)[1], TILE, TILE);
    }
    const [x, y] = at(index);
    const edge = mix(face, p.background, 0.55);
    const light = mix(face, "#ffffff", 0.25);
    const inset = 6;
    if (glow) {
      ctx.fillStyle = alpha(glow, 0.35);
      ctx.fillRect(x + 1, y + 1, TILE - 2, TILE - 2);
    }
    ctx.fillStyle = edge;
    ctx.fillRect(x + inset, y + inset, TILE - inset * 2, TILE - inset * 2);
    ctx.fillStyle = face;
    ctx.fillRect(x + inset + 4, y + inset + 4, TILE - (inset + 4) * 2, TILE - (inset + 4) * 2);
    ctx.fillStyle = light;
    ctx.fillRect(x + inset + 4, y + inset + 4, TILE - (inset + 4) * 2, 3);
    ctx.strokeStyle = edge;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x + inset + 6, y + inset + 6);
    ctx.lineTo(x + TILE - inset - 6, y + TILE - inset - 6);
    ctx.moveTo(x + TILE - inset - 6, y + inset + 6);
    ctx.lineTo(x + inset + 6, y + TILE - inset - 6);
    ctx.stroke();
  };
  crate(3, p.mode === "light" ? p.orange : p.yellow, null);
  crate(4, p.green, p.green);
  // Player stand-ins, used only until the cat sheet has loaded.
  for (const index of [5, 6]) {
    floorUnder(index);
    const [x, y] = at(index);
    if (index === 6) {
      ring(x, y, p.accent, 6);
    }
    ctx.fillStyle = p.foreground;
    ctx.beginPath();
    ctx.arc(x + TILE / 2, y + TILE / 2 + 4, TILE * 0.24, 0, Math.PI * 2);
    ctx.fill();
  }
  return canvas.toDataURL("image/png");
}

/**
 * Recolours a cat sheet into the palette: its darkest pixels become the
 * background colour and its lightest the foreground, so Neko reads well on the
 * board in dark and light themes alike.
 */
function recolourCat(source) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(img, 0, 0);
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const dark = rgb(palette.background);
      const light = rgb(palette.foreground);
      const px = data.data;
      for (let i = 0; i < px.length; i += 4) {
        if (!px[i + 3]) {
          continue;
        }
        const level = (0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]) / 255;
        // Mostly two tones, with the mid-tones kept for the details.
        const t = level < 0.35 ? level * 0.6 : 0.55 + (level - 0.35) * 0.69;
        px[i] = dark[0] + (light[0] - dark[0]) * t;
        px[i + 1] = dark[1] + (light[1] - dark[1]) * t;
        px[i + 2] = dark[2] + (light[2] - dark[2]) * t;
      }
      ctx.putImageData(data, 0, 0);
      resolve(canvas.toDataURL("image/png"));
    };
    img.onerror = () => reject(new Error("cat sheet"));
    img.src = source;
  });
}

/**
 * The Omarchy theme, drawn from the palette. Its cat starts as the given
 * sheet and is swapped for the recoloured one as soon as that is ready.
 */
export function createOmarchyTheme(name, catSheet) {
  const theme = {
    id: OMARCHY_THEME_ID,
    name,
    image: drawOmarchyTiles(),
    character: catSheet,
    cols: 4,
    rows: 2,
    tileSize: TILE,
    charTileSize: 32,
  };
  // Settles once the cat is recoloured (or the recolouring failed), for a
  // screen that wants the final cat from its first frame.
  theme.ready = recolourCat(catSheet)
    .then((url) => {
      theme.character = url;
    })
    .catch(() => {});
  return theme;
}
