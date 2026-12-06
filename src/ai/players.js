/**
 * AI opponents for the duel: local solver or a language model via OpenRouter.
 */
import { t } from "../i18n/index.js";
import { chatText } from "./openrouter.js";
import { DUEL_INSTRUCTIONS, duelTurnPrompt } from "./prompts.js";
import { DOWN, LEFT, RIGHT, UP } from "../core/directions.js";
import { getSolver } from "../solver/client.js";
import { findHintPush } from "../solver/hint.js";

const DIR_BY_NAME = {
  u: UP,
  d: DOWN,
  l: LEFT,
  r: RIGHT,
  up: UP,
  down: DOWN,
  left: LEFT,
  right: RIGHT,
  cima: UP,
  baixo: DOWN,
  esquerda: LEFT,
  direita: RIGHT,
};

function parseDirection(text) {
  const letter = /\b([udlr])\b/i.exec(text.toLowerCase());
  if (letter) {
    return DIR_BY_NAME[letter[1]] ?? null;
  }
  const word = /\b(up|down|left|right|cima|baixo|esquerda|direita)\b/i.exec(text.toLowerCase());
  return word ? (DIR_BY_NAME[word[1]] ?? null) : null;
}

function boardToAscii(board) {
  const boxSet = new Set(board.boxes);
  const rows = [];
  for (let y = 0; y < board.height; y++) {
    let row = "";
    for (let x = 0; x < board.width; x++) {
      const cell = y * board.width + x;
      if (board.walls[cell]) {
        row += "#";
      } else if (cell === board.player) {
        row += board.targets[cell] ? "+" : "@";
      } else if (boxSet.has(cell)) {
        row += board.targets[cell] ? "*" : "$";
      } else if (board.targets[cell]) {
        row += ".";
      } else {
        row += " ";
      }
    }
    rows.push(row);
  }
  return rows.join(`
`);
}

export class SolverPlayer {
  plan = [];
  planIndex = 0;
  busy = false;
  /** Earliest moment a new solve may be attempted after a failed one. */
  retryAt = 0;

  constructor(skill = 3) {
    this.skill = skill;
  }

  reset() {
    this.plan = [];
    this.planIndex = 0;
    this.retryAt = 0;
  }

  async nextMove(board) {
    if (this.busy || board.isWon()) {
      return null;
    }
    if (this.planIndex >= this.plan.length) {
      if (Date.now() < this.retryAt) {
        return null;
      }
      this.busy = true;
      try {
        const result = await getSolver("ai").solve(
          {
            width: board.width,
            height: board.height,
            walls: board.walls,
            targets: board.targets,
            boxes: board.boxes,
            player: board.player,
          },
          {
            timeLimitMs: 4000,
          },
        );
        this.plan = result.solved ? result.solution.toLowerCase().split("") : [];
        this.planIndex = 0;
        if (!this.plan.length) {
          // No solution in time: take one push from the instant hint instead of
          // standing still, and wait before trying the solver again.
          this.plan = this.hintPlan(board);
          this.retryAt = Date.now() + 2000;
        }
      } catch {
        this.plan = [];
        this.retryAt = Date.now() + 2000;
      } finally {
        this.busy = false;
      }
    }
    if (!this.plan.length) {
      return null;
    }
    if (this.skill <= 1 && Math.random() < 0.35) {
      const options = legalMoves(board);
      if (options.length) {
        // The plan was made for the position before this detour: drop it.
        this.plan = [];
        this.planIndex = 0;
        return {
          dir: options[Math.floor(Math.random() * options.length)],
          note: t("game.aiExploring"),
        };
      }
    }
    const letter = this.plan[this.planIndex++];
    const dir = DIR_BY_NAME[letter];
    if (dir === undefined) {
      return null;
    } else {
      return {
        dir,
        note: t("game.aiPush", { number: this.planIndex }),
      };
    }
  }

  /** One push from the instant hint, as the walk to the pushing cell plus the push. */
  hintPlan(board) {
    const hint = findHintPush({
      width: board.width,
      height: board.height,
      walls: board.walls,
      targets: board.targets,
      boxes: board.boxes,
      player: board.player,
    });
    if (!hint) {
      return [];
    }
    const path = board.pathTo(hint.standCell) ?? [];
    return [...path, hint.dir].map((dir) => "urdl"[dir]);
  }
}

function legalMoves(board) {
  const dirs = [];
  for (let dir = 0; dir < 4; dir++) {
    if (board.step(dir)) {
      board.undo();
      dirs.push(dir);
    }
  }
  return dirs;
}

/** Invalid answers in a row after which the model is replaced by the solver. */
const MAX_INVALID_REPLIES = 3;

export class LlmPlayer {
  /** Earlier turns as { prompt, reply } pairs, oldest first. */
  history = [];
  /** Answers in a row that gave no legal move. */
  invalidStreak = 0;
  /**
   * True once the model gave MAX_INVALID_REPLIES unusable answers in a row.
   * From then on the local solver plays, so a model that cannot answer does
   * not keep spending paid calls without moving.
   */
  gaveUp = false;
  fallback = null;

  constructor(config, skill = 3) {
    this.config = config;
    this.skill = skill;
  }

  reset() {
    this.history = [];
    this.invalidStreak = 0;
    this.fallback?.reset();
  }

  async nextMove(board) {
    if (this.gaveUp) {
      this.fallback ||= new SolverPlayer(this.skill);
      return this.fallback.nextMove(board);
    }
    const ascii = boardToAscii(board);
    const total = board.boxes.length;
    const onTarget = board.boxesOnTarget();
    const prompt = duelTurnPrompt({ board: ascii, onTarget, total });
    const messages = [
      {
        role: "system",
        content: DUEL_INSTRUCTIONS,
      },
    ];
    // Earlier turns as board/answer pairs, so each answer has the position it
    // was made for, and the current board comes last.
    for (const turn of this.history.slice(-4)) {
      messages.push({
        role: "user",
        content: turn.prompt,
      });
      messages.push({
        role: "assistant",
        content: turn.reply,
      });
    }
    messages.push({
      role: "user",
      content: prompt,
    });
    const reply = await chatText(messages, this.config, {
      temperature: this.skill >= 3 ? 0.2 : 0.8,
      // Room for models that reason before answering; the reply itself is one letter.
      maxTokens: 512,
    });
    const dir = parseDirection(reply);
    if (dir === null || !board.step(dir)) {
      // An unusable answer is left out of the history, so the next turn does
      // not show the model its own mistake as an example to follow.
      this.invalidStreak++;
      if (this.invalidStreak >= MAX_INVALID_REPLIES) {
        this.gaveUp = true;
      }
      return null;
    } else {
      board.undo();
      this.invalidStreak = 0;
      this.history.push({
        prompt,
        reply,
      });
      return {
        dir,
        note: t("game.aiModel"),
      };
    }
  }
}
