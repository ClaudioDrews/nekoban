/**
 * Weighted A* push solver (approach inspired by Festival / dangarfield/sokoban-solver).
 */
import { DX, DY } from "../core/directions.js";
import {
  analysisTooLarge,
  INF,
  buildDistanceTables,
  computeDeadSquares,
  estimateCost,
  hasFrozenBox,
  hasSquareDeadlock,
  hasSquareDeadlockAt,
  lacksPerfectMatching,
} from "./analysis.js";

const HEURISTIC_CACHE_LIMIT = 200000;

class NodeHeap {
  items = [];

  get size() {
    return this.items.length;
  }

  push(node) {
    const items = this.items;
    items.push(node);
    let i = items.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      const up = items[parent];
      if (up.f < items[i].f || (up.f === items[i].f && up.h <= items[i].h)) {
        break;
      }
      [items[parent], items[i]] = [items[i], items[parent]];
      i = parent;
    }
  }

  pop() {
    const items = this.items;
    if (!items.length) {
      return;
    }
    const top = items[0];
    const last = items.pop();
    if (items.length) {
      items[0] = last;
      let i = 0;
      while (true) {
        const left = i * 2 + 1;
        const right = left + 1;
        let smallest = i;
        if (
          left < items.length &&
          (items[left].f < items[smallest].f ||
            (items[left].f === items[smallest].f && items[left].h < items[smallest].h))
        ) {
          smallest = left;
        }
        if (
          right < items.length &&
          (items[right].f < items[smallest].f ||
            (items[right].f === items[smallest].f && items[right].h < items[smallest].h))
        ) {
          smallest = right;
        }
        if (smallest === i) {
          break;
        }
        [items[smallest], items[i]] = [items[i], items[smallest]];
        i = smallest;
      }
    }
    return top;
  }
}

export class Solver {
  level;
  cells = 0;
  width = 0;
  height = 0;
  deadSquare;
  ctx;
  best = new Map();
  closed = new Set();
  heuristicCache = new Map();
  startTime = 0;
  cancelled = false;
  nodes = 0;
  weight = 1;
  occupied;
  occupiedNext;
  visited;
  reachableBuf;
  queue;
  walkPrev;
  walkPrevDir;
  walkSeen;
  walkOccupied;
  walkQueue;
  sortedScratch = [];
  /** Penalty terms in the estimate: on for the weighted search, off for weight 1. */
  usePenalty = true;

