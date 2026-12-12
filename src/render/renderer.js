/**
 * Canvas renderer: board, sprites, Neko, smooth movement, zoom/pan and the
 * visual effects (target glow, sparks, dust, bump shake, confetti, flash).
 * Sprites and the origin are snapped to device pixels to keep pixel art crisp.
 */
import { t } from "../i18n/index.js";
import { createCharacterState, drawCharacter } from "./character.js";
import { inGameVibes, palette } from "../vibes.js";
import { Tile } from "../themes.js";

// In Game Vibes the board sits on the desktop's background colour.
const BACKGROUND = inGameVibes ? palette.background : "#12131a";
const VIGNETTE = inGameVibes && palette.mode === "light" ? "rgba(0,0,0,.08)" : "rgba(0,0,0,.28)";
const TAU = 6.283185307;
const pixelRatio = () => Math.min(window.devicePixelRatio || 1, 2.5);

export class Renderer {
  canvas;
  ctx;
  theme = null;
  themeImage = null;
  characterSheet = null;
  characterState = createCharacterState();

  viewport = {
    x: 0,
    y: 0,
    width: 1,
    height: 1,
  };

  zoom = 1;
  offsetX = 0;
  offsetY = 0;
  minZoom = 0.6;
  maxZoom = 4;

  playerPos = {
    x: 0,
    y: 0,
  };

  boxPos = [];
  animFrom = null;
  animTo = null;
  animStart = 0;
  boxAnims = new Map();
  animDuration = 110;
  speed = 1;
  rafId = 0;
  running = false;
  board = null;
  opts = {};

  // Effects state (set lazily; undefined until first used).
  animDur;
  animLin;
  lastMoveAt;
  lastPaint;
  fx;
  fxLast;
  lastDust;
  flashAt;
  shakeAt;
  shakeDir;

  /** Mouse hover preview: { target, cells } (cells = the walk path), or null. */
  hover = null;

