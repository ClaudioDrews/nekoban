/**
 * Game screen: input (d-pad, swipe, tap, keyboard), HUD, hints, solution
 * playback, duel mode and session recording.
 */
import { t } from "../i18n/index.js";
import { LlmPlayer, SolverPlayer } from "../ai/players.js";
import { DOWN, DX, DY, LEFT, RIGHT, UP } from "../core/directions.js";
import { el, on } from "../dom.js";
import { Board } from "../game/board.js";
import { playSound, unlockAudio } from "../game/sound.js";
import { icon } from "../icons.js";
import { hasNextLevel, nextLevelParams } from "../levels/sequence.js";
import { parseLevel } from "../levels/xsb.js";
import { bumpCharacter } from "../render/character.js";
import { Renderer } from "../render/renderer.js";
import { showLevelInfo } from "./level-info.js";
import { analysisTooLarge, computeDeadSquares, hasFrozenBox } from "../solver/analysis.js";
import { getSolver } from "../solver/client.js";
import { findHintPush } from "../solver/hint.js";
import { clearVibesGame, getVibesGame, recordSession, saveVibesGame } from "../storage.js";
import { getTheme, loadCharacterSheet, loadThemeImage } from "../themes.js";
import { showModal, toast } from "../ui.js";
import { onInputTypeChange, touchControlsVisible } from "../input-mode.js";
import { markSolved } from "./levels.js";
import { themesScreen } from "./themes.js";
import { canLeave, inGameVibes, leaveToGameVibes } from "../vibes.js";

const DIR_BY_KEY = {
  up: UP,
  right: RIGHT,
  down: DOWN,
  left: LEFT,
};

const DIR_VECTORS = [
  {
    dx: 0,
    dy: -1,
  },
  {
    dx: 1,
    dy: 0,
  },
  {
    dx: 0,
    dy: 1,
  },
  {
    dx: -1,
    dy: 0,
  },
];

