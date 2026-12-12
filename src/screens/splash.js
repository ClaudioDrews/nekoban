/**
 * Opening screen: a title card in the spirit of 16-bit console intros. Crates
 * drop into a pile, the logo lands above it, and Neko runs in and jumps on
 * top. Any key, click or tap opens the game.
 *
 * Everything is drawn from the current theme's sprite sheets, so the opening
 * matches the theme and needs nothing beyond what the game already bundles
 * (it works in the offline file).
 */
import { t } from "../i18n/index.js";
import { el } from "../dom.js";
import { playSound } from "../game/sound.js";
import { Tile, getTheme, loadCharacterSheet, loadThemeImage } from "../themes.js";
import { canLeave, inGameVibes, leaveToGameVibes, mix, palette } from "../vibes.js";

const SHEET_COLS = 4;
const SHEET_ROWS = 8;
const WALK_RIGHT = [
  [3, 2],
  [3, 3],
];
const POSE_SIT = [0, 0];
const POSE_SIT_TAIL = [0, 1];
const POSE_HAPPY = [1, 3];

// Timeline, in milliseconds from the start.
const CRATE_START = 150;
const CRATE_STAGGER = 120;
const CRATE_FALL = 430;
const LOGO_START = 950;
const LOGO_DURATION = 520;
const RUN_START = 1500;
const RUN_SPEED = 7; // tiles per second
const JUMP_DURATION = 520;
const HAPPY_DURATION = 900;
const PROMPT_START = 1900;
const FADE_OUT = 280;
/** A moment after which every animation above has finished. */
const SETTLED = 6000;

/** The pile under the logo: [column offset from the centre, row from the ground]. */
const PILE = [
  [-1.5, 0],
  [-0.5, 0],
  [0.5, 0],
  [-1, 1],
  [0, 1],
  [-0.5, 2],
];

/** The scene's own colours: a dusk sky, a golden logo and a red ribbon. */
const DUSK = {
  sky: ["#120f33", "#3b2370", "#c4527a"],
  star: "#ffffff",
  sun: ["#ffe27a", "#ff5f6d"],
  haze: ["rgba(70, 38, 112, 0.78)", "rgba(96, 44, 110, 0.5)"],
  logo: ["#fff2a8", "#ffd24a", "#ffb02e", "#ff7a2e"],
  logoShadow: "#0b0820",
  logoOutline: "#1a1033",
  logoShine: "#fff8d8",
  ribbon: "#e0445a",
  ribbonText: "#ffffff",
  spark: ["#fff2a8", "#7fd3ff"],
};

