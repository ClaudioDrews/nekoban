/**
 * Static analysis shared by the solver and the hint: dead squares, freeze and
 * 2×2 deadlocks, goal distance tables and the assignment-based cost estimate.
 */
import { DX, DY } from "../core/directions.js";

export function computeDeadSquares(width, height, walls, targets) {
  const cellCount = width * height;
  const dead = new Uint8Array(cellCount);
  const isFloor = (x, y) =>
    x >= 0 && y >= 0 && x < width && y < height && walls[y * width + x] === 0;
  const reachable = new Uint8Array(cellCount);
  const queue = [];
  for (let i = 0; i < cellCount; i++) {
    if (targets[i]) {
      reachable[i] = 1;
      queue.push(i);
    }
  }
  for (let i = 0; i < queue.length; i++) {
    const cell = queue[i];
    const x = cell % width;
    const y = Math.floor(cell / width);
    for (let dir = 0; dir < 4; dir++) {
      const fromX = x - DX[dir];
      const fromY = y - DY[dir];
      const pullerX = fromX - DX[dir];
      const pullerY = fromY - DY[dir];
      if (!isFloor(fromX, fromY) || !isFloor(pullerX, pullerY)) {
        continue;
      }
      const from = fromY * width + fromX;
      if (!reachable[from]) {
        reachable[from] = 1;
        queue.push(from);
      }
    }
  }
  for (let i = 0; i < cellCount; i++) {
    if (!targets[i] && !reachable[i]) {
      dead[i] = 1;
    }
  }
  return {
    width,
    height,
    deadSquare: dead,
  };
}

export function hasSquareDeadlock(width, height, walls, targets, boxes) {
  for (let y = 0; y + 1 < height; y++) {
    for (let x = 0; x + 1 < width; x++) {
      const topLeft = y * width + x;
      const topRight = topLeft + 1;
      const bottomLeft = (y + 1) * width + x;
      const bottomRight = bottomLeft + 1;
      if (
        (walls[topLeft] || boxes[topLeft]) &&
        (walls[topRight] || boxes[topRight]) &&
        (walls[bottomLeft] || boxes[bottomLeft]) &&
        (walls[bottomRight] || boxes[bottomRight]) &&
        ((boxes[topLeft] && !targets[topLeft]) ||
          (boxes[topRight] && !targets[topRight]) ||
          (boxes[bottomLeft] && !targets[bottomLeft]) ||
          (boxes[bottomRight] && !targets[bottomRight]))
      ) {
        return true;
      }
    }
  }
  return false;
}

export function hasSquareDeadlockAt(width, height, walls, targets, boxes, x, y) {
  for (let dy = -1; dy <= 0; dy++) {
    for (let dx = -1; dx <= 0; dx++) {
      const left = x + dx;
      const top = y + dy;
      if (left < 0 || top < 0 || left + 1 >= width || top + 1 >= height) {
        continue;
      }
      const topLeft = top * width + left;
      const topRight = topLeft + 1;
      const bottomLeft = (top + 1) * width + left;
      const bottomRight = bottomLeft + 1;
      if (
        (walls[topLeft] || boxes[topLeft]) &&
        (walls[topRight] || boxes[topRight]) &&
        (walls[bottomLeft] || boxes[bottomLeft]) &&
        (walls[bottomRight] || boxes[bottomRight]) &&
        ((boxes[topLeft] && !targets[topLeft]) ||
          (boxes[topRight] && !targets[topRight]) ||
          (boxes[bottomLeft] && !targets[bottomLeft]) ||
          (boxes[bottomRight] && !targets[bottomRight]))
      ) {
        return true;
      }
    }
  }
  return false;
}

export function lacksPerfectMatching(canReach, boxCount, goalCount) {
  if (boxCount === 0) {
    return false;
  }
  const goalOwner = new Int32Array(goalCount).fill(-1);
  const visited = new Uint8Array(goalCount);
  const tryAssign = (box, depth) => {
    if (depth > goalCount) {
      return false;
    }
    for (let goal = 0; goal < goalCount; goal++) {
      if (
        !!canReach[box * goalCount + goal] &&
        !visited[goal] &&
        ((visited[goal] = 1), goalOwner[goal] === -1 || tryAssign(goalOwner[goal], depth + 1))
      ) {
        goalOwner[goal] = box;
        return true;
      }
    }
    return false;
  };
  for (let box = 0; box < boxCount; box++) {
    visited.fill(0);
    if (!tryAssign(box, 0)) {
      return true;
    }
  }
  return false;
}

const EMPTY_I32 = new Int32Array(0);
const EMPTY_U8 = new Uint8Array(0);
let boxIndexBuffer = EMPTY_I32;
let movableBuffer = EMPTY_U8;

