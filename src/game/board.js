/**
 * Board state and rules: moves, pushes, undo/redo, reachability and paths.
 */
import { DX, DY } from "../core/directions.js";
import { parseLevel } from "../levels/xsb.js";

export class Board {
  width;
  height;
  walls;
  targets;
  boxes;
  player;
  moves = 0;
  pushes = 0;
  history = [];
  redoStack = [];

  constructor(level) {
    this.width = level.width;
    this.height = level.height;
    this.walls = level.walls;
    this.targets = level.targets;
    this.boxes = level.boxes.slice();
    this.player = level.player;
  }

  static fromText(text) {
    return new Board(
      parseLevel(
        "level",
        text.split(`
`),
      ),
    );
  }

  clone() {
    const copy = Object.create(Board.prototype);
    copy.width = this.width;
    copy.height = this.height;
    copy.walls = this.walls;
    copy.targets = this.targets;
    copy.boxes = this.boxes.slice();
    copy.player = this.player;
    copy.moves = this.moves;
    copy.pushes = this.pushes;
    copy.history = this.history.slice();
    copy.redoStack = this.redoStack.slice();
    return copy;
  }

  inBounds(x, y) {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  isWall(x, y) {
    if (this.inBounds(x, y)) {
      return this.walls[y * this.width + x] === 1;
    } else {
      return true;
    }
  }

  isTarget(cell) {
    return this.targets[cell] === 1;
  }

  boxIndexAt(cell) {
    return this.boxes.indexOf(cell);
  }

  xy(cell) {
    return [cell % this.width, Math.floor(cell / this.width)];
  }

  index(x, y) {
    return y * this.width + x;
  }

  step(dir) {
    const dx = DX[dir];
    const dy = DY[dir];
    const px = this.player % this.width;
    const py = Math.floor(this.player / this.width);
    const nx = px + dx;
    const ny = py + dy;
    if (this.isWall(nx, ny)) {
      return null;
    }
    const next = this.index(nx, ny);
    const boxIndex = this.boxIndexAt(next);
    let move;
    if (boxIndex >= 0) {
      const bx = nx + dx;
      const by = ny + dy;
      if (this.isWall(bx, by)) {
        return null;
      }
      const boxTo = this.index(bx, by);
      if (this.boxIndexAt(boxTo) >= 0) {
        return null;
      }
      this.boxes[boxIndex] = boxTo;
      move = {
        player: this.player,
        boxFrom: next,
        boxTo,
        dir,
      };
      this.pushes++;
    } else {
      move = {
        player: this.player,
        boxFrom: -1,
        boxTo: -1,
        dir,
      };
    }
    this.player = next;
    this.moves++;
    this.history.push(move);
    this.redoStack.length = 0;
    return move;
  }

  undo() {
    const move = this.history.pop();
    if (!move) {
      return false;
    }
    if (move.boxFrom >= 0) {
      const boxIndex = this.boxIndexAt(move.boxTo);
      if (boxIndex >= 0) {
        this.boxes[boxIndex] = move.boxFrom;
      }
      this.pushes = Math.max(0, this.pushes - 1);
    }
    this.player = move.player;
    this.moves = Math.max(0, this.moves - 1);
    this.redoStack.push(move);
    return true;
  }

  redo() {
    const move = this.redoStack.pop();
    if (!move) {
      return false;
    }
    const redoStack = this.redoStack.slice();
    const result = this.step(move.dir);
    this.redoStack = redoStack;
    if (result) {
      this.history.pop();
      this.history.push(move);
      return true;
    } else {
      this.redoStack.push(move);
      return false;
    }
  }

  isWon() {
    for (const cell of this.boxes) {
      if (!this.isTarget(cell)) {
        return false;
      }
    }
    return true;
  }

  boxesOnTarget() {
    let count = 0;
    for (const cell of this.boxes) {
      if (this.isTarget(cell)) {
        count++;
      }
    }
    return count;
  }

  targetCount() {
    let count = 0;
    for (let i = 0; i < this.targets.length; i++) {
      if (this.targets[i]) {
        count++;
      }
    }
    return count;
  }

  canUndo() {
    return this.history.length > 0;
  }

  clearHistory() {
    this.history.length = 0;
    this.redoStack.length = 0;
    this.moves = 0;
    this.pushes = 0;
  }

  reachable() {
    const seen = new Uint8Array(this.width * this.height);
    const stack = [this.player];
    seen[this.player] = 1;
    const boxSet = new Set(this.boxes);
    while (stack.length) {
      const cell = stack.pop();
      const x = cell % this.width;
      const y = Math.floor(cell / this.width);
      for (let dir = 0; dir < 4; dir++) {
        const nx = x + DX[dir];
        const ny = y + DY[dir];
        if (this.isWall(nx, ny)) {
          continue;
        }
        const next = this.index(nx, ny);
        if (!seen[next] && !boxSet.has(next)) {
          seen[next] = 1;
          stack.push(next);
        }
      }
    }
    return seen;
  }

  pathTo(target) {
    if (target === this.player) {
      return [];
    }
    const prev = new Int32Array(this.width * this.height).fill(-1);
    const prevDir = new Int8Array(this.width * this.height).fill(-1);
    const seen = new Uint8Array(this.width * this.height);
    const boxSet = new Set(this.boxes);
    const queue = [this.player];
    let head = 0;
    for (seen[this.player] = 1; head < queue.length;) {
      const cell = queue[head++];
      const x = cell % this.width;
      const y = Math.floor(cell / this.width);
      for (let dir = 0; dir < 4; dir++) {
        const nx = x + DX[dir];
        const ny = y + DY[dir];
        if (this.isWall(nx, ny)) {
          continue;
        }
        const next = this.index(nx, ny);
        if (!seen[next] && !boxSet.has(next)) {
          seen[next] = 1;
          prev[next] = cell;
          prevDir[next] = dir;
          if (next === target) {
            const path = [];
            let cur = next;
            while (cur !== this.player) {
              path.push(prevDir[cur]);
              cur = prev[cur];
            }
            path.reverse();
            return path;
          }
          queue.push(next);
        }
      }
    }
    return null;
  }
}
