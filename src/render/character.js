/**
 * Neko character animation: idle cycle, walking and bumping poses
 * from the 4×8 character sheet.
 */
export function createCharacterState() {
  return {
    idle: performance.now(),
    bumpUntil: 0,
    bumpDir: 2,
  };
}

const POSE_SIT = [0, 0];
const POSE_SIT_TAIL = [0, 1];
const POSE_GROOM_A = [0, 2];
const POSE_GROOM_B = [0, 3];
const POSE_YAWN = [1, 0];
const POSE_SLEEP_A = [1, 1];
const POSE_SLEEP_B = [1, 2];
const POSE_HAPPY = [1, 3];

const WALK_FRAMES = {
  0: [
    [2, 0],
    [2, 1],
  ],
  1: [
    [3, 2],
    [3, 3],
  ],
  2: [
    [2, 2],
    [2, 3],
  ],
  3: [
    [3, 0],
    [3, 1],
  ],
};

const BUMP_FRAMES = {
  0: [
    [6, 0],
    [6, 1],
  ],
  1: [
    [7, 2],
    [7, 3],
  ],
  2: [
    [6, 2],
    [6, 3],
  ],
  3: [
    [7, 0],
    [7, 1],
  ],
};

const IDLE_SIT_MS = 900;
const IDLE_TAIL_MS = 2400;
const IDLE_GROOM_MS = 2200;
const IDLE_YAWN_MS = 1500;
const BUMP_MS = 560;
const SHEET_COLS = 4;
const SHEET_ROWS = 8;

function idlePose(now, idleMs) {
  let t = idleMs;
  if (t < IDLE_SIT_MS) {
    return POSE_SIT;
  } else {
    t -= IDLE_SIT_MS;
    if (t < IDLE_TAIL_MS) {
      if (Math.floor(now / 260) % 2) {
        return POSE_SIT_TAIL;
      } else {
        return POSE_SIT;
      }
    } else {
      t -= IDLE_TAIL_MS;
      if (t < IDLE_GROOM_MS) {
        if (Math.floor(now / 130) % 2) {
          return POSE_GROOM_B;
        } else {
          return POSE_GROOM_A;
        }
      } else {
        t -= IDLE_GROOM_MS;
        if (t < IDLE_YAWN_MS) {
          return POSE_YAWN;
        } else if (Math.floor(now / 800) % 2) {
          return POSE_SLEEP_B;
        } else {
          return POSE_SLEEP_A;
        }
      }
    }
  }
}

export function drawCharacter(renderer, onTarget, x, y, size) {
  const sheet = renderer.characterSheet;
  const state = renderer.characterState;
  const now = performance.now();
  if (!sheet || !sheet.complete || sheet.naturalWidth === 0) {
    renderer.drawSprite(onTarget ? 6 : 5, x, y, size);
    return;
  }
  const frameW = sheet.naturalWidth / SHEET_COLS;
  const frameH = sheet.naturalHeight / SHEET_ROWS;
  const moving = !!renderer.animFrom && !!renderer.animTo;
  let won = false;
  try {
    won = !!renderer.board?.isWon();
  } catch {
    won = false;
  }
  let frame;
  if (moving) {
    const dx = renderer.animTo.x - renderer.animFrom.x;
    const dy = renderer.animTo.y - renderer.animFrom.y;
    const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0;
    state.idle = now;
    state.bumpUntil = 0;
    frame = WALK_FRAMES[dir][Math.floor(now / 90) % 2];
  } else if (now < state.bumpUntil) {
    frame = BUMP_FRAMES[state.bumpDir][Math.floor(now / 110) % 2];
    state.idle = now;
  } else if (won) {
    frame = POSE_HAPPY;
  } else {
    frame = idlePose(now, now - state.idle);
  }
  const ctx = renderer.ctx;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  const px = Math.round(size);
  ctx.drawImage(
    sheet,
    frame[1] * frameW,
    frame[0] * frameH,
    frameW,
    frameH,
    Math.round(x),
    Math.round(y),
    px,
    px,
  );
  ctx.restore();
}

export function bumpCharacter(renderer, dir) {
  const state = renderer.characterState;
  state.bumpDir = dir;
  state.bumpUntil = performance.now() + BUMP_MS;
}
