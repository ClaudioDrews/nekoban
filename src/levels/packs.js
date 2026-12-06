/**
 * Level packs (collections) built from the catalog, with a fallback to the
 * legacy per-pack scripts, plus the user's own levels as a pack.
 */
import { t } from "../i18n/index.js";
import { loadCatalog } from "../catalog/load.js";
import { getCustomLevels, getMarker, getProgress, getRecords, saveRecords, setMarker } from "../storage.js";

const legacyPacks = new Map();
const loadedScripts = new Set();

function legacyPackRegistry() {
  window.__SOKOBAN_PACKS__ = window.__SOKOBAN_PACKS__ ?? {};
  return window.__SOKOBAN_PACKS__;
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.async = false;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(t("packs.scriptLoadFailed", { url: src })));
    document.head.append(script);
  });
}

async function loadLegacyPack(id) {
  const cached = legacyPacks.get(id);
  if (cached) {
    return cached;
  }
  if (!loadedScripts.has(id)) {
    await loadScript(resolveUrl(`build/levels-js/${id}.js`));
    loadedScripts.add(id);
  }
  const pack = legacyPackRegistry()[id];
  if (!pack) {
    throw new Error(t("packs.unavailable", { id }));
  }
  legacyPacks.set(id, pack);
  return pack;
}

let catalogInstance = null;

export async function getCatalog() {
  catalogInstance ||= await loadCatalog();
  return catalogInstance;
}

function packInfo(collection) {
  return {
    id: collection.id,
    name: collection.name,
    author: collection.author ?? "",
    source: collection.source,
    count: 0,
    category: collection.category ?? collection.source,
    order: collection.order,
  };
}

export async function loadPackIndex() {
  try {
    const catalog = await getCatalog();
    const packs = [];
    const categories = new Set();
    for (const collection of catalog.collections) {
      const pack = packInfo(collection);
      pack.count = catalog.entriesOf(collection.id).length;
      packs.push(pack);
      categories.add(pack.category);
    }
    const categoryList = [...categories].map((id) => ({
      id,
      name: id,
    }));
    return {
      packs,
      categories: categoryList,
    };
  } catch (err) {
    console.warn(t("packs.legacyFallback"), err);
    if (!loadedScripts.has("index")) {
      await loadScript(resolveUrl("build/levels-js/index.js"));
      loadedScripts.add("index");
    }
    const legacy = legacyPackRegistry().index;
    if (!legacy) {
      throw new Error(
        t("packs.catalogMissing"),
      );
    }
    return legacy;
  }
}

export async function loadPack(id) {
  try {
    const catalog = await getCatalog();
    const collection = catalog.collection(id);
    if (!collection) {
      throw new Error(t("packs.notFound", { id }));
    }
    const pack = packInfo(collection);
    const levels = catalog.entriesOf(id).map((entry) => {
      const puzzle = catalog.puzzle(entry.puzzleId);
      return {
        n: entry.name ?? String(entry.index),
        x: puzzle.layout,
        puzzleId: puzzle.id,
      };
    });
    pack.count = levels.length;
    return {
      ...pack,
      levels,
    };
  } catch (err) {
    console.warn(t("packs.usingLegacy", { id }), err);
    return loadLegacyPack(id);
  }
}

export function customPack() {
  const levels = getCustomLevels().map((lvl) => ({
    id: lvl.id,
    n: lvl.name,
    x: lvl.xsb,
  }));
  return {
    id: "minhas-fases",
    name: t("common.myLevels"),
    author: t("packs.userAuthor"),
    source: "custom",
    count: levels.length,
    category: t("common.myLevels"),
    order: 0,
    levels,
  };
}

function resolveUrl(url) {
  try {
    return new URL(url, document.baseURI).href;
  } catch {
    return url;
  }
}

const PROGRESS_MIGRATION = "progress-to-records";

/**
 * Turns the old completion marks into records, once.
 *
 * Progress used to store two different things in the same list: the grid
 * stored the position of the level in the collection (starting at 0), while
 * search and the Journey stored the catalog's entry index (starting at 1).
 * Each mark is therefore read both ways and the reading backed by a real
 * completion wins; with no completion to tell them apart, the grid's position
 * is the one kept, because that is where nearly every mark comes from.
 */
export function migrateProgress(catalog) {
  if (getMarker(PROGRESS_MIGRATION)) {
    return 0;
  }
  const progress = getProgress();
  const records = getRecords();
  // A record written by the earlier migration has no firstSolveAt, which every
  // real completion sets, and it was built from the wrong reading of the marks:
  // drop it and rebuild below. Records this migration wrote carry `migrated`,
  // so a second run (after a failed save) keeps them instead of redating them.
  for (const [id, record] of Object.entries(records)) {
    if (record.completions > 0 && record.firstSolveAt == null && !record.migrated) {
      delete records[id];
    }
  }
  // The evidence that decides an ambiguous mark is what the player really
  // completed before this migration: never the records it adds below, or a
  // run of marks such as [0, 1] would take the record made for one mark as
  // proof for the next one and drop it.
  const completedBefore = new Set(
    Object.values(records)
      .filter((record) => !record.migrated && (record.completions ?? 0) > 0)
      .map((record) => record.puzzleId),
  );
  const solved = (entry) => !!entry && completedBefore.has(entry.puzzleId);
  let added = 0;
  for (const [packId, marks] of Object.entries(progress)) {
    if (!Array.isArray(marks)) {
      continue;
    }
    const entries = catalog.entriesOf(packId);
    if (!entries.length) {
      continue;
    }
    for (const mark of marks) {
      if (typeof mark !== "number") {
        continue; // custom levels are marked by id
      }
      const byPosition = entries[mark] ?? null;
      const byIndex = entries.find((entry) => entry.index === mark) ?? null;
      // Only a completion is evidence: an abandoned attempt on the neighbour
      // says nothing about which level this mark belongs to.
      const entry =
        byIndex && byIndex !== byPosition && solved(byIndex) && !solved(byPosition)
          ? byIndex
          : byPosition;
      if (!entry) {
        continue;
      }
      const existing = records[entry.puzzleId];
      if (!existing) {
        records[entry.puzzleId] = {
          puzzleId: entry.puzzleId,
          collectionId: packId,
          levelName: entry.name ?? String(entry.index),
          attempts: 1,
          completions: 1,
          lastPlayedAt: Date.now(),
          migrated: true,
        };
        added++;
      } else if (!((existing.completions ?? 0) > 0)) {
        // The level was played but its record holds only abandoned attempts:
        // the mark says it was completed, so count that completion.
        existing.completions = 1;
        existing.attempts = Math.max(existing.attempts ?? 0, 1);
        existing.migrated = true;
        added++;
      }
    }
  }
  // Written even when nothing changed, so that a previous run whose save
  // failed is persisted now; only then is the migration marked as done.
  const saved = saveRecords(records);
  if (saved) {
    setMarker(PROGRESS_MIGRATION, Date.now());
  }
  return added;
}