  solve(level, options = {}) {
    const timeLimitMs = options.timeLimitMs ?? 10000;
    const nodeLimit = options.nodeLimit ?? 400000;
    // The clock is read every `timeCheckEvery` nodes (a power of two).
    const timeMask = (options.timeCheckEvery ?? 128) - 1;
    this.weight = options.weight ?? 1;
    this.usePenalty = this.weight !== 1;
    const onProgress = options.onProgress;
    this.level = level;
    this.width = level.width;
    this.height = level.height;
    this.cells = level.width * level.height;
    this.startTime = Date.now();
    if (analysisTooLarge(level.width, level.height, level.targets)) {
      // Checked before any allocation: the distance table alone would not fit.
      this.nodes = 0;
      return this.failure("solver.tooLarge");
    }
    this.cancelled = false;
    this.nodes = 0;
    this.best = new Map();
    this.closed = new Set();
    this.heuristicCache = new Map();
    this.occupied = new Uint8Array(this.cells);
    this.occupiedNext = new Uint8Array(this.cells);
    this.visited = new Uint8Array(this.cells);
    this.reachableBuf = new Uint8Array(this.cells);
    this.queue = new Int32Array(this.cells);
    this.walkPrev = new Int32Array(this.cells);
    this.walkPrevDir = new Int8Array(this.cells);
    this.walkSeen = new Uint8Array(this.cells);
    this.walkOccupied = new Uint8Array(this.cells);
    this.walkQueue = new Int32Array(this.cells);
    const goals = [];
    for (let i = 0; i < level.targets.length; i++) {
      if (level.targets[i]) {
        goals.push(i);
      }
    }
    const tables = buildDistanceTables(level.width, level.height, level.walls, goals);
    this.ctx = {
      tables,
      walls: level.walls,
      targets: level.targets,
    };
    this.deadSquare = computeDeadSquares(
      level.width,
      level.height,
      level.walls,
      level.targets,
    ).deadSquare;
    this.markOccupied(level.boxes);
    if (hasSquareDeadlock(level.width, level.height, level.walls, level.targets, this.occupied)) {
      return this.failure("solver.frozenBoxes");
    }
    if (this.hasMatchingDeadlockStatic(level.boxes, goals, tables)) {
      return this.failure("solver.distinctTargets");
    }
    if (Date.now() - this.startTime > timeLimitMs) {
      // The set-up alone used the whole budget (a short check on a big level).
      return this.failure("solver.timeLimit");
    }
    const startBoxes = level.boxes.slice();
    const h0 = this.heuristic(startBoxes);
    if (h0 >= INF) {
      return this.failure("solver.unreachableTarget");
    }
    const player = this.canonicalPlayer(level.player, this.occupied);
    const start = {
      player,
      boxes: startBoxes,
      g: 0,
      h: h0,
      f: h0,
      key: this.stateKey(player, startBoxes),
      boxKey: this.boxKey(startBoxes),
      parent: null,
      push: null,
    };
    this.best.set(start.key, 0);
    const open = new NodeHeap();
    for (open.push(start); open.size;) {
      if (this.cancelled) {
        return this.failure("solver.cancelled");
      }
      const node = open.pop();
      this.nodes++;
      if (!(this.nodes & timeMask)) {
        const elapsed = Date.now() - this.startTime;
        onProgress?.({
          nodes: this.nodes,
          frontier: open.size,
          elapsedMs: elapsed,
        });
        if (elapsed > timeLimitMs) {
          return this.failure("solver.timeLimit");
        }
        if (this.nodes > nodeLimit) {
          return this.failure("solver.nodeLimit");
        }
      }
      if (this.isSolved(node.boxes)) {
        return this.buildResult(node);
      }
      if (this.closed.has(node.key)) {
        continue;
      }
      this.closed.add(node.key);
      const children = this.generatePushes(node);
      children.sort((a, b) => a.h - b.h || a.g - b.g);
      for (const child of children) {
        const known = this.best.get(child.key);
        if (known === undefined || !(known <= child.g)) {
          this.best.set(child.key, child.g);
          open.push(child);
        }
      }
    }
    return this.failure("solver.noSolution");
  }

  cancel() {
    this.cancelled = true;
  }

  failure(reason) {
    return {
      solved: false,
      solution: "",
      pushes: 0,
      moves: 0,
      nodes: this.nodes,
      elapsedMs: Date.now() - this.startTime,
      reason,
    };
  }

  buildResult(node) {
    const pushes = [];
    for (let n = node; n && n.parent; n = n.parent) {
      pushes.push(n.push);
    }
    pushes.reverse();
    const replayed = this.replay(pushes);
    if (!replayed) {
      // The search reached a solved position whose pushes cannot be replayed:
      // report a failure instead of handing back an incomplete move list.
      return this.failure("solver.replayFailed");
    }
    return {
      solved: true,
      solution: replayed.lurd,
      pushes: pushes.length,
      moves: replayed.moves,
      nodes: this.nodes,
      elapsedMs: Date.now() - this.startTime,
    };
  }

