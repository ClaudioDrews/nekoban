/**
 * Web Worker entry: runs the solver off the main thread.
 * If the normal search fails, retries greedily (weight 8) for a quick solution.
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
    current = new Solver();
    const timeLimitMs = msg.timeLimitMs ?? 10000;
    const result = current.solve(msg.level, {
      timeLimitMs,
      weight: msg.weight ?? 1,
      onProgress: (progress) => {
        const out = {
          type: "progress",
          id: msg.id,
          progress,
        };
        self.postMessage(out);
      },
    });
    let final = result;
    if (!result.solved && (msg.weight ?? 1) === 1) {
      current = new Solver();
      const greedy = current.solve(msg.level, {
        timeLimitMs: Math.min(8000, timeLimitMs),
        weight: 8,
        onProgress: (progress) => {
          const out = {
            type: "progress",
            id: msg.id,
            progress,
          };
          self.postMessage(out);
        },
      });
      if (greedy.solved) {
        final = {
          ...greedy,
          reason: undefined,
        };
      }
    }
    const reply = {
      type: "result",
      id: msg.id,
      result: final,
    };
    self.postMessage(reply);
  }
};