export function hasFrozenBox(width, height, walls, targets, boxes) {
  const boxCount = boxes.length;
  if (!boxCount) {
    return false;
  }
  const cellCount = width * height;
  if (boxIndexBuffer.length < cellCount) {
    boxIndexBuffer = new Int32Array(cellCount);
  }
  if (movableBuffer.length < boxCount * 4) {
    movableBuffer = new Uint8Array(boxCount * 4);
  }
  const boxIndexAt = boxIndexBuffer;
  const canMove = movableBuffer;
  boxIndexAt.fill(-1, 0, cellCount);
  for (let b = 0; b < boxCount; b++) {
    boxIndexAt[boxes[b]] = b;
  }
  canMove.fill(1, 0, boxCount * 4);
  let changed = true;
  while (changed) {
    changed = false;
    for (let b = 0; b < boxCount; b++) {
      const cell = boxes[b];
      const x = cell % width;
      const y = (cell / width) | 0;
      for (let dir = 0; dir < 4; dir++) {
        const slot = b * 4 + dir;
        if (!canMove[slot]) {
          continue;
        }
        const nx = x + DX[dir];
        const ny = y + DY[dir];
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) {
          canMove[slot] = 0;
          changed = true;
          continue;
        }
        const next = ny * width + nx;
        if (walls[next]) {
          canMove[slot] = 0;
          changed = true;
          continue;
        }
        const neighbor = boxIndexAt[next];
        if (neighbor >= 0 && !canMove[neighbor * 4 + ((dir + 2) % 4)]) {
          canMove[slot] = 0;
          changed = true;
        }
      }
    }
  }
  for (let b = 0; b < boxCount; b++) {
    let stuck = true;
    for (let dir = 0; dir < 4; dir++) {
      if (canMove[b * 4 + dir]) {
        stuck = false;
        break;
      }
    }
    if (stuck && !targets[boxes[b]]) {
      return true;
    }
  }
  return false;
}

export const INF = 1073741823;

/**
 * Largest distance table (targets × cells) the analysis will build. The table
 * is an Int32Array, so this is 128 MB. Only a handful of giant levels go past
 * it (Aeternus would need 1.77 GB); for those the hint and the solver refuse
 * instead of exhausting the memory of the tab.
 */
export const MAX_DISTANCE_ENTRIES = 32 * 1024 * 1024;

/** Whether the level is too big for buildDistanceTables (see MAX_DISTANCE_ENTRIES). */
export function analysisTooLarge(width, height, targets) {
  let goals = 0;
  for (let i = 0; i < targets.length; i++) {
    if (targets[i]) {
      goals++;
    }
  }
  return goals * width * height > MAX_DISTANCE_ENTRIES;
}

export function buildDistanceTables(width, height, walls, goals) {
  const cellCount = width * height;
  const distances = new Int32Array(goals.length * cellCount);
  const isFloor = (x, y) =>
    x >= 0 && y >= 0 && x < width && y < height && walls[y * width + x] === 0;
  for (let g = 0; g < goals.length; g++) {
    const offset = g * cellCount;
    const dist = distances.subarray(offset, offset + cellCount);
    dist.fill(INF);
    const queue = [goals[g]];
    dist[goals[g]] = 0;
    for (let qi = 0; qi < queue.length; qi++) {
      const cell = queue[qi];
      const x = cell % width;
      const y = Math.floor(cell / width);
      for (let dir = 0; dir < 4; dir++) {
        const fromX = x - DX[dir];
        const fromY = y - DY[dir];
        const pullerX = fromX - DX[dir];
        const pullerY = fromY - DY[dir];
        if (!isFloor(fromX, fromY) || !isFloor(pullerX, pullerY)) {
          continue;
        }
        const from = fromY * width + fromX;
        if (dist[from] === INF) {
          dist[from] = dist[cell] + 1;
          queue.push(from);
        }
      }
    }
  }
  return {
    distances,
    goals,
    cells: cellCount,
    width,
    height,
  };
}

const scratch = {
  _u: new Float64Array(0),
  _v: new Float64Array(0),
  _p: new Int32Array(0),
  _way: new Int32Array(0),
  _minv: new Float64Array(0),
  _used: new Uint8Array(0),
  u(n) {
    if (this._u.length < n) {
      this._u = new Float64Array(n);
    }
    return this._u;
  },
  v(n) {
    if (this._v.length < n) {
      this._v = new Float64Array(n);
    }
    return this._v;
  },
  p(n) {
    if (this._p.length < n) {
      this._p = new Int32Array(n);
    }
    return this._p;
  },
  way(n) {
    if (this._way.length < n) {
      this._way = new Int32Array(n);
    }
    return this._way;
  },
  minv(n) {
    if (this._minv.length < n) {
      this._minv = new Float64Array(n);
    }
    return this._minv;
  },
  used(n) {
    if (this._used.length < n) {
      this._used = new Uint8Array(n);
    }
    return this._used;
  },
};

