/**
 * Instant hint: best single push by the cost estimate, avoiding deadlocks.
 */
import { DX, DY } from "../core/directions.js";
import {
  INF,
  buildDistanceTables,
  computeDeadSquares,
  estimateCost,
  hasFrozenBox,
} from "./analysis.js";

export function findHintPush(level) {
  const { width, height, walls, targets, boxes, player } = level;
  const cellCount = width * height;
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
  let best = null;
  let bestScore = Infinity;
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
      const score = cost - (targets[target] ? 1 : 0);
      if (score < bestScore) {
        bestScore = score;
        best = {
          dir,
          boxCell: box,
          standCell: stand,
        };
      }
    }
  }
  return best;
}
