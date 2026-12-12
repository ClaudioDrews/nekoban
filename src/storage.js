/**
 * Persistence in localStorage (with in-memory fallback): settings, progress,
 * play sessions, records, custom levels and custom themes.
 */
import { OMARCHY_THEME_ID, inGameVibes } from "./vibes.js";

const STORAGE_PREFIX = "sokoban:";

function probeLocalStorage() {
  try {
    const key = `${STORAGE_PREFIX}__probe`;
    localStorage.setItem(key, "1");
    localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

const hasLocalStorage = probeLocalStorage();
const memoryStore = new Map();
/**
 * Keys whose last write to localStorage failed (quota, private mode). Only
 * those keys live in memoryStore, so a big value that does not fit does not
 * take the small ones down with it: everything else keeps being saved, and a
 * failed key is tried again on its next write.
 */
const failedKeys = new Set();
let degradedListener = null;
let warned = false;

function warnDegraded() {
  if (warned) {
    return;
  }
  warned = true;
  degradedListener?.();
}

/**
 * Registers the function called once when saving to localStorage starts
 * failing. Called right away when it was already failing at start-up.
 */
export function onStorageDegraded(listener) {
  degradedListener = listener;
  if (!hasLocalStorage || failedKeys.size) {
    listener?.();
  }
}

/** Whether some data is currently only in memory (lost on reload). */
export function storageDegraded() {
  return !hasLocalStorage || failedKeys.size > 0;
}

const storage = {
  get(key, fallback) {
    const fullKey = STORAGE_PREFIX + key;
    let raw = null;
    if (hasLocalStorage && !failedKeys.has(fullKey)) {
      try {
        raw = localStorage.getItem(fullKey);
      } catch {
        raw = null;
      }
    }
    if (raw == null) {
      // Either the key failed to save, or localStorage has nothing for it.
      raw = memoryStore.get(fullKey) ?? null;
    }
    if (raw == null) {
      return fallback;
    }
    try {
      return JSON.parse(raw);
    } catch {
      return fallback;
    }
  },
  /** Returns true when the value reached localStorage, false when it is only in memory. */
  set(key, value) {
    const json = JSON.stringify(value);
    const fullKey = STORAGE_PREFIX + key;
    if (hasLocalStorage) {
      try {
        localStorage.setItem(fullKey, json);
        // Saved again: the copy kept in memory is older, so drop it.
        failedKeys.delete(fullKey);
        memoryStore.delete(fullKey);
        return true;
      } catch {
        failedKeys.add(fullKey);
        warnDegraded();
      }
    }
    memoryStore.set(fullKey, json);
    return false;
  },
  remove(key) {
    const fullKey = STORAGE_PREFIX + key;
    try {
      if (hasLocalStorage) {
        localStorage.removeItem(fullKey);
      }
    } catch {}
    memoryStore.delete(fullKey);
    failedKeys.delete(fullKey);
  },
  keys() {
    const keys = new Set();
    try {
      if (hasLocalStorage) {
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (key && key.startsWith(STORAGE_PREFIX)) {
            keys.add(key.slice(STORAGE_PREFIX.length));
          }
        }
      }
    } catch {}
    for (const key of memoryStore.keys()) {
      if (key.startsWith(STORAGE_PREFIX)) {
        keys.add(key.slice(STORAGE_PREFIX.length));
      }
    }
    return [...keys];
  },
};

/**
 * One-off markers, kept apart from the data they describe: a migration writes
 * its marker when it finishes, so it never runs twice.
 */
export function getMarker(name) {
  return storage.get("marker:" + name, null);
}

export function setMarker(name, value = true) {
  storage.set("marker:" + name, value);
}

const DEFAULT_SETTINGS = {
  themeId: "classic",
  soundEnabled: true,
  hapticsEnabled: true,
  showGrid: false,
  showSplash: true, // the opening (title) screen when the game starts
  animationSpeed: 1,
  touchControls: "auto", // on-screen controls: "auto" (touch only), "always" or "never"
  openRouterKey: "",
  openRouterModel: "google/gemini-2.5-flash",
  openRouterImageModel: "google/gemini-2.5-flash-image",
  aiSide: "bottom",
  aiSkill: 2,
};

export function loadSettings() {
  const settings = {
    ...DEFAULT_SETTINGS,
    ...storage.get("settings", {}),
  };
  if (inGameVibes) {
    // Game Vibes keeps a theme choice of its own (the Omarchy theme unless the
    // player picks another there), so it never changes the web or offline one.
    settings.themeId = settings.vibesThemeId ?? OMARCHY_THEME_ID;
  }
  return settings;
}

export function saveSettings(settings) {
  if (inGameVibes) {
    const stored = storage.get("settings", {});
    storage.set("settings", {
      ...settings,
      themeId: stored.themeId ?? DEFAULT_SETTINGS.themeId,
      vibesThemeId: settings.themeId,
    });
    return;
  }
  storage.set("settings", settings);
}

const VIBES_GAME_KEY = "vibes:game";

/** The game in progress in Game Vibes, saved on every move, or null. */
export function getVibesGame() {
  return storage.get(VIBES_GAME_KEY, null);
}

export function saveVibesGame(game) {
  storage.set(VIBES_GAME_KEY, game);
}

export function clearVibesGame() {
  storage.remove(VIBES_GAME_KEY);
}

export function getProgress() {
  return storage.get("progress", {});
}

export function saveProgress(progress) {
  storage.set("progress", progress);
}

export function getSessions() {
  return storage.get("sessions", []);
}

function saveSessions(sessions) {
  storage.set("sessions", sessions.slice(-300));
}

export function getRecords() {
  return storage.get("records", {});
}

/** Returns false when the records could not be saved and are only in memory. */
export function saveRecords(records) {
  return storage.set("records", records);
}

/**
 * Clears everything about play: completion marks, records and the session
 * history. Settings, custom levels and custom themes are kept.
 */
export function clearProgress() {
  storage.set("progress", {});
  storage.set("records", {});
  storage.set("sessions", []);
}

export function recordSession(session) {
  const sessions = getSessions();
  sessions.push(session);
  saveSessions(sessions);
  const records = getRecords();
  const record = records[session.puzzleId] ?? {
    puzzleId: session.puzzleId,
    collectionId: session.collectionId,
    levelName: session.levelName,
    attempts: 0,
    completions: 0,
    lastPlayedAt: session.startedAt,
  };
  record.attempts++;
  record.levelName = session.levelName;
  record.collectionId = session.collectionId;
  record.lastPlayedAt = session.startedAt;
  if (session.completed) {
    record.completions++;
    // Best marks are for unaided play: a run that used the solver or hints
    // still counts as a completion, but never becomes the record.
    const unaided = !session.solverAssisted && !(session.hintsUsed > 0);
    if (unaided) {
      if (
        session.elapsedMs != null &&
        (record.bestTimeMs == null || session.elapsedMs < record.bestTimeMs)
      ) {
        record.bestTimeMs = session.elapsedMs;
      }
      if (record.bestMoves == null || session.moves < record.bestMoves) {
        record.bestMoves = session.moves;
      }
      if (record.bestPushes == null || session.pushes < record.bestPushes) {
        record.bestPushes = session.pushes;
      }
    }
    if (record.firstSolveAt == null) {
      record.firstSolveAt = session.finishedAt ?? session.startedAt;
    }
  }
  records[session.puzzleId] = record;
  saveRecords(records);
  return record;
}

export function getCustomLevels() {
  return storage.get("custom-levels", []);
}

export function saveCustomLevels(levels) {
  storage.set("custom-levels", levels);
}

export function getCustomThemes() {
  return storage.get("custom-themes", []);
}

export function saveCustomThemes(themes) {
  storage.set("custom-themes", themes);
}