function hashString(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

/** Bumped by every direct input; an auto-walk stops as soon as it changes. */
let inputSeq = 0;

/**
 * A game left for the theme picker, kept so that coming back does not throw the
 * position away. Only one is ever pending: opening any other game drops it.
 */
const resumedGames = new Map();

/**
 * The attempt of a game left for the theme picker. It is recorded only if the
 * page goes away before the game is resumed, so a tab closed while the player
 * is choosing a theme does not lose the attempt.
 */
let pendingThemeAttempt = null;
let pagehideBound = false;

function flushPendingThemeAttempt() {
  const pending = pendingThemeAttempt;
  pendingThemeAttempt = null;
  if (pending) {
    recordSession(pending.session);
  }
}

function armPendingThemeAttempt(key, session) {
  // An attempt left behind by an earlier trip is recorded before the new one.
  flushPendingThemeAttempt();
  pendingThemeAttempt = { key, session };
  if (!pagehideBound) {
    pagehideBound = true;
    window.addEventListener("pagehide", flushPendingThemeAttempt);
  }
}

function gameKey(params) {
  return `${params.packId}|${params.levelIndex}|${params.puzzleId ?? ""}|${hashString(params.xsb)}`;
}

/**
 * Opens the game saved in Game Vibes, where the player left it, if there is
 * one. Returns whether it did.
 */
export function resumeVibesGame(app) {
  const saved = getVibesGame();
  if (!saved?.params?.xsb || !saved.state) {
    return false;
  }
  // Handed to the screen like a game coming back from the theme picker; the
  // clock goes on from the time already played.
  const now = Date.now();
  const perf = performance.now();
  const elapsed = Math.max(0, saved.elapsedMs || 0);
  resumedGames.clear();
  resumedGames.set(gameKey(saved.params), {
    ...saved.state,
    leftAt: now,
    leftPerf: perf,
    startedAt: now - elapsed,
    startedPerf: perf - elapsed,
  });
  app.navigate((screenCtx) => gameScreen(screenCtx, saved.params), {
    title: t("common.playing"),
  });
  return true;
}

export function gameScreen(ctx, params) {
  const root = el("div", {
    class: "game",
  });
  let board;
  try {
    board = new Board(
      parseLevel(
        params.levelName,
        params.xsb.split(`
`),
      ),
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : t("common.invalidLevel");
    return {
      el: el(
        "div",
        {
          class: "scroll",
        },
        el(
          "div",
          {
            class: "card",
          },
          el("h2", {
            text: t("common.invalidLevel"),
          }),
          el("p", {
            text: message,
          }),
        ),
      ),
    };
  }
  const theme = getTheme(ctx.settings.themeId);
  const assets = loadThemeImage(theme)
    .catch(() => null)
    .then(async (image) => ({
      image,
      character: image ? await loadCharacterSheet(theme).catch(() => null) : null,
    }));
  const stage = el("div", {
    class: "game-stage",
  });
  const hud = el("div", {
    class: "game-hud",
  });
  const movesPill = el("span", {
    class: "hud-pill",
    text: t("count.shortMoves", { count: 0 }),
  });
  const pushesPill = el("span", {
    class: "hud-pill",
    text: t("count.pushes", { count: 0 }),
  });
  const timePill = el("span", {
    class: "hud-pill",
    text: "0:00",
  });
  hud.append(movesPill, pushesPill, timePill);
  const canvas = el("canvas");
  const renderer = new Renderer(canvas);
  let aiCanvas = null;
  let aiRenderer = null;
  let aiBoard = null;
  let aiHud = null;
  let aiThinkingPill = null;
  if (params.mode === "ai") {
    aiCanvas = el("canvas");
    aiRenderer = new Renderer(aiCanvas);
    aiBoard = board.clone();
    // Shown while the opponent is computing its move; the pill before it is
    // the score, which only changes once the move lands.
    aiThinkingPill = el("span", {
      class: "hud-pill ai thinking",
      text: t("game.aiThinking"),
      "aria-live": "polite",
    });
    aiHud = el(
      "div",
      {
        class: "hud-ai",
      },
      el("span", {
        class: "hud-pill ai",
        text: t("common.ai"),
      }),
      el("span", {
        class: "hud-pill ai",
        text: t("count.shortMoves", { count: 0 }),
      }),
      aiThinkingPill,
    );
    stage.append(
      canvas,
      aiCanvas,
      el("div", {
        class: "split-divider",
      }),
      aiHud,
    );
  } else {
    stage.append(canvas);
  }
  stage.append(hud);
  const bar = el("div", {
    class: "game-bar",
  });
  const controls = el("div", {
    class: "controls",
  });
  root.append(stage, bar, controls);
  let aiPlayer = null;
  let aiTimer = 0;
  let aiThinking = false;
  // The HUD pill is the only sign the player gets that the opponent is still
  // working. It waits a moment before showing: with a cached plan the opponent
  // answers in milliseconds, and a pill that flashes is worse than none. Once
  // shown it stays long enough to be read.
  const THINKING_DELAY = 150;
  const THINKING_MIN = 400;
  let thinkingOnTimer = 0;
  let thinkingOffTimer = 0;
  const showAiThinking = () => {
    if (!aiThinkingPill) {
      return;
    }
    window.clearTimeout(thinkingOffTimer);
    thinkingOffTimer = 0;
    aiThinkingPill.classList.add("on");
  };
  const hideAiThinking = () => {
    window.clearTimeout(thinkingOnTimer);
    thinkingOnTimer = 0;
    if (!aiThinkingPill?.classList.contains("on")) {
      return; // it never appeared
    }
    window.clearTimeout(thinkingOffTimer);
    thinkingOffTimer = window.setTimeout(() => {
      thinkingOffTimer = 0;
      aiThinkingPill?.classList.remove("on");
    }, THINKING_MIN);
  };
  const setAiThinking = (on) => {
    aiThinking = on;
    if (!on) {
      hideAiThinking();
      return;
    }
    window.clearTimeout(thinkingOffTimer);
    thinkingOffTimer = 0;
    if (aiThinkingPill && !aiThinkingPill.classList.contains("on") && !thinkingOnTimer) {
      thinkingOnTimer = window.setTimeout(() => {
        thinkingOnTimer = 0;
        showAiThinking();
      }, THINKING_DELAY);
    }
  };
  let startedAt = Date.now();
  let finished = false;
  let solving = false;
  let replayQueue = null;
  let replayTimer = 0;
  let destroyed = false;
  let session = null;
  let hintsUsed = 0;
  let solverAssisted = false;
  let sessionSaved = false;
  let pausedAt = 0; // Date.now() when paused, 0 while playing
  let pausedPerf = 0;
  const updateClock = () => {
    if (finished) {
      return;
    }
    const now = pausedAt || Date.now();
    const secs = Math.floor((now - startedAt) / 1000);
    timePill.textContent = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
  };
  const clockInterval = window.setInterval(updateClock, 500);
  let startedPerf = performance.now();
  let undos = 0;
  let refreshHover = () => {}; // set up with the mouse handlers below
  // In Game Vibes a solo game is saved on every move, so closing Game Vibes or
  // reloading never loses the player's place; it is dropped once the level is
  // won or left.
  const keepsVibesGame = inGameVibes && !params.playtest && params.mode !== "ai";
  const saveVibesProgress = () => {
    if (!keepsVibesGame || finished || destroyed) {
      return;
    }
    saveVibesGame({
      key: gameKey(params),
      params,
      elapsedMs: Math.round(performance.now() - startedPerf),
      state: {
        boxes: board.boxes.slice(),
        player: board.player,
        moves: board.moves,
        pushes: board.pushes,
        history: board.history.slice(),
        redoStack: board.redoStack.slice(),
        session,
        sessionSaved,
        undos,
        hintsUsed,
        solverAssisted,
      },
    });
  };
  const dropVibesProgress = () => {
    // Only this game's save: "Next level" builds the next screen first.
    if (keepsVibesGame && getVibesGame()?.key === gameKey(params)) {
      clearVibesGame();
    }
  };
  const updateHud = () => {
    movesPill.textContent = t("count.shortMoves", { count: board.moves });
    pushesPill.textContent = t("count.pushes", { count: board.pushes });
    refreshHover();
    saveVibesProgress();
  };
  const tryMove = (dir) => {
    if (finished || solving) {
      return false;
    }
    const prevPlayer = board.player;
    const prevBoxes = board.boxes.slice();
    const move = board.step(dir);
    if (!move) {
      bumpCharacter(renderer, dir);
      renderer.fxBump(dir);
      return false;
    }
    let boxIndex = -1;
    if (move.boxFrom >= 0) {
      boxIndex = prevBoxes.indexOf(move.boxFrom);
    }
    renderer.animate(
      prevPlayer,
      board.player,
      boxIndex >= 0 ? boxIndex : undefined,
      move.boxTo >= 0 ? move.boxTo : undefined,
    );
    updateHud();
    feedback(move.boxFrom >= 0 ? "push" : "move");
    if (board.isWon()) {
      onWin();
    }
    return true;
  };
  const feedback = (kind = "move") => {
    if (ctx.settings.hapticsEnabled && "vibrate" in navigator) {
      try {
        navigator.vibrate(kind === "push" ? 14 : 8);
      } catch {}
    }
    playSound(kind, ctx.settings.soundEnabled);
  };
  /**
   * Records the current attempt as not completed, once, at the moment it ends
   * (restart, leaving, or a lost duel), so its time stops there.
   */
  const recordUnfinished = () => {
    if (!session || sessionSaved || board.moves === 0) {
      return;
    }
    session.completed = false;
    session.finishedAt = Date.now();
    session.elapsedMs = Math.round(performance.now() - startedPerf);
    session.moves = board.moves;
    session.pushes = board.pushes;
    session.undos = undos;
    session.hintsUsed = hintsUsed;
    session.solverAssisted = solverAssisted;
    recordSession(session);
    sessionSaved = true;
  };
  // The win dialog opens after the celebration; restart cancels it.
  let winDialogTimer = 0;
  const onWin = () => {
    if (finished) {
      return;
    }
    finished = true;
    dropVibesProgress();
    updateClock();
    feedback("win");
    window.clearTimeout(replayTimer);
    stopAi();
    if (!params.playtest) {
      markSolved(params.packId, params.levelIndex, params.levelId);
    }
    if (session && !sessionSaved) {
      sessionSaved = true;
      session.completed = true;
      session.finishedAt = Date.now();
      session.elapsedMs = Math.round(performance.now() - startedPerf);
      session.moves = board.moves;
      session.pushes = board.pushes;
      session.undos = undos;
      session.hintsUsed = hintsUsed;
      session.solverAssisted = solverAssisted;
      recordSession(session);
    }
    const aiWon = aiBoard?.isWon() ?? false;
    const title =
      params.mode === "ai" ? (aiWon ? t("game.aiWon") : t("game.youWon")) : t("game.completed");
    const body = el("div");
    body.append(
      el("p", {
        text: t("game.resultSummary", {
          moves: t("count.moves", { count: board.moves }),
          pushes: t("count.pushes", { count: board.pushes }),
          time: timePill.textContent,
        }),
      }),
    );
    if (params.mode === "ai" && aiBoard) {
      body.append(
        el("p", {
          text: t("game.aiResult", {
            moves: t("count.moves", { count: aiBoard.moves }),
            pushes: t("count.pushes", { count: aiBoard.pushes }),
          }),
        }),
      );
    }
    const actions = [];
    if (hasNextLevel(params)) {
      actions.push({
        label: t("game.nextLevel"),
        primary: true,
        onClick: () => {
          const next = nextLevelParams(params);
          if (next) {
            ctx.app.navigate((screenCtx) => gameScreen(screenCtx, next), {
              title: t("common.playing"),
              replace: true,
            });
          }
        },
      });
    }
    actions.push({
      label: t("game.replay"),
      onClick: () => restart(),
    });
    actions.push({
      label: t("common.back"),
      onClick: () => ctx.app.back(),
    });
    renderer.celebrate();
    window.clearTimeout(winDialogTimer);
    winDialogTimer = window.setTimeout(() => {
      winDialogTimer = 0;
      // A restart during the celebration starts a new attempt: the dialog of
      // the one just won must not appear over it.
      if (!destroyed && finished) {
        showModal({
          title,
          body,
          actions,
          keyboardActions: true,
        });
      }
    }, 900);
  };
  // Pause: stops the clock and the AI opponent while a pause or help dialog is open.
  const pauseClock = () => {
    if (pausedAt || finished || destroyed) {
      return false;
    }
    pausedAt = Date.now();
    pausedPerf = performance.now();
    stopAi();
    return true;
  };
  const resumeClock = () => {
    if (!pausedAt || destroyed) {
      return;
    }
    startedAt += Date.now() - pausedAt;
    startedPerf += performance.now() - pausedPerf;
    pausedAt = 0;
    if (!finished) {
      startAi();
    }
  };
  const showPause = () => {
    if (finished || document.querySelector(".overlay") || !pauseClock()) {
      return false;
    }
    // In Game Vibes, Q on the pause screen goes back to its list.
    const leaving = canLeave();
    const onLeaveKey = (event) => {
      if ((event.key === "q" || event.key === "Q") && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault();
        event.stopPropagation();
        leaveToGameVibes();
      }
    };
    if (leaving) {
      document.addEventListener("keydown", onLeaveKey, true);
    }
    showModal({
      title: t("game.paused"),
      body: leaving
        ? el("p", {
            class: "vibes-leave",
            html: t("vibes.leaveHint"),
          })
        : undefined,
      actions: [
        {
          label: t("game.resume"),
          primary: true,
        },
        {
          label: t("game.restart"),
          onClick: () => {
            resumeClock();
            restart();
          },
        },
        {
          label: t("game.levelPicker"),
          onClick: () => {
            resumeClock(); // so the time recorded for this attempt leaves out the pause
            ctx.app.back();
          },
        },
      ],
      keyboardActions: true,
      onClose: () => {
        document.removeEventListener("keydown", onLeaveKey, true);
        resumeClock();
      },
    });
    return true;
  };
  const restart = () => {
    if (solving) {
      // The board belongs to the search in progress; restarting would make the
      // solution that arrives unusable.
      busyNotice();
      return;
    }
    // A won attempt was already recorded as completed: this records only an
    // attempt still open, so it is never added twice.
    recordUnfinished();
    if (session) {
      session = {
        ...session,
        id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
        startedAt: Date.now(),
        completed: false,
        restarts: (session.restarts ?? 0) + 1,
      };
      sessionSaved = false;
      undos = 0;
      hintsUsed = 0;
      solverAssisted = false;
    }
    const fresh = new Board(
      parseLevel(
        params.levelName,
        params.xsb.split(`
`),
      ),
    );
    board.boxes = fresh.boxes;
    board.player = fresh.player;
    board.clearHistory();
    board.moves = 0;
    board.pushes = 0;
    finished = false;
    startedAt = Date.now();
    startedPerf = performance.now();
    updateHud();
    renderer.attach(board);
    if (aiBoard) {
      const copy = fresh.clone();
      aiBoard.boxes = copy.boxes;
      aiBoard.player = copy.player;
      aiBoard.clearHistory();
      aiBoard.moves = 0;
      aiBoard.pushes = 0;
      aiRenderer?.attach(aiBoard);
      aiPlayer?.reset();
    }
    window.clearTimeout(winDialogTimer);
    winDialogTimer = 0;
    stopReplay();
    stopAi();
    if (!pausedAt) {
      startAi();
    }
  };
  // Set once the model gave up (too many unusable answers): later starts of the
  // AI (after a pause or restart) use the solver instead of calling it again.
  let llmGaveUp = false;
  const createAiPlayer = () =>
    ctx.settings.openRouterKey && !llmGaveUp
      ? new LlmPlayer(
          {
            apiKey: ctx.settings.openRouterKey,
            model: ctx.settings.openRouterModel,
            referer: location.origin,
            appTitle: "Nekoban",
          },
          ctx.settings.aiSkill,
        )
      : new SolverPlayer(ctx.settings.aiSkill);
  // Each start of the AI gets a new generation; a move that was still being
  // computed when the AI was stopped (pause, restart) is then dropped.
  let aiGeneration = 0;
  const startAi = () => {
    if (params.mode !== "ai" || !aiBoard) {
      return;
    }
    aiPlayer = createAiPlayer();
    const generation = ++aiGeneration;
    const tick = async () => {
      if (!destroyed && !finished && !!aiBoard && !aiThinking && generation === aiGeneration) {
        setAiThinking(true);
        try {
          const aiMove = await aiPlayer.nextMove(aiBoard);
          if (aiPlayer.gaveUp && !llmGaveUp) {
            llmGaveUp = true;
            const error = aiPlayer.gaveUpError;
            toast(
              error
                ? t("game.aiFallbackError", { message: error.message || t("game.aiError") })
                : t("game.aiFallback"),
              4200,
            );
          }
          if (aiMove && !finished && generation === aiGeneration) {
            const prevPlayer = aiBoard.player;
            const prevBoxes = aiBoard.boxes.slice();
            const move = aiBoard.step(aiMove.dir);
            if (move) {
              let boxIndex = -1;
              if (move.boxFrom >= 0) {
                boxIndex = prevBoxes.indexOf(move.boxFrom);
              }
              aiRenderer?.animate(
                prevPlayer,
                aiBoard.player,
                boxIndex >= 0 ? boxIndex : undefined,
                move.boxTo >= 0 ? move.boxTo : undefined,
              );
              if (aiHud) {
                const pills = aiHud.querySelectorAll(".hud-pill");
                if (pills[1]) {
                  pills[1].textContent = t("game.aiStats", {
                    moves: t("count.shortMoves", { count: aiBoard.moves }),
                    pushes: t("count.pushes", { count: aiBoard.pushes }),
                  });
                }
              }
              if (aiBoard.isWon()) {
                onAiWin();
                return;
              }
            }
          }
        } catch (err) {
          if (destroyed || generation !== aiGeneration) {
            // A failure from before a pause or restart: the current AI keeps going.
            return;
          }
          stopAi();
          const message = err instanceof Error ? err.message : t("game.aiError");
          toast(t("game.aiMessage", { message }), 3200);
          return;
        } finally {
          setAiThinking(false);
        }
        if (!finished && generation === aiGeneration) {
          aiTimer = window.setTimeout(tick, 420);
        }
      } else if (aiThinking && !destroyed && !finished && generation === aiGeneration) {
        // A move from before a pause or restart is still being computed: wait for it.
        showAiThinking();
        aiTimer = window.setTimeout(tick, 420);
      }
    };
    aiTimer = window.setTimeout(tick, 700);
  };
  const stopAi = () => {
    aiGeneration++;
    if (aiTimer) {
      window.clearTimeout(aiTimer);
    }
    aiTimer = 0;
    // The flag stays, so a new start waits for the move still in flight, but
    // nothing is being computed on the player's behalf any more.
    window.clearTimeout(thinkingOnTimer);
    window.clearTimeout(thinkingOffTimer);
    thinkingOnTimer = 0;
    thinkingOffTimer = 0;
    aiThinkingPill?.classList.remove("on");
  };
  // A hidden tab keeps the clock and the opponent running on throttled timers,
  // so both stop while the page is not visible. This sits after stopAi, which
  // pauseClock calls, because the check below can run while the screen is
  // still being built (a level opened in a background tab).
  let hiddenPaused = false;
  const onVisibilityChange = () => {
    if (destroyed || finished) {
      return;
    }
    if (document.hidden) {
      if (pausedAt) {
        return; // a dialog already holds the pause
      }
      hiddenPaused = pauseClock();
    } else if (hiddenPaused) {
      hiddenPaused = false;
      resumeClock();
    }
  };
  document.addEventListener("visibilitychange", onVisibilityChange);
  if (document.hidden) {
    onVisibilityChange();
  }
  const onAiWin = () => {
    if (!finished) {
      finished = true;
      stopAi();
      updateClock();
      // The duel is lost now: record the attempt with the time it really took,
      // not the time it is closed after the result dialog.
      recordUnfinished();
      showModal({
        title: t("game.aiWon"),
        body: t("game.aiWonBody", { moves: t("count.moves", { count: aiBoard?.moves ?? 0 }) }),
        keyboardActions: true,
        actions: [
          {
            label: t("game.replay"),
            primary: true,
            onClick: () => restart(),
          },
          {
            label: t("common.back"),
            onClick: () => ctx.app.back(),
          },
        ],
      });
    }
  };
  const requestSolution = async () => {
    if (solving) {
      return null;
    }
    solving = true;
    toast(t("game.calculating"), 6000);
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
          timeLimitMs: 12000,
        },
      );
      if (result.solved) {
        return result.solution;
      } else {
        toast(result.reason ?? t("game.noSolution"));
        return null;
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : t("game.solverError"));
      return null;
    } finally {
      solving = false;
    }
  };
  const applyHint = () => {
    if (analysisTooLarge(board.width, board.height, board.targets)) {
      toast(t("solver.tooLarge"));
      return;
    }
    const hint = findHintPush({
      width: board.width,
      height: board.height,
      walls: board.walls,
      targets: board.targets,
      boxes: board.boxes,
      player: board.player,
    });
    if (!hint) {
      toast(t("game.noHint"));
      return;
    }
    hintsUsed++;
    const path = board.pathTo(hint.standCell);
    if (path && path.length) {
      walkPath(path, () => {
        tryMove(hint.dir);
        toast(t("game.hintApplied"));
      });
    } else {
      tryMove(hint.dir);
      toast(t("game.hintApplied"));
    }
  };
  const boardStateKey = () =>
    `${board.moves}:${board.pushes}:${board.player}:${board.boxes.join(",")}`;
  const showSolution = async () => {
    solverAssisted = true;
    const before = boardStateKey();
    const solution = await requestSolution();
    if (!solution || destroyed || finished || document.querySelector(".overlay")) {
      return;
    }
    if (boardStateKey() !== before) {
      // The board moved while the solver was working: the moves no longer fit.
      toast(t("game.solutionStale"));
      return;
    }
    const pushCount = (solution.match(/[URDL]/g) ?? []).length;
    const body = el("div");
    body.append(
      el("p", {
        text: t("game.solutionSummary", {
          moves: t("count.moves", { count: solution.length }),
          pushes: t("count.pushes", { count: pushCount }),
        }),
      }),
    );
    body.append(
      el("p", {
        class: "mono small",
        text: solution,
      }),
    );
    showModal({
      title: t("game.solution"),
      body,
      // Moves focus into the dialog, so Enter starts the replay instead of
      // pressing the Solve button behind it again.
      keyboardActions: true,
      actions: [
        {
          label: t("game.playSolution"),
          primary: true,
          onClick: () => {
            stopReplay();
            replayQueue = solution
              .toLowerCase()
              .split("")
              .map(
                (ch) =>
                  ({
                    u: UP,
                    r: RIGHT,
                    d: DOWN,
                    l: LEFT,
                  })[ch],
              )
              .filter((d) => d !== undefined);
            playNextReplayStep();
          },
        },
        {
          label: t("common.close"),
        },
      ],
    });
  };
  const stopReplay = () => {
    window.clearTimeout(replayTimer);
    replayTimer = 0;
    replayQueue = null;
  };
  const playNextReplayStep = () => {
    if (!replayQueue || !replayQueue.length) {
      return;
    }
    const seq = inputSeq;
    replayTimer = window.setTimeout(() => {
      if (destroyed || !replayQueue) {
        return;
      }
      if (seq !== inputSeq) {
        // The player took over: stop instead of fighting their input.
        stopReplay();
        return;
      }
      if (pausedAt) {
        // Paused (pause menu, help, hidden tab): wait without moving.
        playNextReplayStep();
        return;
      }
      const dir = replayQueue.shift();
      if (dir === undefined || finished) {
        stopReplay();
        return;
      }
      if (!tryMove(dir)) {
        // The board no longer matches the solution: stop here.
        stopReplay();
        return;
      }
      if (replayQueue && replayQueue.length) {
        playNextReplayStep();
      } else {
        stopReplay();
      }
    }, 90);
  };
  /** True while a search or a solution playback owns the board. */
  const boardBusy = () => solving || !!replayQueue;
  /** Say why an action was ignored, instead of dropping the key press. */
  const busyNotice = () => toast(t("game.boardBusy"));
  const undoBtn = el(
    "button",
    {
      class: "icon-btn",
      type: "button",
      "aria-label": t("game.undo"),
    },
    icon("undo"),
  );
  const redoBtn = el(
    "button",
    {
      class: "icon-btn",
      type: "button",
      "aria-label": t("game.redo"),
    },
    icon("redo"),
  );
  const restartBtn = el(
    "button",
    {
      class: "icon-btn",
      type: "button",
      "aria-label": t("game.restart"),
    },
    icon("reset"),
  );
  const hintBtn = el(
    "button",
    {
      class: "icon-btn",
      type: "button",
      "aria-label": t("game.hint"),
    },
    icon("bulb"),
  );
  const solveBtn = el(
    "button",
    {
      class: "icon-btn",
      type: "button",
      "aria-label": t("game.solve"),
    },
    icon("target"),
  );
  const zoomBtn = el(
    "button",
    {
      class: "icon-btn",
      type: "button",
      "aria-label": t("game.adjustZoom"),
    },
    icon("search"),
  );
  on(undoBtn, "click", () => {
    if (finished) {
      // The attempt is over and already recorded: undoing would leave an
      // unsolved board that no longer accepts moves. Restart plays it again.
      return;
    }
    if (boardBusy()) {
      busyNotice();
      return;
    }
    if (board.undo()) {
      undos++;
      renderer.sync(board);
      updateHud();
    }
  });
  on(redoBtn, "click", () => {
    if (finished) {
      return;
    }
    if (boardBusy()) {
      busyNotice();
      return;
    }
    if (board.redo()) {
      renderer.sync(board);
      updateHud();
    }
  });
  // Each button gets a text label and its key. Both are hidden in the
  // compact toolbar and shown in the wide layout's side panel; the key is
  // always in the tooltip and announced to assistive technology.
  const labelButton = (btn, keys) => {
    const label = btn.getAttribute("aria-label");
    btn.append(el("span", { class: "btn-label", text: label, "aria-hidden": "true" }));
    if (keys) {
      btn.append(el("kbd", { class: "btn-key", text: keys, "aria-hidden": "true" }));
      btn.title = `${label} (${keys})`;
      btn.setAttribute("aria-keyshortcuts", keys);
    } else {
      btn.title = label;
    }
  };
  labelButton(undoBtn, "Z");
  labelButton(redoBtn, "Y");
  labelButton(restartBtn, "R");
  labelButton(hintBtn, "H");
  labelButton(solveBtn);
  labelButton(zoomBtn, "0");
  on(restartBtn, "click", () => restart());
  on(hintBtn, "click", () => {
    if (boardBusy()) {
      busyNotice();
    } else {
      applyHint();
    }
  });
  on(solveBtn, "click", () => {
    if (boardBusy()) {
      busyNotice();
    } else {
      void showSolution();
    }
  });
  on(zoomBtn, "click", () => renderer.resetView());
  bar.append(undoBtn, redoBtn, restartBtn, hintBtn, solveBtn, zoomBtn);
  const dpad = el("div", {
    class: "dpad",
  });
  const padButtons = {
    up: el(
      "button",
      {
        class: "pad-btn up",
        type: "button",
        "aria-label": t("game.up"),
      },
      icon("up"),
    ),
    right: el(
      "button",
      {
        class: "pad-btn right",
        type: "button",
        "aria-label": t("game.right"),
      },
      icon("right"),
    ),
    down: el(
      "button",
      {
        class: "pad-btn down",
        type: "button",
        "aria-label": t("game.down"),
      },
      icon("down"),
    ),
    left: el(
      "button",
      {
        class: "pad-btn left",
        type: "button",
        "aria-label": t("game.left"),
      },
      icon("left"),
    ),
  };
  dpad.append(
    padButtons.up,
    padButtons.right,
    padButtons.down,
    padButtons.left,
    el("div", {
      class: "hub",
    }),
  );
  let heldDir = null;
  let repeatInterval = 0;
  let repeatDelay = 0;
  const setHeldDir = (dir) => {
    if (heldDir !== dir) {
      heldDir = dir;
      if (dir !== null) {
        inputSeq++;
      }
      for (const [name, btn] of Object.entries(padButtons)) {
        const d = DIR_BY_KEY[name];
        btn.classList.toggle("active", dir !== null && d === dir);
      }
      window.clearTimeout(repeatDelay);
      window.clearInterval(repeatInterval);
      if (dir !== null) {
        tryMove(dir);
        repeatDelay = window.setTimeout(() => {
          repeatInterval = window.setInterval(
            () => {
              if (!tryMove(dir)) {
                window.clearInterval(repeatInterval);
              }
            },
            Math.max(60, renderer.animDuration),
          );
        }, 230);
      }
    }
  };
  let padRects = [];
  const measurePad = () => {
    padRects = Object.entries(padButtons)
      .reverse()
      .map(([name, btn]) => ({
        dir: DIR_BY_KEY[name],
        rect: btn.getBoundingClientRect(),
      }));
  };
  const dirAtPoint = (x, y) => {
    for (const { dir: d, rect } of padRects) {
      if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) {
        return d;
      }
    }
    const box = dpad.getBoundingClientRect();
    const dx = x - (box.left + box.width / 2);
    const dy = y - (box.top + box.height / 2);
    if (Math.hypot(dx, dy) < 16) {
      return null;
    } else if (Math.abs(dx) > Math.abs(dy)) {
      if (dx > 0) {
        return RIGHT;
      } else {
        return LEFT;
      }
    } else if (dy > 0) {
      return DOWN;
    } else {
      return UP;
    }
  };
  on(dpad, "pointerdown", (event) => {
    event.preventDefault();
    unlockAudio();
    dpad.setPointerCapture?.(event.pointerId);
    measurePad();
    setHeldDir(dirAtPoint(event.clientX, event.clientY));
  });
  on(dpad, "pointermove", (event) => {
    if (event.buttons !== 0 || event.pointerType !== "mouse") {
      setHeldDir(dirAtPoint(event.clientX, event.clientY));
    }
  });
  on(dpad, "pointerup", () => setHeldDir(null));
  on(dpad, "pointercancel", () => setHeldDir(null));
  window.addEventListener("resize", measurePad);
  const side = el("div", {
    class: "side-actions",
  });
  const levelsBtn = el(
    "button",
    {
      class: "icon-btn",
      type: "button",
      "aria-label": t("game.levelPicker"),
    },
    icon("grid"),
  );
  const themeBtn = el(
    "button",
    {
      class: "icon-btn",
      type: "button",
      "aria-label": t("common.theme"),
    },
    icon("palette"),
  );
  const infoBtn = el(
    "button",
    {
      class: "icon-btn",
      type: "button",
      "aria-label": t("common.levelInfo"),
    },
    icon("info"),
  );
  on(levelsBtn, "click", () => ctx.app.back());
  let preserveOnDestroy = false;
  on(themeBtn, "click", () => {
    // The screen is rebuilt when the player comes back, so keep the position.
    preserveOnDestroy = !finished;
    ctx.app.navigate((screenCtx) => themesScreen(screenCtx), {
      title: t("common.themes"),
    });
  });
  on(infoBtn, "click", () => {
    showLevelInfo(ctx, {
      puzzleId: params.puzzleId,
      collectionId: params.packId,
      levelName: params.levelName,
      levelIndex: params.levelIndex,
      xsb: params.xsb,
    });
  });
  side.append(levelsBtn, themeBtn, infoBtn);
  labelButton(levelsBtn);
  labelButton(themeBtn);
  labelButton(infoBtn);
  controls.append(dpad, side);
  // On-screen controls: shown to touch players (or always/never, per setting).
  // Without them the board takes their space, and the side buttons join the
  // toolbar above so they stay reachable.
  // Wide layout (keyboard and mouse on a landscape screen): the board on the
  // left and a side panel on the right with the score and labeled actions.
  const WIDE_MIN_WIDTH = 860;
  const applyTouchControls = () => {
    const visible = touchControlsVisible(ctx.settings.touchControls);
    root.classList.toggle("no-touch-controls", !visible);
    if (visible && side.parentElement !== controls) {
      controls.append(side);
      measurePad();
    } else if (!visible && side.parentElement !== bar) {
      bar.append(side);
    }
    const width = window.innerWidth;
    const wide = !visible && width >= WIDE_MIN_WIDTH && width > window.innerHeight * 1.1;
    root.classList.toggle("wide", wide);
    if (wide && hud.parentElement !== bar) {
      bar.prepend(hud);
    } else if (!wide && hud.parentElement !== stage) {
      stage.append(hud);
    }
  };
  window.addEventListener("resize", applyTouchControls);
  applyTouchControls();
  const stopWatchingInput = onInputTypeChange(applyTouchControls);
  const pointers = new Map();
  let pinchDist = 0;
  let drag = null;
  let dragDelta = {
    x: 0,
    y: 0,
  };
  let dragged = false;
  const localPoint = (event) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    };
  };
  const releasePointer = (event) => {
    if (canvas.hasPointerCapture?.(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }
  };
  on(canvas, "pointerdown", (event) => {
    // Keep receiving this pointer even when it leaves the canvas: without the
    // capture a release outside never reaches pointerup, its entry stays in
    // pointers, and the next tap is read as a pinch.
    try {
      canvas.setPointerCapture?.(event.pointerId);
    } catch {
      // A pointer that is already gone cannot be captured.
    }
    pointers.set(event.pointerId, localPoint(event));
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
      drag = null;
      return;
    }
    const pt = localPoint(event);
    const cellPos = renderer.pointToCell(pt.x, pt.y);
    drag = {
      x: pt.x,
      y: pt.y,
      cell: cellIndex(cellPos),
    };
    dragDelta = {
      x: 0,
      y: 0,
    };
    dragged = false;
  });
  on(canvas, "pointermove", (event) => {
    if (!pointers.has(event.pointerId)) {
      return;
    }
    pointers.set(event.pointerId, localPoint(event));
    if (pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchDist > 0 && dist > 0) {
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        renderer.zoomBy(dist / pinchDist, mx, my);
        pinchDist = dist;
        dragged = true;
      }
      return;
    }
    if (!drag) {
      return;
    }
    const pt = localPoint(event);
    dragDelta.x += pt.x - (drag.x + dragDelta.x);
    dragDelta.y += pt.y - (drag.y + dragDelta.y);
    const tile = currentTileSize();
    if (Math.hypot(dragDelta.x, dragDelta.y) > tile * 0.62) {
      const dir =
        Math.abs(dragDelta.x) > Math.abs(dragDelta.y)
          ? dragDelta.x > 0
            ? RIGHT
            : LEFT
          : dragDelta.y > 0
            ? DOWN
            : UP;
      inputSeq++;
      tryMove(dir);
      dragDelta = {
        x: 0,
        y: 0,
      };
      drag = {
        x: pt.x,
        y: pt.y,
        cell: drag.cell,
      };
      dragged = true;
    }
  });
  on(canvas, "pointerup", (event) => {
    releasePointer(event);
    pointers.delete(event.pointerId);
    if (pointers.size < 2) {
      pinchDist = 0;
    }
    if (drag && !dragged) {
      const pt = localPoint(event);
      const cellPos = renderer.pointToCell(pt.x, pt.y);
      const cell = cellIndex(cellPos);
      if (cell >= 0) {
        onTapCell(cell);
      }
    }
    drag = null;
  });
  on(canvas, "pointercancel", (event) => {
    releasePointer(event);
    pointers.delete(event.pointerId);
    pinchDist = 0;
    drag = null;
  });
  // Mouse wheel (or touchpad pinch, which browsers send as ctrl+wheel) zooms
  // around the pointer, like the two-finger pinch on touch screens.
  on(
    canvas,
    "wheel",
    (event) => {
      event.preventDefault();
      const pt = localPoint(event);
      const scale = event.deltaMode === 1 ? 16 : 1; // lines to pixels
      renderer.zoomBy(Math.exp(-event.deltaY * scale * (event.ctrlKey ? 0.01 : 0.0015)), pt.x, pt.y);
    },
    { passive: false },
  );
  // Mouse hover: preview where a click would send Neko (the path, or the box
  // a click would push), so mouse players see the result before clicking.
  let hoverCell = -1;
  refreshHover = () => {
    if (hoverCell < 0 || finished || solving || pausedAt) {
      renderer.setHover(null);
      return;
    }
    if (board.boxIndexAt(hoverCell) >= 0) {
      renderer.setHover({ target: hoverCell, cells: [] });
      return;
    }
    const path = hoverCell === board.player ? null : board.pathTo(hoverCell);
    if (!path || !path.length) {
      renderer.setHover(null);
      return;
    }
    const cells = [];
    let cell = board.player;
    for (const dir of path.slice(0, -1)) {
      cell += DX[dir] + DY[dir] * board.width;
      cells.push(cell);
    }
    renderer.setHover({ target: hoverCell, cells });
  };
  on(canvas, "pointermove", (event) => {
    if (event.pointerType !== "mouse" || pointers.size > 0) {
      return;
    }
    const pt = localPoint(event);
    const cell = cellIndex(renderer.pointToCell(pt.x, pt.y));
    if (cell !== hoverCell) {
      hoverCell = cell;
      refreshHover();
    }
  });
  on(canvas, "pointerleave", () => {
    hoverCell = -1;
    refreshHover();
  });
  const zoomFromKeys = (factor) => {
    const rect = canvas.getBoundingClientRect();
    renderer.zoomBy(factor, rect.width / 2, rect.height / 2);
  };
  const cellIndex = (pos) =>
    pos.cx < 0 || pos.cy < 0 || pos.cx >= board.width || pos.cy >= board.height
      ? -1
      : pos.cy * board.width + pos.cx;
  const currentTileSize = () => {
    const zoom = renderer.getZoom();
    const rect = canvas.getBoundingClientRect();
    const base = Math.min((rect.width - 16) / board.width, (rect.height - 16) / board.height);
    return Math.max(4, base * zoom);
  };
  /**
   * Whether the player could ever stand on the cell: it is not a wall and it
   * is connected to the player through floor, boxes ignored. Walls and the
   * outside of the level fail this at once, so a tap there does not start
   * the costly search for a path with pushes.
   */
  const reachableIgnoringBoxes = (cell) => {
    if (cell < 0 || board.walls[cell] === 1) {
      return false;
    }
    const seen = new Uint8Array(board.width * board.height);
    const queue = [board.player];
    seen[board.player] = 1;
    for (let head = 0; head < queue.length; head++) {
      const at = queue[head];
      if (at === cell) {
        return true;
      }
      const x = at % board.width;
      const y = Math.floor(at / board.width);
      for (let dir = 0; dir < 4; dir++) {
        const nx = x + DX[dir];
        const ny = y + DY[dir];
        if (nx < 0 || ny < 0 || nx >= board.width || ny >= board.height) {
          continue;
        }
        const next = ny * board.width + nx;
        if (!seen[next] && board.walls[next] !== 1) {
          seen[next] = 1;
          queue.push(next);
        }
      }
    }
    return false;
  };
  const onTapCell = (cell) => {
    if (board.boxIndexAt(cell) >= 0) {
      pushBoxToward(cell);
      return;
    }
    const path = board.pathTo(cell);
    if (path && path.length) {
      walkPath(path);
      return;
    }
    if (!reachableIgnoringBoxes(cell)) {
      return; // a wall or outside the level
    }
    const pushPath = searchPathWithPushes(cell);
    if (pushPath && pushPath.length) {
      walkPath(pushPath);
    }
  };
  const pushBoxToward = (cell) => {
    const bx = cell % board.width;
    const by = Math.floor(cell / board.width);
    const px = board.player % board.width;
    const py = Math.floor(board.player / board.width);
    const reach = board.reachable();
    const options = [];
    for (let dir = 0; dir < 4; dir++) {
      const dx = DX[dir];
      const dy = DY[dir];
      const standX = bx - dx;
      const standY = by - dy;
      const destX = bx + dx;
      const destY = by + dy;
      if (!board.inBounds(standX, standY) || !board.inBounds(destX, destY)) {
        continue;
      }
      const stand = standY * board.width + standX;
      const dest = destY * board.width + destX;
      if (reach[stand]) {
        if (!board.isWall(destX, destY) && !(board.boxIndexAt(dest) >= 0)) {
          options.push({
            dir,
            stand,
            distance: Math.abs(standX - px) + Math.abs(standY - py),
          });
        }
      }
    }
    if (!options.length) {
      toast(t("game.boxUnreachable"));
      return;
    }
    options.sort((a, b) => a.distance - b.distance);
    const best = options[0];
    const path = board.pathTo(best.stand);
    const push = () => {
      if (!tryMove(best.dir)) {
        toast(t("game.boxBlocked"));
      }
    };
    if (path && path.length) {
      walkPath(path, push);
    } else {
      push();
    }
  };
  const walkPath = (dirs, done) => {
    let index = 0;
    const walkId = ++inputSeq;
    const stepOnce = () => {
      if (walkId !== inputSeq || destroyed) {
        return;
      }
      if (pausedAt) {
        window.setTimeout(stepOnce, 90);
        return;
      }
      if (index >= dirs.length || finished || solving) {
        done?.();
        return;
      }
      const dir = dirs[index++];
      if (!tryMove(dir)) {
        done?.();
        return;
      }
      if (index < dirs.length) {
        window.setTimeout(stepOnce, 52);
      } else {
        window.setTimeout(() => done?.(), 60);
      }
    };
    stepOnce();
  };
  /**
   * Path to a cell that cannot be reached by walking alone, pushing boxes when
   * needed. Pushes that would ruin the level (onto a dead square, or into a
   * frozen group) are not considered.
   */
  const searchPathWithPushes = (target) => {
    const dead = computeDeadSquares(
      board.width,
      board.height,
      board.walls,
      board.targets,
    ).deadSquare;
    const stateKey = (player, boxes) =>
      `${player}|${boxes
        .slice()
        .sort((a, b) => a - b)
        .join(",")}`;
    const startKey = stateKey(board.player, board.boxes);
    const seen = new Set([startKey]);
    const queue = [
      {
        player: board.player,
        boxes: board.boxes.slice(),
        path: [],
      },
    ];
    let steps = 0;
    for (let head = 0; head < queue.length && steps++ < 40000; head++) {
      const node = queue[head];
      if (node.player === target) {
        return node.path;
      }
      for (let dir = 0; dir < 4; dir++) {
        const dx = DIR_VECTORS[dir].dx;
        const dy = DIR_VECTORS[dir].dy;
        const x = node.player % board.width;
        const y = Math.floor(node.player / board.width);
        const nx = x + dx;
        const ny = y + dy;
        if (board.isWall(nx, ny)) {
          continue;
        }
        const next = ny * board.width + nx;
        const boxes = node.boxes.slice();
        const boxIndex = boxes.indexOf(next);
        if (boxIndex >= 0) {
          const bx = nx + dx;
          const by = ny + dy;
          if (board.isWall(bx, by)) {
            continue;
          }
          const boxTo = by * board.width + bx;
          if (boxes.includes(boxTo) || dead[boxTo]) {
            continue;
          }
          boxes[boxIndex] = boxTo;
          if (hasFrozenBox(board.width, board.height, board.walls, board.targets, boxes)) {
            continue;
          }
        }
        const key = stateKey(next, boxes);
        if (!seen.has(key)) {
          seen.add(key);
          queue.push({
            player: next,
            boxes,
            path: [...node.path, dir],
          });
        }
      }
    }
    return null;
  };
  const HUD_GAP = 8;
  const layout = () => {
    const rect = stage.getBoundingClientRect();
    const single = params.mode !== "ai";
    const half = single ? rect.height : Math.round(rect.height / 2);
    const aiBelow = ctx.settings.aiSide !== "top";
    const playerH = single ? rect.height : aiBelow ? half : rect.height - half;
    const playerTop = single || aiBelow ? 0 : half;
    canvas.style.top = `${playerTop}px`;
    canvas.style.width = `${rect.width}px`;
    canvas.style.height = `${playerH}px`;
    // The HUD pills float over the top of each board; the board is fitted
    // below them so they never cover its first row.
    const hudInStage = hud.parentElement === stage;
    hud.style.top = hudInStage ? `${playerTop + HUD_GAP}px` : "";
    renderer.setViewport({
      x: 0,
      y: 0,
      width: rect.width,
      height: playerH,
      insetTop: hudInStage ? hud.offsetHeight + HUD_GAP : 0,
    });
    if (aiRenderer && aiCanvas) {
      const aiH = rect.height - playerH;
      const aiTop = aiBelow ? half : 0;
      aiCanvas.style.top = `${aiTop}px`;
      aiCanvas.style.width = `${rect.width}px`;
      aiCanvas.style.height = `${aiH}px`;
      aiRenderer.setViewport({
        x: 0,
        y: 0,
        width: rect.width,
        height: aiH,
        insetTop: single || !aiHud ? 0 : aiHud.offsetHeight + HUD_GAP,
      });
      const divider = stage.querySelector(".split-divider");
      if (divider) {
        divider.style.top = `${half}px`;
        divider.style.display = single ? "none" : "";
      }
      if (aiHud) {
        aiHud.style.top = `${aiTop + HUD_GAP}px`;
        aiHud.style.display = single ? "none" : "";
      }
    }
  };
  const resizeObserver = new ResizeObserver(() => layout());
  const onKeyDown = (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    const tag = event.target && event.target.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
      return;
    }
    if (document.querySelector(".overlay")) {
      return;
    }
    const key = event.key;
    const dir = {
      ArrowUp: 0,
      ArrowRight: 1,
      ArrowDown: 2,
      ArrowLeft: 3,
      w: 0,
      W: 0,
      d: 1,
      D: 1,
      s: 2,
      S: 2,
      a: 3,
      A: 3,
    }[key];
    if (dir !== undefined) {
      event.preventDefault();
      const now = performance.now();
      if (event.repeat && now - (onKeyDown.t || 0) < renderer.animDuration * 0.9) {
        return;
      }
      onKeyDown.t = now;
      inputSeq++;
      tryMove(dir);
      return;
    }
    if (key === "z" || key === "Z" || key === "u" || key === "U" || key === "Backspace") {
      event.preventDefault();
      undoBtn.click();
    } else if (key === "y" || key === "Y") {
      event.preventDefault();
      redoBtn.click();
    } else if (key === "r" || key === "R") {
      restartBtn.click();
    } else if (key === "+" || key === "=") {
      event.preventDefault();
      zoomFromKeys(1.25);
    } else if (key === "-" || key === "_") {
      event.preventDefault();
      zoomFromKeys(0.8);
    } else if (key === "0") {
      event.preventDefault();
      renderer.resetView();
    } else if (key === "h" || key === "H") {
      event.preventDefault();
      hintBtn.click();
    } else if (key === "p" || key === "P") {
      event.preventDefault();
      showPause();
    }
  };
  window.addEventListener("keydown", onKeyDown);
  resizeObserver.observe(stage);
  const onOrientationChange = () => window.setTimeout(layout, 250);
  window.addEventListener("orientationchange", onOrientationChange);
  // A playtest from the editor is not play: it leaves no session and no
  // record (its id would be shared with a saved level of the same layout).
  session = params.playtest ? null : {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    puzzleId: params.puzzleId ?? `local-${hashString(params.xsb)}`,
    collectionId: params.packId,
    levelName: params.levelName,
    startedAt: Date.now(),
    moves: 0,
    pushes: 0,
    undos: 0,
    restarts: 0,
    hintsUsed: 0,
    solverAssisted: false,
    completed: false,
  };
  // Coming back from the theme picker: put the position, the session and the
  // clock back, without counting the time spent away.
  const resumed = resumedGames.get(gameKey(params));
  resumedGames.clear();
  if (resumed) {
    // Back in the game: its attempt is alive again, so it is no longer pending.
    if (pendingThemeAttempt?.key === gameKey(params)) {
      pendingThemeAttempt = null;
    }
    board.boxes = resumed.boxes;
    board.player = resumed.player;
    board.moves = resumed.moves;
    board.pushes = resumed.pushes;
    board.history = resumed.history;
    board.redoStack = resumed.redoStack;
    session = resumed.session;
    sessionSaved = resumed.sessionSaved;
    undos = resumed.undos;
    hintsUsed = resumed.hintsUsed;
    solverAssisted = resumed.solverAssisted;
    // The clock keeps the time already played and leaves the time away out,
    // so it continues from where it stopped instead of restarting or going
    // negative on a freshly created screen.
    startedAt = resumed.startedAt + (Date.now() - resumed.leftAt);
    startedPerf = resumed.startedPerf + (performance.now() - resumed.leftPerf);
    if (aiBoard && resumed.aiBoxes) {
      aiBoard.boxes = resumed.aiBoxes;
      aiBoard.player = resumed.aiPlayer;
      aiBoard.moves = resumed.aiMoves;
      aiBoard.pushes = resumed.aiPushes;
    }
  }
  window.__sokoban = {
    state: () => ({
      width: board.width,
      height: board.height,
      player: board.player,
      boxes: board.boxes.slice(),
      moves: board.moves,
      pushes: board.pushes,
      finished,
      won: board.isWon(),
    }),
    cell: (x, y) => y * board.width + x,
    positions: () => renderer.debugPositions(),
  };
  ctx.setTitle(
    params.levelName || "Nekoban",
    `${(params.levelPos ?? params.levelIndex) + 1}/${params.levelTotal}`,
  );
  assets.then(({ image, character }) => {
    if (destroyed) {
      return;
    }
    if (image) {
      renderer.setTheme(theme, image, character);
      if (aiRenderer) {
        aiRenderer.setTheme(theme, image, character);
      }
    }
    renderer.setOptions({
      showGrid: ctx.settings.showGrid,
    });
    renderer.setAnimationSpeed(ctx.settings.animationSpeed);
    aiRenderer?.setOptions({
      showGrid: ctx.settings.showGrid,
    });
    aiRenderer?.setAnimationSpeed(ctx.settings.animationSpeed);
    renderer.attach(board);
    if (aiRenderer && aiBoard) {
      aiRenderer.attach(aiBoard);
    }
    layout();
    updateHud();
    // A level opened in a hidden tab is already paused: the opponent starts
    // when the tab becomes visible again, through resumeClock.
    if (!pausedAt) {
      startAi();
    }
  });
  return {
    el: root,
    usesArrowKeys: true,
    shortcuts: [
      [`${t("shortcuts.arrowKeys")} / WASD`, t("shortcuts.moveNeko")],
      ["Z / U / Backspace", t("game.undo")],
      ["Y", t("game.redo")],
      ["R", t("game.restart")],
      ["H", t("game.hint")],
      ["+ / -", t("shortcuts.zoom")],
      ["0", t("game.adjustZoom")],
      ["Esc / P", t("game.pause")],
    ],
    onEscape: () => showPause(),
    onPause: pauseClock,
    onResume: resumeClock,
    destroy() {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("resize", applyTouchControls);
      window.removeEventListener("resize", measurePad);
      window.removeEventListener("orientationchange", onOrientationChange);
      stopWatchingInput();
      if (!(preserveOnDestroy && !finished)) {
        // Left for good (not for the theme picker): nothing to resume.
        dropVibesProgress();
      }
      destroyed = true;
      if (preserveOnDestroy && !finished) {
        // Left for the theme picker: hand the position over to the screen that
        // will be built on the way back. The attempt is not recorded here, so
        // that coming back does not count it twice; it is recorded if the page
        // goes away before the game is resumed.
        if (session && !sessionSaved && board.moves > 0) {
          session.completed = false;
          session.finishedAt = Date.now();
          session.elapsedMs = Math.round(performance.now() - startedPerf);
          session.moves = board.moves;
          session.pushes = board.pushes;
          session.undos = undos;
          session.hintsUsed = hintsUsed;
          session.solverAssisted = solverAssisted;
          armPendingThemeAttempt(gameKey(params), session);
        }
        resumedGames.set(gameKey(params), {
          leftAt: Date.now(),
          leftPerf: performance.now(),
          startedAt,
          startedPerf,
          boxes: board.boxes.slice(),
          player: board.player,
          moves: board.moves,
          pushes: board.pushes,
          history: board.history.slice(),
          redoStack: board.redoStack.slice(),
          session,
          sessionSaved,
          undos,
          hintsUsed,
          solverAssisted,
          aiBoxes: aiBoard?.boxes.slice(),
          aiPlayer: aiBoard?.player,
          aiMoves: aiBoard?.moves,
          aiPushes: aiBoard?.pushes,
        });
      } else {
        recordUnfinished();
      }
      window.clearInterval(clockInterval);
      stopAi();
      window.clearTimeout(replayTimer);
      resizeObserver.disconnect();
      renderer.destroy();
      aiRenderer?.destroy();
    },
  };
}
