/**
 * AI opponents for the duel: local solver or a language model via OpenRouter.
 */
import { chatText } from "./openrouter.js";
import { DOWN, LEFT, RIGHT, UP } from "../core/directions.js";
import { getSolver } from "../solver/client.js";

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

  constructor(skill = 3) {
    this.skill = skill;
  }

  reset() {
    this.plan = [];
    this.planIndex = 0;
  }

  async nextMove(board) {
    if (this.busy || board.isWon()) {
      return null;
    }
    if (this.planIndex >= this.plan.length) {
      this.busy = true;
      try {
        const result = await getSolver().solve(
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
      } catch {
        this.plan = [];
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
        return {
          dir: options[Math.floor(Math.random() * options.length)],
          note: "explorando",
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
        note: `push ${this.planIndex}`,
      };
    }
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

export class LlmPlayer {
  history = [];

  constructor(config, skill = 3) {
    this.config = config;
    this.skill = skill;
  }

  reset() {
    this.history = [];
  }

  async nextMove(board) {
    const ascii = boardToAscii(board);
    const total = board.boxes.length;
    const onTarget = board.boxesOnTarget();
    const system = [
      "Você é um jogador de Nekoban. Empurre as caixas ($) para os alvos (.).",
      "Responda SEMPRE com uma única letra maiúscula indicando a direção do próximo movimento:",
      "U = cima, D = baixo, L = esquerda, R = direita.",
      "Não empurre uma caixa para uma parede ou para outra caixa, e nunca fique preso.",
    ].join(" ");
    const prompt = `Tabuleiro atual:
${ascii}

Caixas: ${onTarget}/${total} no alvo.
Qual é o próximo movimento? Responda só com U, D, L ou R.`;
    const messages = [
      {
        role: "system",
        content: system,
      },
      {
        role: "user",
        content: prompt,
      },
    ];
    for (const msg of this.history.slice(-4)) {
      messages.push(msg);
    }
    const reply = await chatText(messages, this.config, {
      temperature: this.skill >= 3 ? 0.2 : 0.8,
      maxTokens: 40,
    });
    this.history.push({
      role: "assistant",
      content: reply,
    });
    const dir = parseDirection(reply);
    if (dir === null || !board.step(dir)) {
      return null;
    } else {
      board.undo();
      return {
        dir,
        note: "modelo",
      };
    }
  }
}
