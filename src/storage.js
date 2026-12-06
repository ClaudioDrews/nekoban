/**
 * Persistence in localStorage (with in-memory fallback): settings, progress,
 * play sessions, records, custom levels and custom themes.
 */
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

const storage = {
  get(key, fallback) {
    try {
      const raw = hasLocalStorage
        ? localStorage.getItem(STORAGE_PREFIX + key)
        : (memoryStore.get(STORAGE_PREFIX + key) ?? null);
      if (raw == null) {
        return fallback;
      } else {
        return JSON.parse(raw);
      }
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    const json = JSON.stringify(value);
    try {
      if (hasLocalStorage) {
        localStorage.setItem(STORAGE_PREFIX + key, json);
      } else {
        memoryStore.set(STORAGE_PREFIX + key, json);
      }
    } catch {
      memoryStore.set(STORAGE_PREFIX + key, json);
    }
  },
  remove(key) {
    try {
      if (hasLocalStorage) {
        localStorage.removeItem(STORAGE_PREFIX + key);
      }
    } catch {}
    memoryStore.delete(STORAGE_PREFIX + key);
  },
  keys() {
    const keys = [];
    try {
      if (hasLocalStorage) {
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (key && key.startsWith(STORAGE_PREFIX)) {
            keys.push(key.slice(STORAGE_PREFIX.length));
          }
        }
      }
    } catch {}
    return keys;
  },
};

const DEFAULT_SETTINGS = {
  themeId: "classic",
  soundEnabled: true,
  hapticsEnabled: true,
  showGrid: false,
  animationSpeed: 1,
  touchControls: "auto", // on-screen controls: "auto" (touch only), "always" or "never"
  openRouterKey: "",
  openRouterModel: "google/gemini-2.5-flash",
  openRouterImageModel: "google/gemini-2.5-flash-image",
  aiSide: "bottom",
  aiSkill: 2,
};

export function loadSettings() {
  return {
    ...DEFAULT_SETTINGS,
    ...storage.get("settings", {}),
  };
}

export function saveSettings(settings) {
  storage.set("settings", settings);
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

export function saveRecords(records) {
  storage.set("records", records);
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