/** The same scene in the desktop's palette, for Game Vibes. */
function paletteColours() {
  const p = palette;
  const light = p.mode === "light";
  const horizon = mix(p.background, p.magenta, light ? 0.35 : 0.55);
  const middle = mix(p.background, p.blue, light ? 0.18 : 0.3);
  const ink = light ? p.foreground : mix(p.background, "#000000", 0.4);
  const hazeOf = (color, amount) => {
    const n = parseInt(color.slice(1), 16);
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${amount})`;
  };
  return {
    sky: [p.background, middle, horizon],
    star: light ? mix(p.background, p.foreground, 0.35) : p.foreground,
    sun: [p.yellow, p.red],
    haze: [hazeOf(middle, 0.8), hazeOf(horizon, 0.55)],
    logo: [mix(p.yellow, "#ffffff", 0.55), p.yellow, mix(p.yellow, p.orange, 0.5), p.orange],
    logoShadow: mix(ink, "#000000", 0.3),
    logoOutline: ink,
    logoShine: mix(p.yellow, "#ffffff", 0.75),
    ribbon: p.red,
    ribbonText: light ? p.background : "#ffffff",
    spark: [p.yellow, p.cyan],
  };
}

const easeOutBack = (x) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};
const clamp01 = (x) => Math.max(0, Math.min(1, x));

/** Deterministic pseudo-random numbers, so the skyline is the same every time. */
function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/**
 * Shows the opening screen over the app. Calls onDone once it has been
 * dismissed and removed.
 */
export function showSplash({ settings, onDone }) {
  const C = inGameVibes ? paletteColours() : DUSK;
  const reduceMotion = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const touch = globalThis.matchMedia?.("(pointer: coarse)").matches;
  const canvas = el("canvas", {
    class: "splash-canvas",
    "aria-hidden": "true",
  });
  const prompt = el("div", {
    class: "splash-prompt",
    text: touch ? t("splash.tap") : t("splash.pressKey"),
  });
  const root = el(
    "div",
    {
      class: "splash",
      role: "dialog",
      "aria-modal": "true",
      "aria-label": t("splash.label"),
      tabindex: "-1",
    },
    canvas,
    prompt,
    // Opened from Game Vibes, the title screen's Escape goes back to its list.
    canLeave()
      ? el("div", {
          class: "splash-leave",
          text: t("vibes.splashLeave"),
        })
      : null,
  );
  document.body.append(root);
  const previousFocus = document.activeElement;
  root.focus();

  const theme = getTheme(settings.themeId);
  let tiles = null;
  let neko = null;
  loadThemeImage(theme)
    .then((image) => (tiles = image))
    .catch(() => {});
  Promise.resolve(theme.ready)
    .then(() => loadCharacterSheet(theme))
    .then((sheet) => (neko = sheet))
    .catch(() => {});

  const ctx = canvas.getContext("2d");
  let width = 0;
  let height = 0;
  let tile = 0;
  let stars = [];
  const resize = () => {
    const ratio = Math.min(globalThis.devicePixelRatio || 1, 2);
    width = root.clientWidth;
    height = root.clientHeight;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    // The pile and Neko take five tiles of height; the logo gets the rest.
    tile = Math.max(28, Math.floor(Math.min(width / 7.5, height / 9.5)));
    const random = seeded(7);
    stars = Array.from({ length: 60 }, () => ({
      x: random(),
      y: random() * 0.6,
      r: 0.6 + random() * 1.4,
      phase: random() * Math.PI * 2,
    }));
  };
  resize();
  globalThis.addEventListener("resize", resize);

  const drawTile = (index, x, y, size, alpha = 1, target = ctx) => {
    const ctx = target;
    ctx.globalAlpha = alpha;
    if (tiles) {
      const tw = tiles.naturalWidth / (theme.cols || 4);
      const th = tiles.naturalHeight / (theme.rows || 2);
      const sx = (index % (theme.cols || 4)) * tw;
      const sy = Math.floor(index / (theme.cols || 4)) * th;
      ctx.drawImage(tiles, sx, sy, tw, th, Math.round(x), Math.round(y), Math.ceil(size), Math.ceil(size));
    } else {
      ctx.fillStyle = index === Tile.Box ? "#b7793a" : "#3a3f55";
      ctx.fillRect(x, y, size, size);
    }
    ctx.globalAlpha = 1;
  };

  const drawNeko = (frame, x, y, size) => {
    if (!neko) {
      drawTile(Tile.Player, x, y, size);
      return;
    }
    const fw = neko.naturalWidth / SHEET_COLS;
    const fh = neko.naturalHeight / SHEET_ROWS;
    ctx.drawImage(neko, frame[1] * fw, frame[0] * fh, fw, fh, Math.round(x), Math.round(y), size, size);
  };

  // Rows of crates far behind, scrolling left at two speeds. Each row is drawn
  // on its own canvas and tinted with the haze colour, so it reads as a solid,
  // faded silhouette instead of crates showing through one another.
  const layer = document.createElement("canvas");
  const layerCtx = layer.getContext("2d");
  const skyline = (seed, scale, speed, haze, now, groundY) => {
    const ratio = canvas.width / Math.max(1, width);
    if (layer.width !== canvas.width || layer.height !== canvas.height) {
      layer.width = canvas.width;
      layer.height = canvas.height;
    }
    layerCtx.setTransform(1, 0, 0, 1, 0, 0);
    layerCtx.clearRect(0, 0, layer.width, layer.height);
    layerCtx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const size = tile * scale;
    const random = seeded(seed);
    const columns = Math.ceil(width / size) + 2;
    const heights = Array.from({ length: 64 }, () => 1 + Math.floor(random() * 3));
    const shift = reduceMotion ? 0 : ((now / 1000) * speed * size) % (heights.length * size);
    const first = Math.floor(shift / size);
    for (let c = 0; c < columns; c++) {
      const column = (first + c) % heights.length;
      const x = c * size - (shift % size);
      for (let r = 0; r < heights[column]; r++) {
        drawTile(Tile.Box, x, groundY - (r + 1) * size, size, 1, layerCtx);
      }
    }
    layerCtx.globalCompositeOperation = "source-atop";
    layerCtx.fillStyle = haze;
    layerCtx.fillRect(0, 0, width, height);
    layerCtx.globalCompositeOperation = "source-over";
    ctx.drawImage(layer, 0, 0, width, height);
  };

  const drawLogo = (now, cx, cy, maxWidth, maxHeight) => {
    const fontSize = Math.min(maxWidth / 5.2, maxHeight * 0.62);
    const progress = clamp01((now - LOGO_START) / LOGO_DURATION);
    if (progress <= 0) {
      return fontSize;
    }
    const scale = 2.4 - 1.4 * easeOutBack(progress);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    ctx.globalAlpha = clamp01(progress * 2.5);
    ctx.font = `900 ${fontSize}px system-ui, "Segoe UI", Roboto, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const text = "NEKOBAN";
    ctx.lineJoin = "round";
    // Drop shadow, dark outline, then the gradient face with a light top edge.
    ctx.fillStyle = C.logoShadow;
    ctx.fillText(text, fontSize * 0.07, fontSize * 0.09);
    ctx.lineWidth = fontSize * 0.16;
    ctx.strokeStyle = C.logoOutline;
    ctx.strokeText(text, 0, 0);
    const face = ctx.createLinearGradient(0, -fontSize * 0.5, 0, fontSize * 0.5);
    face.addColorStop(0, C.logo[0]);
    face.addColorStop(0.45, C.logo[1]);
    face.addColorStop(0.55, C.logo[2]);
    face.addColorStop(1, C.logo[3]);
    ctx.fillStyle = face;
    ctx.fillText(text, 0, 0);
    ctx.lineWidth = Math.max(1, fontSize * 0.025);
    ctx.strokeStyle = C.logoShine;
    ctx.globalAlpha *= 0.55;
    ctx.strokeText(text, 0, -fontSize * 0.02);
    ctx.restore();
    // The tagline on a ribbon, once the logo has landed.
    const ribbon = clamp01((now - LOGO_START - LOGO_DURATION) / 300);
    if (ribbon > 0) {
      const tagSize = Math.max(11, Math.min(fontSize * 0.2, 20));
      ctx.save();
      ctx.font = `700 ${tagSize}px system-ui, "Segoe UI", Roboto, sans-serif`;
      const tagline = t("home.tagline");
      const tagWidth = ctx.measureText(tagline).width + tagSize * 2;
      const ry = cy + fontSize * 0.62;
      const rw = tagWidth * ribbon;
      ctx.fillStyle = C.ribbon;
      ctx.beginPath();
      ctx.moveTo(cx - rw / 2 - tagSize * 0.6, ry);
      ctx.lineTo(cx + rw / 2 + tagSize * 0.6, ry);
      ctx.lineTo(cx + rw / 2, ry + tagSize * 1.7);
      ctx.lineTo(cx - rw / 2, ry + tagSize * 1.7);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = ribbon;
      ctx.fillStyle = C.ribbonText;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(tagline, cx, ry + tagSize * 0.85);
      ctx.restore();
    }
    return fontSize;
  };

  let sparks = [];
  let sparked = false;
  const burst = (x, y) => {
    const random = seeded(3);
    sparks = Array.from({ length: 22 }, (_, i) => {
      const angle = (i / 22) * Math.PI * 2 + random() * 0.3;
      const speed = tile * (2.5 + random() * 2.5);
      return {
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed * 0.6,
        hue: random() < 0.5 ? C.spark[0] : C.spark[1],
      };
    });
  };

  const start = performance.now();
  let frameId = 0;
  let last = start;
  const draw = (stamp) => {
    const now = reduceMotion ? SETTLED : stamp - start;
    const dt = Math.min(0.05, (stamp - last) / 1000);
    last = stamp;
    const groundY = height - tile;
    const cx = width / 2;

    // Sky: dusk gradient, twinkling stars and a striped sun on the horizon.
    const sky = ctx.createLinearGradient(0, 0, 0, groundY);
    sky.addColorStop(0, C.sky[0]);
    sky.addColorStop(0.55, C.sky[1]);
    sky.addColorStop(1, C.sky[2]);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);
    for (const star of stars) {
      ctx.globalAlpha = 0.35 + 0.35 * Math.sin(star.phase + stamp / 700);
      ctx.fillStyle = C.star;
      ctx.fillRect(star.x * width, star.y * groundY, star.r, star.r);
    }
    ctx.globalAlpha = 1;
    const sunR = Math.min(width, height) * 0.22;
    const sunY = groundY - tile * 1.2;
    const sun = ctx.createLinearGradient(0, sunY - sunR, 0, sunY + sunR);
    sun.addColorStop(0, C.sun[0]);
    sun.addColorStop(1, C.sun[1]);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, sunY, sunR, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = sun;
    ctx.fillRect(cx - sunR, sunY - sunR, sunR * 2, sunR * 2);
    ctx.fillStyle = C.sky[1];
    for (let i = 0; i < 6; i++) {
      const band = sunY + sunR * (0.1 + i * 0.16);
      ctx.fillRect(cx - sunR, band, sunR * 2, 2 + i * 1.5);
    }
    ctx.restore();

    skyline(11, 0.45, 0.35, C.haze[0], now, groundY);
    skyline(29, 0.7, 0.8, C.haze[1], now, groundY);

    // Ground: a row of wall tiles across the bottom.
    for (let x = 0; x < width; x += tile) {
      drawTile(Tile.Wall, x, groundY, tile);
    }

    // The pile: each crate drops in turn and bounces once.
    PILE.forEach(([column, row], i) => {
      const begin = CRATE_START + i * CRATE_STAGGER;
      const p = clamp01((now - begin) / CRATE_FALL);
      if (p <= 0) {
        return;
      }
      const restY = groundY - (row + 1) * tile;
      const fall = p < 0.75 ? Math.pow(p / 0.75, 2) : 1 - Math.sin(((p - 0.75) / 0.25) * Math.PI) * 0.06;
      const y = -tile + (restY + tile) * fall;
      drawTile(Tile.Box, cx + column * tile, y, tile);
    });

    // Neko: runs in from the left, jumps onto the top crate and sits there.
    const topX = cx - 0.5 * tile;
    const topY = groundY - 4 * tile;
    const runFrom = -tile;
    const runTo = cx - 2.9 * tile;
    const runTime = ((runTo - runFrom) / (RUN_SPEED * tile)) * 1000;
    const jumpStart = RUN_START + runTime;
    const landed = jumpStart + JUMP_DURATION;
    if (now >= RUN_START && now < jumpStart) {
      const x = runFrom + ((now - RUN_START) / runTime) * (runTo - runFrom);
      drawNeko(WALK_RIGHT[Math.floor(now / 90) % 2], x, groundY - tile, tile);
    } else if (now >= jumpStart && now < landed) {
      const p = (now - jumpStart) / JUMP_DURATION;
      const x = runTo + (topX - runTo) * p;
      const y = groundY - tile + (topY - (groundY - tile)) * p - Math.sin(p * Math.PI) * tile * 1.3;
      drawNeko(WALK_RIGHT[1], x, y, tile);
    } else if (now >= landed) {
      const frame =
        now < landed + HAPPY_DURATION
          ? POSE_HAPPY
          : Math.floor(stamp / 260) % 6 < 3
            ? POSE_SIT_TAIL
            : POSE_SIT;
      drawNeko(frame, topX, topY, tile);
    }

    // The logo, with a shake and a burst of sparks when it lands.
    const logoBottom = topY - tile * 0.2;
    const logoCy = Math.max(tile * 0.9, logoBottom * 0.42);
    let shakeX = 0;
    const landedAt = LOGO_START + LOGO_DURATION;
    if (!reduceMotion && now >= landedAt && now < landedAt + 260) {
      shakeX = Math.sin((now - landedAt) / 18) * tile * 0.06 * (1 - (now - landedAt) / 260);
    }
    if (!sparked && now >= landedAt) {
      sparked = true;
      if (!reduceMotion) {
        burst(cx, logoCy);
      }
    }
    const fontSize = drawLogo(now, cx + shakeX, logoCy, width * 0.92, logoBottom * 0.7);
    // "Press any key" sits in the gap between the ribbon and Neko.
    const ribbonBottom = logoCy + fontSize * 0.62 + Math.max(11, Math.min(fontSize * 0.2, 20)) * 1.7;
    const promptTop = Math.round((ribbonBottom + topY) / 2 - 10);
    if (prompt.style.top !== `${promptTop}px`) {
      prompt.style.top = `${promptTop}px`;
    }
    sparks = sparks.filter((spark) => {
      spark.x += spark.vx * dt;
      spark.y += spark.vy * dt;
      spark.vx *= 0.95;
      spark.vy = spark.vy * 0.95 + tile * 3 * dt;
      const life = 1 - (now - landedAt) / 900;
      if (life <= 0) {
        return false;
      }
      ctx.globalAlpha = life;
      ctx.fillStyle = spark.hue;
      const s = Math.max(2, tile * 0.08);
      ctx.fillRect(spark.x - s / 2, spark.y - s / 2, s, s);
      return true;
    });
    ctx.globalAlpha = 1;

    if (now >= PROMPT_START) {
      root.classList.add("ready");
    }
    frameId = requestAnimationFrame(draw);
  };
  frameId = requestAnimationFrame(draw);

  let closing = false;
  const close = () => {
    if (closing) {
      return;
    }
    closing = true;
    playSound("win", settings.soundEnabled);
    root.classList.add("closing");
    globalThis.setTimeout(
      () => {
        cancelAnimationFrame(frameId);
        globalThis.removeEventListener("resize", resize);
        globalThis.removeEventListener("keydown", onKey, true);
        root.remove();
        if (previousFocus?.isConnected && previousFocus !== document.body) {
          previousFocus.focus();
        }
        onDone?.();
      },
      // Kept even without motion: the tap that closed it must end on it, not on the menu.
      FADE_OUT,
    );
  };
  // Every key belongs to the opening screen while it is up, so nothing reaches
  // the menu behind it; modifier keys alone do not start the game.
  const onKey = (event) => {
    if (["Shift", "Control", "Alt", "Meta"].includes(event.key) || event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (event.key === "Escape" && leaveToGameVibes()) {
      return;
    }
    if (!event.repeat) {
      close();
    }
  };
  globalThis.addEventListener("keydown", onKey, true);
  root.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    close();
  });
}
