/**
 * Level packs (collections) built from the catalog, with a fallback to the
 * legacy per-pack scripts, plus the user's own levels as a pack.
 */
import { loadCatalog } from "../catalog/load.js";
import { getCustomLevels, getProgress, getRecords, saveRecords } from "../storage.js";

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
    script.onerror = () => reject(new Error(`Não foi possível carregar "${src}"`));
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
    throw new Error(`Grupo "${id}" indisponível.`);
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
    console.warn("Catálogo v2 indisponível, usando os pacotes legados.", err);
    if (!loadedScripts.has("index")) {
      await loadScript(resolveUrl("build/levels-js/index.js"));
      loadedScripts.add("index");
    }
    const legacy = legacyPackRegistry().index;
    if (!legacy) {
      throw new Error(
        "Catálogo indisponível: nem o catálogo v2 nem os pacotes em build/levels-js/ foram encontrados.",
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
      throw new Error(`Grupo "${id}" não encontrado no catálogo.`);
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
    console.warn(`Usando o pacote legado "${id}".`, err);
    return loadLegacyPack(id);
  }
}

export function customPack() {
  const levels = getCustomLevels().map((lvl) => ({
    n: lvl.name,
    x: lvl.xsb,
  }));
  return {
    id: "minhas-fases",
    name: "Minhas fases",
    author: "Você",
    source: "custom",
    count: levels.length,
    category: "Minhas fases",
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

export function migrateProgress(catalog) {
  const progress = getProgress();
  const packIds = Object.keys(progress);
  if (!packIds.length) {
    return 0;
  }
  const records = getRecords();
  let added = 0;
  for (const packId of packIds) {
    for (const index of progress[packId]) {
      const entry = catalog.entriesOf(packId).find((e) => e.index === index);
      if (!!entry && !records[entry.puzzleId]) {
        records[entry.puzzleId] = {
          puzzleId: entry.puzzleId,
          collectionId: packId,
          levelName: entry.name ?? String(index),
          attempts: 1,
          completions: 1,
          lastPlayedAt: Date.now(),
        };
        added++;
      }
    }
  }
  if (added) {
    saveRecords(records);
  }
  return added;
}
