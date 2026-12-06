/**
 * Level sequencing: difficulty ordering inside a collection, the "next level"
 * offered after a win (in a collection or in the Journey), and the request
 * that makes the level browser start the Journey right away.
 */
import { t } from "../i18n/index.js";
const ORDER_KEY = "nk.order";

/** Rough difficulty score of an XSB level: boxes, plus a small area term. */
export function scoreLevel(xsb) {
  let boxes = 0;
  let maxWidth = 0;
  const lines = xsb.split("\n");
  for (const line of lines) {
    if (line.length > maxWidth) {
      maxWidth = line.length;
    }
    for (let i = 0; i < line.length; i++) {
      const ch = line.charCodeAt(i);
      if (ch === 36 || ch === 42) {
        boxes++;
      }
    }
  }
  return boxes + maxWidth * 0.04 * lines.length;
}

/** Whether collections are listed easiest-first (default) or in author order. */
export function isDifficultyOrder() {
  try {
    return localStorage.getItem(ORDER_KEY) !== "orig";
  } catch {
    return true;
  }
}

/**
 * Levels of a pack as shown in the grid: `oi` keeps the original index,
 * and the list is sorted by difficulty unless the author order is selected.
 */
export function orderLevels(levels) {
  const list = levels.map((lvl, i) => ({
    x: lvl.x,
    n: lvl.n,
    puzzleId: lvl.puzzleId,
    oi: i,
    s: 0,
  }));
  if (isDifficultyOrder()) {
    list.forEach((item) => (item.s = scoreLevel(item.x)));
    list.sort((a, b) => a.s - b.s || a.oi - b.oi);
  }
  return list;
}

/** Button that toggles between difficulty order and author order. */
export function orderToggle(rerender) {
  const wrap = document.createElement("div");
  wrap.style.margin = "0 0 10px";
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "btn nk-order";
  const enabled = isDifficultyOrder();
  btn.textContent = enabled ? t("levels.easiestFirst") : t("levels.authorOrder");
  btn.onclick = () => {
    try {
      localStorage.setItem(ORDER_KEY, enabled ? "orig" : "diff");
    } catch {}
    rerender();
  };
  wrap.append(btn);
  return wrap;
}

/** The sequence the current level was opened from: { packId, levels }. */
let sequence = null;

/** Position (within `sequence`) of the level about to be opened. */
let pendingPosition;
let journeyRequested = false;

/** Remembers the sequence and the position of the level being opened. */
export function setSequence(packId, levels, position) {
  sequence = { packId, levels };
  pendingPosition = position;
}

/** Returns the pending position once (undefined when not opened from a sequence). */
export function takePendingPosition() {
  const pos = pendingPosition;
  pendingPosition = undefined;
  return pos;
}

/** Whether the level described by `params` has a successor in its sequence. */
export function hasNextLevel(params) {
  const seq = sequence;
  if (!seq || params.levelPos == null) {
    return false;
  }
  const cur = seq.levels[params.levelPos];
  return (
    !!cur &&
    cur.oi === params.levelIndex &&
    (cur.packId || seq.packId) === params.packId &&
    !!(params.levelPos + 1 < seq.levels.length)
  );
}

/** Game-screen params for the next level in the sequence, or null. */
export function nextLevelParams(params) {
  if (!hasNextLevel(params)) {
    return null;
  }
  const seq = sequence;
  const pos = params.levelPos + 1;
  const lvl = seq.levels[pos];
  return {
    ...params,
    packId: lvl.packId || seq.packId,
    xsb: lvl.x,
    levelName: lvl.n,
    levelIndex: lvl.oi,
    levelPos: pos,
    levelTotal: seq.levels.length,
    puzzleId: lvl.puzzleId,
    levelId: lvl.id,
  };
}

/** Asks the level browser to start the Journey as soon as it opens. */
export function requestJourney() {
  journeyRequested = true;
}

/** Returns true once after requestJourney(). */
export function consumeJourneyRequest() {
  const requested = journeyRequested;
  journeyRequested = false;
  return requested;
}