  /** Replays the pushes as moves; null when they do not lead to a solved board. */
  replay(pushes) {
    const level = this.level;
    const walls = level.walls;
    const width = level.width;
    const boxes = level.boxes.slice();
    let player = level.player;
    let lurd = "";
    let moves = 0;
    const blocked = (x, y) =>
      x < 0 || y < 0 || x >= width || y >= level.height || walls[y * width + x] === 1;
    for (const push of pushes) {
      const boxIndex = boxes.indexOf(push.boxCell);
      if (boxIndex < 0) {
        return null;
      }
      const dir = push.dir;
      const dx = DX[dir];
      const dy = DY[dir];
      const bx = push.boxCell % width;
      const by = Math.floor(push.boxCell / width);
      const standCell = (by - dy) * width + (bx - dx);
      const path = this.walkPath(player, standCell, boxes, width, blocked);
      if (path === null) {
        return null;
      }
      for (const step of path) {
        lurd += "urdl"[step];
        player += DY[step] * width + DX[step];
        moves++;
      }
      lurd += "URDL"[dir];
      boxes[boxIndex] = (by + dy) * width + (bx + dx);
      player = push.boxCell;
      moves++;
    }
    if (!this.isSolved(boxes)) {
      return null;
    }
    return {
      lurd,
      moves,
    };
  }

  /**
   * Shortest walk from one cell to another without touching a box. Only called
   * from replay(), one push at a time, so it reuses its buffers.
   */
  walkPath(from, to, boxes, width, blocked) {
    if (from === to) {
      return [];
    }
    const prev = this.walkPrev;
    const prevDir = this.walkPrevDir;
    const seen = this.walkSeen;
    const occupied = this.walkOccupied;
    const queue = this.walkQueue;
    prev.fill(-1);
    prevDir.fill(-1);
    seen.fill(0);
    occupied.fill(0);
    for (const cell of boxes) {
      occupied[cell] = 1;
    }
    let head = 0;
    let tail = 0;
    queue[tail++] = from;
    seen[from] = 1;
    while (head < tail) {
      const cell = queue[head++];
      const x = cell % width;
      const y = Math.floor(cell / width);
      for (let dir = 0; dir < 4; dir++) {
        const nx = x + DX[dir];
        const ny = y + DY[dir];
        if (blocked(nx, ny)) {
          continue;
        }
        const next = ny * width + nx;
        if (!seen[next] && !occupied[next]) {
          seen[next] = 1;
          prev[next] = cell;
          prevDir[next] = dir;
          if (next === to) {
            const path = [];
            let cur = next;
            while (cur !== from) {
              path.push(prevDir[cur]);
              cur = prev[cur];
            }
            path.reverse();
            return path;
          }
          queue[tail++] = next;
        }
      }
    }
    return null;
  }

  isSolved(boxes) {
    for (const cell of boxes) {
      if (!this.level.targets[cell]) {
        return false;
      }
    }
    return true;
  }

  markOccupied(boxes) {
    this.occupied.fill(0);
    for (const cell of boxes) {
      this.occupied[cell] = 1;
    }
  }