  constructor(canvas) {
    this.canvas = canvas;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error(t("game.noCanvas"));
    }
    this.ctx = ctx;
  }

  setAnimationSpeed(speed) {
    this.speed = Math.max(0.25, Math.min(4, speed || 1));
    this.animDuration = Math.round(110 / this.speed);
  }

  setViewport(viewport) {
    this.viewport = viewport;
    this.resize();
  }

  setTheme(theme, image, sheet) {
    this.theme = theme;
    this.themeImage = image;
    this.characterSheet = sheet ?? null;
  }

  attach(board) {
    this.fx = [];
    this.flashAt = 0;
    this.shakeAt = 0;
    this.lastMoveAt = 0;
    this.animDur = 0;
    this.board = board;
    this.playerPos = this.cellToVec(board.player);
    this.boxPos = board.boxes.map((cell) => this.cellToVec(cell));
    this.boxAnims.clear();
    this.animFrom = null;
    this.animTo = null;
    this.start();
  }

  animate(fromCell, toCell, boxIndex, boxTo) {
    const now = performance.now();
    const gap = now - (this.lastMoveAt || 0);
    this.lastMoveAt = now;
    const ch = gap < this.animDuration * 1.7;
    const dur = ch ? Math.max(45, Math.min(this.animDuration, gap)) : this.animDuration;
    const from = this.playerVec();
    this.animFrom = from;
    this.animTo = this.cellToVec(toCell);
    this.animStart = now;
    this.animDur = dur;
    this.animLin = ch;
    let pushed = false;
    if (boxIndex !== undefined && boxTo !== undefined && this.boxPos[boxIndex]) {
      this.boxAnims.set(boxIndex, {
        from: {
          ...this.boxPos[boxIndex],
        },
        to: this.cellToVec(boxTo),
        start: now,
        dur,
        lin: ch,
      });
      pushed = true;
    }
    if (this.fxStep) {
      this.fxStep(from, this.animTo, pushed);
    }
    if (!this.running) {
      this.start();
    }
  }

  playerVec() {
    if (!this.animFrom || !this.animTo) {
      return this.playerPos;
    }
    const dur = this.animDur || this.animDuration;
    const t = Math.min(1, (performance.now() - this.animStart) / dur);
    const k = this.animLin ? t : 1 - (1 - t) * (1 - t);
    return {
      x: this.animFrom.x + (this.animTo.x - this.animFrom.x) * k,
      y: this.animFrom.y + (this.animTo.y - this.animFrom.y) * k,
    };
  }

  boxVec(index, fallback) {
    const anim = this.boxAnims.get(index);
    if (!anim) {
      return fallback;
    }
    const dur = anim.dur || this.animDuration;
    const t = Math.min(1, (performance.now() - anim.start) / dur);
    const k = anim.lin ? t : 1 - (1 - t) * (1 - t);
    return {
      x: anim.from.x + (anim.to.x - anim.from.x) * k,
      y: anim.from.y + (anim.to.y - anim.from.y) * k,
    };
  }

  cellToVec(cell) {
    const width = this.board?.width ?? 1;
    return {
      x: cell % width,
      y: Math.floor(cell / width),
    };
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const vp = this.viewport;
    const w = Math.max(1, Math.round(vp.width));
    const h = Math.max(1, Math.round(vp.height));
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.draw();
  }

  tileSize() {
    const size = this.baseTileSize();
    const ratio = pixelRatio();
    return Math.max(4, Math.floor(size * ratio) / ratio);
  }

  baseTileSize() {
    const board = this.board;
    if (!board) {
      return 16;
    }
    const vp = this.fitArea();
    const pad = 8;
    const size = Math.min((vp.width - pad * 2) / board.width, (vp.height - pad * 2) / board.height);
    return Math.max(4, size * this.zoom);
  }

  origin() {
    let origin = this.baseOrigin();
    const ratio = pixelRatio();
    if (this.shakeAt) {
      const t = (performance.now() - this.shakeAt) / 170;
      if (t >= 1) {
        this.shakeAt = 0;
      } else {
        const amp = (1 - t) * 3 * Math.sin(t * 20);
        const dx = [0, 1, 0, -1][this.shakeDir] || 0;
        const dy = [-1, 0, 1, 0][this.shakeDir] || 0;
        origin = {
          x: origin.x + dx * amp,
          y: origin.y + dy * amp,
        };
      }
    }
    return {
      x: Math.round(origin.x * ratio) / ratio,
      y: Math.round(origin.y * ratio) / ratio,
    };
  }

  baseOrigin() {
    const board = this.board;
    const vp = this.viewport;
    if (!board) {
      return {
        x: vp.x,
        y: vp.y,
      };
    }
    const area = this.fitArea();
    const size = this.tileSize();
    return {
      x: area.x + (area.width - board.width * size) / 2 + this.offsetX,
      y: area.y + (area.height - board.height * size) / 2 + this.offsetY,
    };
  }

  /**
   * The part of the viewport the board is fitted and centred in: the viewport
   * less `insetTop`, a band kept clear for overlays such as the HUD pills.
   * Drawing still covers the whole viewport.
   */
  fitArea() {
    const vp = this.viewport;
    const inset = Math.max(0, Math.min(vp.insetTop || 0, vp.height / 3));
    return {
      x: vp.x,
      y: vp.y + inset,
      width: vp.width,
      height: vp.height - inset,
    };
  }

  pointToCell(x, y) {
    if (!this.board) {
      return {
        cx: -1,
        cy: -1,
      };
    }
    const size = this.tileSize();
    const origin = this.origin();
    return {
      cx: Math.floor((x - origin.x) / size),
      cy: Math.floor((y - origin.y) / size),
    };
  }

  zoomBy(factor, x, y) {
    const size = this.tileSize();
    const origin = this.origin();
    const cx = (x - origin.x) / size;
    const cy = (y - origin.y) / size;
    this.zoom = Math.min(this.maxZoom, Math.max(this.minZoom, this.zoom * factor));
    const newSize = this.tileSize();
    const board = this.board;
    if (!board) {
      return;
    }
    const area = this.fitArea();
    const ox = x - cx * newSize;
    const oy = y - cy * newSize;
    this.offsetX = ox - (area.x + (area.width - board.width * newSize) / 2);
    this.offsetY = oy - (area.y + (area.height - board.height * newSize) / 2);
    this.draw();
  }

  panBy(dx, dy) {
    this.offsetX += dx;
    this.offsetY += dy;
    this.draw();
  }

  resetView() {
    this.zoom = 1;
    this.offsetX = 0;
    this.offsetY = 0;
    this.draw();
  }

  getZoom() {
    return this.zoom;
  }

  /** Shows where a click would send Neko: the target cell and the path to it. */
  setHover(hover) {
    this.hover = hover;
    this.draw();
  }

  debugPositions() {
    return {
      player: this.playerVec(),
      boxes: this.boxPos.map((pos, i) => this.boxVec(i, pos)),
    };
  }

  setOptions(opts) {
    this.opts = opts;
    this.draw();
  }

  start() {
    if (this.running) {
      return;
    }
    this.running = true;
    const loop = () => {
      if (!this.running) {
        return;
      }
      const now = performance.now();
      const busy =
        this.animFrom ||
        this.boxAnims.size ||
        (this.fx && this.fx.length) ||
        this.shakeAt ||
        this.flashAt;
      if (busy || now - (this.lastPaint || 0) >= 32) {
        this.lastPaint = now;
        this.draw();
      }
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  destroy() {
    this.running = false;
    cancelAnimationFrame(this.rafId);
  }

  draw() {
    this.drawBoard();
    this.fxRender();
  }

  drawBoard() {
    const board = this.board;
    const ctx = this.ctx;
    const vp = this.viewport;
    if (!board) {
      return;
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(vp.x, vp.y, vp.width, vp.height);
    ctx.clip();
    ctx.fillStyle = BACKGROUND;
    ctx.fillRect(vp.x, vp.y, vp.width, vp.height);
    const size = this.tileSize();
    const origin = this.origin();
    const player = this.playerVec();
    const px = player.x;
    const py = player.y;
    if (
      this.animFrom &&
      this.animTo &&
      Math.min(1, (performance.now() - this.animStart) / (this.animDur || this.animDuration)) >= 1
    ) {
      this.playerPos = this.animTo;
      this.animFrom = null;
      this.animTo = null;
    }
    const boxes = board.boxes;
    const boxSet = new Set(boxes);
    for (let y = 0; y < board.height; y++) {
      for (let x = 0; x < board.width; x++) {
        const cell = y * board.width + x;
        if (board.walls[cell]) {
          continue;
        }
        const sx = origin.x + x * size;
        const sy = origin.y + y * size;
        const isTarget = board.targets[cell] === 1;
        if (!boxSet.has(cell)) {
          this.drawSprite(Tile.Floor, sx, sy, size);
          if (isTarget) {
            this.drawSprite(Tile.Target, sx, sy, size);
          }
        }
      }
    }
    for (let y = 0; y < board.height; y++) {
      for (let x = 0; x < board.width; x++) {
        const cell = y * board.width + x;
        if (!board.walls[cell]) {
          continue;
        }
        const sx = origin.x + x * size;
        const sy = origin.y + y * size;
        this.drawSprite(Tile.Wall, sx, sy, size);
      }
    }
    if (this.hover && !this.animFrom) {
      ctx.save();
      ctx.fillStyle = "rgba(255, 213, 79, 0.55)";
      for (const cell of this.hover.cells) {
        const cx = origin.x + ((cell % board.width) + 0.5) * size;
        const cy = origin.y + (Math.floor(cell / board.width) + 0.5) * size;
        ctx.beginPath();
        ctx.arc(cx, cy, Math.max(1.5, size * 0.07), 0, Math.PI * 2);
        ctx.fill();
      }
      const tx = this.hover.target % board.width;
      const ty = Math.floor(this.hover.target / board.width);
      ctx.strokeStyle = "rgba(255, 213, 79, 0.9)";
      ctx.lineWidth = Math.max(1.5, size * 0.05);
      ctx.strokeRect(
        origin.x + tx * size + size * 0.1,
        origin.y + ty * size + size * 0.1,
        size * 0.8,
        size * 0.8,
      );
      ctx.restore();
    }
    if (this.opts.highlight != null) {
      const hx = this.opts.highlight % board.width;
      const hy = Math.floor(this.opts.highlight / board.width);
      ctx.save();
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = "#ffd54f";
      ctx.fillRect(
        origin.x + hx * size + size * 0.08,
        origin.y + hy * size + size * 0.08,
        size * 0.84,
        size * 0.84,
      );
      ctx.restore();
    }
    for (let i = 0; i < boxes.length; i++) {
      const cell = boxes[i];
      const base = this.boxPos[i] ?? this.cellToVec(cell);
      const pos = this.boxVec(i, base);
      const anim = this.boxAnims.get(i);
      if (anim) {
        if (Math.min(1, (performance.now() - anim.start) / (anim.dur || this.animDuration)) >= 1) {
          this.boxPos[i] = anim.to;
          this.boxAnims.delete(i);
          this.fxLand(anim.to);
        } else {
          this.boxPos[i] = pos;
        }
      }
      const bx = Math.round(pos.x);
      const at = Math.round(pos.y) * board.width + bx;
      const onTarget = board.targets[at] === 1;
      this.drawSprite(
        onTarget ? Tile.BoxOnTarget : Tile.Box,
        origin.x + pos.x * size,
        origin.y + pos.y * size,
        size,
      );
    }
    const playerOnTarget = board.targets[board.player] === 1;
    this.fxShadow(origin.x + px * size, origin.y + py * size, size);
    drawCharacter(this, playerOnTarget, origin.x + px * size, origin.y + py * size, size);
    if (this.opts.showGrid) {
      ctx.strokeStyle = "rgba(255,255,255,0.06)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0; x <= board.width; x++) {
        ctx.moveTo(Math.round(origin.x + x * size) + 0.5, origin.y);
        ctx.lineTo(Math.round(origin.x + x * size) + 0.5, origin.y + board.height * size);
      }
      for (let y = 0; y <= board.height; y++) {
        ctx.moveTo(origin.x, Math.round(origin.y + y * size) + 0.5);
        ctx.lineTo(origin.x + board.width * size, Math.round(origin.y + y * size) + 0.5);
      }
      ctx.stroke();
    }
    if (this.opts.dim) {
      ctx.fillStyle = `rgba(6,7,12,${this.opts.dim})`;
      ctx.fillRect(vp.x, vp.y, vp.width, vp.height);
    }
    ctx.restore();
  }

  drawSprite(tile, x, y, size) {
    const ctx = this.ctx;
    const ratio = pixelRatio();
    x = Math.round(x * ratio) / ratio;
    y = Math.round(y * ratio) / ratio;
    const img = this.themeImage;
    const th = this.theme;
    if (img && th) {
      const sw = img.naturalWidth / (th.cols || 4);
      ctx.imageSmoothingEnabled = size * ratio < sw;
      ctx.imageSmoothingQuality = "high";
    }
    const now = performance.now();
    if (tile === 4) {
      const pulse = 0.5 + Math.sin(now / 420) * 0.5;
      const glow = ctx.createRadialGradient(
        x + size / 2,
        y + size / 2,
        size * 0.15,
        x + size / 2,
        y + size / 2,
        size * 0.75,
      );
      glow.addColorStop(0, "rgba(255,214,90," + (0.35 + pulse * 0.2) + ")");
      glow.addColorStop(1, "rgba(255,214,90,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(x - size * 0.25, y - size * 0.25, size * 1.5, size * 1.5);
    }
    this.blitSprite(tile, x, y, size);
    if (tile === 2) {
      const pulse = 0.5 + Math.sin(now / 500 + (x + y) * 0.05) * 0.5;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const glow = ctx.createRadialGradient(
        x + size / 2,
        y + size / 2,
        0,
        x + size / 2,
        y + size / 2,
        size * 0.6,
      );
      glow.addColorStop(0, "rgba(255,220,120," + (0.1 + pulse * 0.14) + ")");
      glow.addColorStop(1, "rgba(255,220,120,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(x, y, size, size);
      ctx.restore();
    }
  }

  blitSprite(tile, x, y, size) {
    const ctx = this.ctx;
    const theme = this.theme;
    const image = this.themeImage;
    if (!theme || !image) {
      ctx.fillStyle = "rgba(255,255,255,0.05)";
      ctx.fillRect(x, y, size, size);
      return;
    }
    const cols = theme.cols || 4;
    const rows = theme.rows || 2;
    const tw = image.naturalWidth / cols;
    const th = image.naturalHeight / rows;
    const sx = (tile % cols) * tw;
    const sy = Math.floor(tile / cols) * th;
    ctx.drawImage(image, sx, sy, tw, th, x, y, size + 0.5, size + 0.5);
  }

  sync(board) {
    this.board = board;
    const now = performance.now();
    const dur = Math.round(this.animDuration * 0.9);
    const pv = this.playerVec();
    const pt = this.cellToVec(board.player);
    if (Math.abs(pv.x - pt.x) + Math.abs(pv.y - pt.y) > 0.001) {
      this.animFrom = pv;
      this.animTo = pt;
      this.animStart = now;
      this.animDur = dur;
      this.animLin = false;
    } else {
      this.animFrom = null;
      this.animTo = null;
      this.playerPos = pt;
    }
    if (this.boxPos.length !== board.boxes.length) {
      this.boxPos = board.boxes.map((cell) => this.cellToVec(cell));
      this.boxAnims.clear();
    } else {
      board.boxes.forEach((cell, i) => {
        const tv = this.cellToVec(cell);
        const cur = this.boxVec(i, this.boxPos[i]);
        if (Math.abs(cur.x - tv.x) + Math.abs(cur.y - tv.y) > 0.001) {
          this.boxAnims.set(i, {
            from: {
              ...cur,
            },
            to: tv,
            start: now,
            dur,
            lin: false,
          });
        } else {
          this.boxAnims.delete(i);
          this.boxPos[i] = tv;
        }
      });
    }
    this.lastMoveAt = 0;
    if (!this.running) {
      this.start();
    }
  }

  fxShadow(x, y, size) {
    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = "rgba(0,0,0,.28)";
    ctx.beginPath();
    ctx.ellipse(x + size * 0.5, y + size * 0.86, size * 0.3, size * 0.09, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  fxStep(from, to, pushed) {
    if (!this.board) {
      return;
    }
    const now = performance.now();
    if (now - (this.lastDust || 0) < 70) {
      return;
    }
    this.lastDust = now;
    this.fx = this.fx || [];
    const ts = this.tileSize();
    const origin = this.origin();
    const px = origin.x + (from.x + 0.5) * ts;
    const py = origin.y + (from.y + 0.82) * ts;
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    for (let i = 0; i < (pushed ? 4 : 2); i++) {
      this.fx.push({
        k: "dot",
        x: px + (Math.random() - 0.5) * ts * 0.3,
        y: py + (Math.random() - 0.5) * ts * 0.1,
        vx: -dx * ts * 0.5 + (Math.random() - 0.5) * ts * 0.6,
        vy: -dy * ts * 0.3 - ts * 0.25 * Math.random(),
        life: 0,
        max: 260 + Math.random() * 160,
        r: ts * (0.05 + Math.random() * 0.05),
        c: "255,244,225",
        a: 0.5,
      });
    }
  }

  fxLand(to) {
    const board = this.board;
    if (!board) {
      return;
    }
    this.fx = this.fx || [];
    const ts = this.tileSize();
    const origin = this.origin();
    const cx = origin.x + (to.x + 0.5) * ts;
    const cy = origin.y + (to.y + 0.5) * ts;
    const onT = board.targets[Math.round(to.y) * board.width + Math.round(to.x)] === 1;
    if (onT) {
      this.fx.push({
        k: "ring",
        x: cx,
        y: cy,
        life: 0,
        max: 480,
        r: ts * 0.9,
        c: "255,213,79",
      });
      for (let i = 0; i < 12; i++) {
        const angle = (i / 12) * TAU + Math.random() * 0.4;
        const speed = ts * (0.9 + Math.random() * 1.3);
        this.fx.push({
          k: "spark",
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 0,
          max: 420 + Math.random() * 260,
          r: ts * (0.05 + Math.random() * 0.06),
          c: Math.random() < 0.5 ? "255,226,120" : "255,255,255",
        });
      }
    } else if (performance.now() - (this.lastDust || 0) > 70) {
      this.lastDust = performance.now();
      for (let i = 0; i < 3; i++) {
        this.fx.push({
          k: "dot",
          x: cx + (Math.random() - 0.5) * ts * 0.5,
          y: cy + ts * 0.35,
          vx: (Math.random() - 0.5) * ts * 0.7,
          vy: -ts * 0.2 * Math.random(),
          life: 0,
          max: 240 + Math.random() * 120,
          r: ts * 0.06,
          c: "255,244,225",
          a: 0.4,
        });
      }
    }
  }

  fxBump(dir) {
    this.shakeAt = performance.now();
    this.shakeDir = dir;
    if (!this.running) {
      this.start();
    }
  }

  celebrate() {
    this.fx = this.fx || [];
    const vp = this.viewport;
    const cols = [
      "255,213,79",
      "255,112,112",
      "112,214,255",
      "166,255,140",
      "210,150,255",
      "255,255,255",
    ];
    for (let i = 0; i < 90; i++) {
      this.fx.push({
        k: "conf",
        x: vp.x + Math.random() * vp.width,
        y: vp.y - 10 - Math.random() * vp.height * 0.35,
        vx: (Math.random() - 0.5) * 60,
        vy: 60 + Math.random() * 120,
        g: 120,
        rot: Math.random() * TAU,
        vr: (Math.random() - 0.5) * 10,
        w: 4 + Math.random() * 4,
        life: -Math.random() * 350,
        max: 2300 + Math.random() * 900,
        c: cols[i % cols.length],
      });
    }
    const board = this.board;
    if (board) {
      const ts = this.tileSize();
      const origin = this.origin();
      board.boxes.forEach((cell, j) => {
        const x = cell % board.width;
        const y = Math.floor(cell / board.width);
        this.fx.push({
          k: "ring",
          x: origin.x + (x + 0.5) * ts,
          y: origin.y + (y + 0.5) * ts,
          life: -j * 60,
          max: 600,
          r: ts * 1.1,
          c: "255,213,79",
        });
      });
    }
    this.flashAt = performance.now();
    if (!this.running) {
      this.start();
    }
  }

  fxRender() {
    const ctx = this.ctx;
    const now = performance.now();
    const dt = Math.min(50, now - (this.fxLast || now));
    this.fxLast = now;
    const fx = this.fx;
    const vp = this.viewport;
    ctx.save();
    ctx.beginPath();
    ctx.rect(vp.x, vp.y, vp.width, vp.height);
    ctx.clip();
    const cx = vp.x + vp.width / 2;
    const cy = vp.y + vp.height / 2;
    const vignette = ctx.createRadialGradient(
      cx,
      cy,
      Math.min(vp.width, vp.height) * 0.45,
      cx,
      cy,
      Math.max(vp.width, vp.height) * 0.8,
    );
    vignette.addColorStop(0, "rgba(0,0,0,0)");
    vignette.addColorStop(1, VIGNETTE);
    ctx.fillStyle = vignette;
    ctx.fillRect(vp.x, vp.y, vp.width, vp.height);
    if (this.flashAt) {
      const t = (now - this.flashAt) / 520;
      if (t < 1) {
        ctx.fillStyle = "rgba(255,236,170," + (1 - t) * 0.28 + ")";
        ctx.fillRect(vp.x, vp.y, vp.width, vp.height);
      } else {
        this.flashAt = 0;
      }
    }
    if (fx && fx.length) {
      const sec = dt / 1000;
      for (let i = fx.length - 1; i >= 0; i--) {
        const part = fx[i];
        part.life += dt;
        if (part.life < 0) {
          continue;
        }
        if (part.life >= part.max) {
          fx.splice(i, 1);
          continue;
        }
        const progress = part.life / part.max;
        if (part.k === "ring") {
          ctx.strokeStyle = "rgba(" + part.c + "," + (1 - progress) * 0.8 + ")";
          ctx.lineWidth = (1 - progress) * 2.5 + 0.5;
          ctx.beginPath();
          ctx.arc(part.x, part.y, part.r * (0.3 + progress * 0.9), 0, TAU);
          ctx.stroke();
          continue;
        }
        if (part.g) {
          part.vy += part.g * sec;
        }
        part.x += part.vx * sec;
        part.y += part.vy * sec;
        if (part.k === "dot") {
          part.vx *= 0.94;
          part.vy *= 0.94;
          ctx.fillStyle = "rgba(" + part.c + "," + (part.a || 0.6) * (1 - progress) + ")";
          ctx.beginPath();
          ctx.arc(part.x, part.y, part.r * (1 + progress * 0.8), 0, TAU);
          ctx.fill();
        } else if (part.k === "spark") {
          part.vx *= 0.95;
          part.vy *= 0.95;
          const half = part.r * (1.3 - progress * 0.8);
          ctx.fillStyle = "rgba(" + part.c + "," + (1 - progress) + ")";
          ctx.save();
          ctx.translate(part.x, part.y);
          ctx.rotate(0.7854);
          ctx.fillRect(-half, -half, half * 2, half * 2);
          ctx.restore();
        } else if (part.k === "conf") {
          part.rot += part.vr * sec;
          part.vx *= 0.995;
          ctx.save();
          ctx.translate(part.x, part.y);
          ctx.rotate(part.rot);
          ctx.fillStyle = "rgba(" + part.c + "," + Math.min(1, (1 - progress) * 2) + ")";
          ctx.fillRect(-part.w / 2, -part.w * 0.3, part.w, part.w * 0.6);
          ctx.restore();
        }
      }
    }
    ctx.restore();
  }
}
