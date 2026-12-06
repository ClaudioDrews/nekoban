/**
 * Instant hint: the best single push by the cost estimate, avoiding deadlocks.
 *
 * The estimate only looks one push ahead, so it can pick a push that leaves the
 * level unsolvable (pushing a box off its target into a dead end, for example).
 * The best candidates are therefore checked with a short solver run, and a push
 * after which the level is proven unsolvable is never offered.
 */
import { DX, DY } from "../core/directions.js";
import {
  INF,
  analysisTooLarge,
  buildDistanceTables,
  computeDeadSquares,
  estimateCost,
  hasFrozenBox,
} from "./analysis.js";
import { Solver } from "./solver.js";

/** Solver outcomes that prove a position has no solution. */
const PROVEN_UNSOLVABLE = new Set([
  "solver.noSolution",
  "solver.frozenBoxes",
  "solver.distinctTargets",
  "solver.unreachableTarget",
]);
// The check runs on the main thread: each candidate gets a short run, and the
// whole check stops after a small total budget. A candidate that is not
// proven unsolvable in time is accepted, as the plain estimate would.
const CHECK_CANDIDATES = 8;
const CHECK_MS_EACH = 40;
const CHECK_MS_TOTAL = 160;
// With many boxes a single step of the search is already slow and a short run
// proves nothing, so the check is skipped and the estimate decides alone.
const CHECK_MAX_BOXES = 24;

function provenUnsolvable(level, boxes, player, timeLimitMs) {
  const result = new Solver().solve(
    {
      width: level.width,
      height: level.height,
      walls: level.walls,
      targets: level.targets,
      boxes,
      player,
    },
    {
      timeLimitMs,
      nodeLimit: 50000,
      weight: 8,
      // The budget is tiny: look at the clock on every node, not every 128.
      timeCheckEvery: 1,
    },
  );
  return !result.solved && PROVEN_UNSOLVABLE.has(result.reason);
}

export function findHintPush(level) {
  const { width, height, walls, targets, boxes, player } = level;
  const cellCount = width * height;
  if (analysisTooLarge(width, height, targets)) {
    return null;
  }
  const goals = [];
  for (let i = 0; i < targets.length; i++) {
    if (targets[i]) {
      goals.push(i);
    }
  }
  if (!goals.length) {
    return null;
  }
  const dead = computeDeadSquares(width, height, walls, targets).deadSquare;
  const ctx = {
    tables: buildDistanceTables(width, height, walls, goals),
    walls,
    targets,
  };
  const occupied = new Uint8Array(cellCount);
  for (const cell of boxes) {
    occupied[cell] = 1;
  }
  const reach = new Uint8Array(cellCount);
  const queue = [player];
  reach[player] = 1;
  for (let qi = 0; qi < queue.length; qi++) {
    const cell = queue[qi];
    const x = cell % width;
    const y = (cell / width) | 0;
    for (let dir = 0; dir < 4; dir++) {
      const nx = x + DX[dir];
      const ny = y + DY[dir];
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) {
        continue;
      }
      const next = ny * width + nx;
      if (!reach[next] && walls[next] !== 1 && !occupied[next]) {
        reach[next] = 1;
        queue.push(next);
      }
    }
  }
  const candidates = [];
  for (const box of boxes) {
    const x = box % width;
    const y = (box / width) | 0;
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
      if (walls[stand] === 1 || occupied[stand] || !reach[stand] || dead[target]) {
        continue;
      }
      const nextBoxes = boxes.slice();
      nextBoxes[nextBoxes.indexOf(box)] = target;
      const nextOccupied = new Uint8Array(occupied);
      nextOccupied[box] = 0;
      nextOccupied[target] = 1;
      if (hasFrozenBox(width, height, walls, targets, nextBoxes)) {
        continue;
      }
      const cost = estimateCost(ctx, nextBoxes);
      if (cost >= INF) {
        continue;
      }
      candidates.push({
        score: cost - (targets[target] ? 1 : 0),
        nextBoxes,
        hint: {
          dir,
          boxCell: box,
          standCell: stand,
        },
      });
    }
  }
  // Stable sort: equal scores keep the order the loop found them in.
  candidates.sort((a, b) => a.score - b.score);
  const deadline = Date.now() + CHECK_MS_TOTAL;
  for (let i = 0; i < candidates.length; i++) {
    const { nextBoxes, hint } = candidates[i];
    const left = deadline - Date.now();
    if (boxes.length > CHECK_MAX_BOXES || i >= CHECK_CANDIDATES || left <= 0) {
      return hint; // out of budget: trust the estimate
    }
    // After the push the player stands where the box was.
    if (!provenUnsolvable(level, nextBoxes, hint.boxCell, Math.min(CHECK_MS_EACH, left))) {
      return hint;
    }
  }
  // Every push leads to a proven dead end: there is nothing to suggest.
  return null;
}
