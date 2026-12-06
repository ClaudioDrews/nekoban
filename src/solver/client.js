/**
 * Main-thread client for the solver worker.
 */
import { t } from "../i18n/index.js";
function createSolverWorker() {
  const source = globalThis.__SOKOBAN_WORKER_SOURCE__;
  if (source) {
    const blob = new Blob([source], {
      type: "text/javascript",
    });
    return new Worker(URL.createObjectURL(blob));
  }
  return new Worker(new URL("./worker.js", import.meta.url), {
    type: "module",
  });
}

class SolverClient {
  worker;
  nextId = 1;
  pending = new Map();

  constructor() {
    this.worker = createSolverWorker();
    this.worker.onmessage = (event) => {
      const msg = event.data;
      const job = this.pending.get(msg.id);
      if (job) {
        if (msg.type === "progress") {
          job.onProgress?.(msg.progress);
        } else {
          this.pending.delete(msg.id);
          const result = msg.result;
          if (result.reason) {
            result.reason = t(result.reason);
          }
          job.resolve(result);
        }
      }
    };
    this.worker.onerror = (event) => {
      const error = new Error(event.message || t("game.solverError"));
      for (const job of this.pending.values()) {
        job.reject(error);
      }
      this.pending.clear();
    };
  }

  solve(level, options = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, {
        resolve,
        reject,
        onProgress: options.onProgress,
      });
      const msg = {
        type: "solve",
        id,
        level,
        timeLimitMs: options.timeLimitMs,
      };
      this.worker.postMessage(msg);
    });
  }

  cancel() {
    const msg = {
      type: "cancel",
      id: 0,
    };
    this.worker.postMessage(msg);
  }

  dispose() {
    this.worker.terminate();
    this.pending.clear();
  }
}

let solverClient = null;

export function getSolver() {
  solverClient ||= new SolverClient();
  return solverClient;
}
