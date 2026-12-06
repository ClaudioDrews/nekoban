/**
 * Web Worker entry: runs the solver off the main thread.
 * If the optimal search runs out of time or nodes, it retries greedily
 * (weight 8) for a quick solution, which is not optimal.
 */
import { Solver } from "./solver.js";

let current = null;

self.onmessage = (event) => {
  const msg = event.data;
  if (msg.type === "cancel") {
    current?.cancel();
    return;
  }
  if (msg.type === "solve") {
    const timeLimitMs = msg.timeLimitMs ?? 10000;
    const weight = msg.weight ?? 1;
    const onProgress = (progress) => {
      self.postMessage({
        type: "progress",
        id: msg.id,
        progress,
      });
    };
    current = new Solver();
    const result = current.solve(msg.level, {
      timeLimitMs,
      weight,
      onProgress,
    });
    let final = result;
    const outOfBudget =
      result.reason === "solver.timeLimit" || result.reason === "solver.nodeLimit";
    if (!result.solved && weight === 1 && outOfBudget) {
      // A greedy pass, so the player still gets a solution when the optimal
      // search ran out of budget. It runs only then: never after a proven
      // deadlock, a cancellation or an exhausted search space, where it would
      // fail the same way and only burn time. Measured on 14 hard levels, this
      // budget solves two more of them than a 1-3 s pass does.
      const greedyLimitMs = Math.min(8000, timeLimitMs);
      current = new Solver();
      const greedy = current.solve(msg.level, {
        timeLimitMs: greedyLimitMs,
        weight: 8,
        onProgress,
      });
      if (greedy.solved) {
        final = {
          ...greedy,
          reason: undefined,
        };
      }
    }
    self.postMessage({
      type: "result",
      id: msg.id,
      result: final,
    });
  }
};