function hungarianCost(cost, rows, cols) {
  if (rows === 0 || cols === 0) {
    return 0;
  }
  const n = Math.max(rows, cols);
  const u = scratch.u(n + 1);
  const v = scratch.v(n + 1);
  const p = scratch.p(n + 1);
  const way = scratch.way(n + 1);
  u.fill(0, 0, n + 1);
  v.fill(0, 0, n + 1);
  p.fill(0, 0, n + 1);
  const costAt = (i, j) => (i >= rows || j >= cols ? 0 : cost[i * cols + j]);
  const minv = scratch.minv(n + 1);
  const used = scratch.used(n + 1);
  for (let i = 1; i <= n; i++) {
    p[0] = i;
    let j0 = 0;
    minv.fill(INF);
    used.fill(0);
    do {
      used[j0] = 1;
      const i0 = p[j0];
      let delta = INF;
      let j1 = 0;
      for (let j = 1; j <= n; j++) {
        if (used[j]) {
          continue;
        }
        const cur = costAt(i0 - 1, j - 1) - u[i0] - v[j];
        if (cur < minv[j]) {
          minv[j] = cur;
          way[j] = j0;
        }
        if (minv[j] < delta) {
          delta = minv[j];
          j1 = j;
        }
      }
      if (delta >= INF) {
        return INF;
      }
      for (let j = 0; j <= n; j++) {
        if (used[j]) {
          u[p[j]] += delta;
          v[j] -= delta;
        } else if (j > 0) {
          minv[j] -= delta;
        }
      }
      j0 = j1;
    } while (p[j0] !== 0);
    do {
      const j1 = way[j0];
      p[j0] = p[j1];
      j0 = j1;
    } while (j0);
  }
  let total = 0;
  for (let j = 1; j <= n; j++) {
    if (p[j] === 0) {
      continue;
    }
    const row = p[j] - 1;
    const col = j - 1;
    if (row < rows && col < cols) {
      const c = cost[row * cols + col];
      if (c >= INF) {
        return INF;
      }
      total += c;
    }
  }
  return total;
}

const EMPTY_USED = new Uint8Array(0);
let usedBuffer = EMPTY_USED;

function greedyCost(cost, rows, cols) {
  if (usedBuffer.length < cols) {
    usedBuffer = new Uint8Array(cols);
  }
  const used = usedBuffer;
  used.fill(0, 0, cols);
  let total = 0;
  for (let row = 0; row < rows; row++) {
    let best = INF;
    let bestCol = -1;
    for (let col = 0; col < cols; col++) {
      if (used[col]) {
        continue;
      }
      const c = cost[row * cols + col];
      if (c < best) {
        best = c;
        bestCol = col;
      }
    }
    if (bestCol < 0 || best >= INF) {
      return INF;
    }
    used[bestCol] = 1;
    total += best;
  }
  return total;
}

/**
 * Lower bound on the pushes still needed, from the box-to-target assignment.
 *
 * With `withPenalty` it also adds a penalty for boxes wedged into tight spots.
 * That steers the weighted search, but it makes the estimate inadmissible, so
 * the optimal search (weight 1) must leave it off to stay optimal.
 */
export function estimateCost(ctx, boxes, withPenalty = true) {
  const { tables, walls, targets } = ctx;
  const goalCount = tables.goals.length;
  if (!boxes.length || !goalCount) {
    return 0;
  }
  const matrix = new Int32Array(boxes.length * goalCount);
  let unreachable = false;
  for (let b = 0; b < boxes.length; b++) {
    let anyGoal = false;
    for (let g = 0; g < goalCount; g++) {
      const d = tables.distances[g * tables.cells + boxes[b]];
      matrix[b * goalCount + g] = d;
      if (d < INF) {
        anyGoal = true;
      }
    }
    if (!anyGoal) {
      unreachable = true;
    }
  }
  if (unreachable) {
    return INF;
  }
  let greedy = greedyCost(matrix, boxes.length, goalCount);
  let estimate;
  if (greedy >= INF) {
    estimate = hungarianCost(matrix, boxes.length, goalCount);
  } else {
    let lowerBound = 0;
    for (let b = 0; b < boxes.length; b++) {
      let best = INF;
      for (let g = 0; g < goalCount; g++) {
        const d = matrix[b * goalCount + g];
        if (d < best) {
          best = d;
        }
      }
      lowerBound += best;
    }
    estimate = greedy === lowerBound ? greedy : hungarianCost(matrix, boxes.length, goalCount);
  }
  if (estimate >= INF || !withPenalty) {
    return estimate >= INF ? INF : estimate;
  }
  const { width, height } = tables;
  const boxSet = new Set(boxes);
  for (const cell of boxes) {
    if (targets[cell]) {
      continue;
    }
    const x = cell % width;
    const y = Math.floor(cell / width);
    let blocked = 0;
    for (let dir = 0; dir < 4; dir++) {
      const nx = x + DX[dir];
      const ny = y + DY[dir];
      const outside = nx < 0 || ny < 0 || nx >= width || ny >= height;
      const next = ny * width + nx;
      if (outside || walls[next] === 1 || boxSet.has(next)) {
        blocked++;
      }
    }
    if (blocked >= 3) {
      estimate += 10;
    } else if (blocked === 2) {
      estimate += 2;
    }
  }
  return estimate;
}