  generatePushes(node) {
    const level = this.level;
    const width = this.width;
    const height = this.height;
    const walls = level.walls;
    const children = [];
    this.markOccupied(node.boxes);
    const occupied = this.occupied;
    const reach = this.reachable(node.player);
    for (const box of node.boxes) {
      const x = box % width;
      const y = Math.floor(box / width);
      for (let dir = 0; dir < 4; dir++) {
        const dx = DX[dir];
        const dy = DY[dir];
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) {
          continue;
        }
        const target = ny * width + nx;
        if (walls[target] === 1 || occupied[target]) {
          continue;
        }
        const standX = x - dx;
        const standY = y - dy;
        if (standX < 0 || standY < 0 || standX >= width || standY >= height) {
          continue;
        }
        const stand = standY * width + standX;
        if (walls[stand] === 1 || occupied[stand] || !reach[stand] || this.deadSquare[target]) {
          continue;
        }
        const boxes = node.boxes.slice();
        const index = boxes.indexOf(box);
        boxes[index] = target;
        const next = this.occupiedNext;
        next.set(occupied);
        next[box] = 0;
        next[target] = 1;
        if (
          hasSquareDeadlockAt(width, height, walls, level.targets, next, nx, ny) ||
          hasSquareDeadlockAt(
            width,
            height,
            walls,
            level.targets,
            next,
            box % width,
            (box / width) | 0,
          ) ||
          hasFrozenBox(width, height, walls, level.targets, boxes)
        ) {
          continue;
        }
        const player = this.canonicalPlayer(box, next);
        const h = this.heuristic(boxes);
        if (h >= INF) {
          continue;
        }
        const g = node.g + 1;
        children.push({
          player,
          boxes,
          g,
          h,
          f: g + (this.weight === 1 ? h : Math.round(h * this.weight)),
          key: "",
          boxKey: "",
          parent: node,
          push: {
            boxCell: box,
            dir,
          },
        });
      }
    }
    for (const child of children) {
      child.boxKey = this.boxKey(child.boxes);
      child.key = `${child.player}|${child.boxKey}`;
    }
    return children;
  }

  canonicalPlayer(start, occupied) {
    const width = this.width;
    const height = this.height;
    const walls = this.level.walls;
    const seen = this.visited;
    seen.fill(0);
    const queue = this.queue;
    let head = 0;
    let tail = 0;
    queue[tail++] = start;
    seen[start] = 1;
    let min = start;
    while (head < tail) {
      const cell = queue[head++];
      if (cell < min) {
        min = cell;
      }
      const x = cell % width;
      const y = (cell / width) | 0;
      for (let dir = 0; dir < 4; dir++) {
        const nx = x + DX[dir];
        const ny = y + DY[dir];
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) {
          continue;
        }
        const next = ny * width + nx;
        if (!seen[next] && walls[next] !== 1 && !occupied[next]) {
          seen[next] = 1;
          queue[tail++] = next;
        }
      }
    }
    return min;
  }

  reachable(start) {
    const width = this.width;
    const height = this.height;
    const walls = this.level.walls;
    const seen = this.reachableBuf;
    seen.fill(0);
    const queue = this.queue;
    let head = 0;
    let tail = 0;
    queue[tail++] = start;
    seen[start] = 1;
    while (head < tail) {
      const cell = queue[head++];
      const x = cell % width;
      const y = (cell / width) | 0;
      for (let dir = 0; dir < 4; dir++) {
        const nx = x + DX[dir];
        const ny = y + DY[dir];
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) {
          continue;
        }
        const next = ny * width + nx;
        if (!seen[next] && walls[next] !== 1 && !this.occupied[next]) {
          seen[next] = 1;
          queue[tail++] = next;
        }
      }
    }
    return seen;
  }

  boxKey(boxes) {
    const sorted = this.sortedScratch;
    sorted.length = 0;
    for (const b of boxes) {
      sorted.push(b);
    }
    sorted.sort((a, b) => a - b);
    // fromCharCode would truncate each cell to 16 bits and make keys collide.
    return String.fromCodePoint.apply(null, sorted);
  }

  stateKey(player, boxes) {
    return `${player}|${this.boxKey(boxes)}`;
  }

  heuristic(boxes) {
    const key = this.boxKey(boxes);
    const cached = this.heuristicCache.get(key);
    if (cached !== undefined) {
      return cached;
    }
    const h = estimateCost(this.ctx, boxes, this.usePenalty);
    if (this.heuristicCache.size >= HEURISTIC_CACHE_LIMIT) {
      // The cache only pays off inside a local window of the search.
      this.heuristicCache.clear();
    }
    this.heuristicCache.set(key, h);
    return h;
  }

  hasMatchingDeadlockStatic(boxes, goals, tables) {
    if (!boxes.length || !goals.length) {
      return false;
    }
    const canReach = new Uint8Array(boxes.length * goals.length);
    for (let b = 0; b < boxes.length; b++) {
      for (let g = 0; g < goals.length; g++) {
        canReach[b * goals.length + g] =
          tables.distances[g * tables.cells + boxes[b]] < INF ? 1 : 0;
      }
    }
    return lacksPerfectMatching(canReach, boxes.length, goals.length);
  }
}
