/**
 * Tracks how the player is using the game right now: touch, or keyboard and
 * mouse. The game uses it to show the on-screen controls (direction pad and
 * side buttons) only to touch players, unless a setting forces them on or off.
 *
 * The first guess comes from the device (a coarse pointer without hover is a
 * touch screen). After that, the last input wins, so a laptop with a touch
 * screen switches as soon as the player touches it or goes back to the keys.
 */

/** @typedef {"touch" | "keyboard" | "mouse"} InputType */

const listeners = new Set();

/** @type {InputType} */
let lastInput = guessFromDevice();

function guessFromDevice() {
  const media = (query) => globalThis.matchMedia?.(query).matches ?? false;
  return media("(pointer: coarse)") && !media("(hover: hover) and (pointer: fine)") ? "touch" : "mouse";
}

function setInput(type) {
  if (type === lastInput) {
    return;
  }
  lastInput = type;
  for (const listener of listeners) {
    listener(type);
  }
}

// Detect on pointerup, not pointerdown, so the layout never changes in the
// middle of a press or a drag on the board.
globalThis.addEventListener?.(
  "pointerup",
  (event) => setInput(event.pointerType === "mouse" ? "mouse" : "touch"),
  true,
);
globalThis.addEventListener?.(
  "keydown",
  (event) => {
    if (!["Shift", "Control", "Alt", "Meta"].includes(event.key)) {
      setInput("keyboard");
    }
  },
  true,
);

/** @returns {InputType} */
export function lastInputType() {
  return lastInput;
}

/**
 * Calls listener(type) whenever the input type changes.
 * @returns {() => void} a function that removes the listener
 */
export function onInputTypeChange(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Whether the on-screen controls should show, for the "touchControls" setting:
 * "always", "never", or "auto" (only while the player uses touch).
 */
export function touchControlsVisible(setting) {
  if (setting === "always") {
    return true;
  }
  if (setting === "never") {
    return false;
  }
  return lastInput === "touch";
}
