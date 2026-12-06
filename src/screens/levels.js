/**
 * Level browser: sources, series, collections, search and the Journey.
 */
import { t } from "../i18n/index.js";
import { difficultyLabel, fieldLabel } from "../catalog/labels.js";
import { clear, el, on } from "../dom.js";
import { icon } from "../icons.js";
import {
  customPack,
  getCatalog,
  loadPack,
  loadPackIndex,
  migrateProgress,
} from "../levels/packs.js";
import {
  consumeJourneyRequest,
  orderLevels,
  orderToggle,
  setSequence,
  takePendingPosition,
} from "../levels/sequence.js";
import { getProgress, getRecords, saveProgress } from "../storage.js";
import { editorScreen } from "./editor.js";

// A collection's grid is shown one page at a time: the biggest collections
// hold a couple of thousand levels, and building every button at once costs a
// long layout on a phone.
const GRID_PAGE_SIZE = 240;
// The page of each collection, kept while this screen is rebuilt so that
// coming back from a level does not jump back to the first page.
const packPages = new Map();
// The collection a level was opened from, so that coming back from the level
// reopens it (and its page) instead of the list of collections.
let pendingReopen = null;

/**
 * Positions of the puzzles inside their collections, built once per collection.
 * The Journey asks for every puzzle in the catalog and a search for each hit,
 * and scanning a collection per question is what made both slow.
 */
function positionLookup(catalog) {
  const byCollection = new Map();
  return (collectionId, puzzleId) => {
    let index = byCollection.get(collectionId);
    if (!index) {
      index = new Map();
      catalog.entriesOf(collectionId).forEach((entry, position) => {
        if (!index.has(entry.puzzleId)) {
          index.set(entry.puzzleId, position);
        }
      });
      byCollection.set(collectionId, index);
    }
    return index.get(puzzleId) ?? -1;
  };
}

export function levelsScreen(ctx, mode, initialPackId) {
  // This screen is still being mounted. A navigation made from it before the
  // mount ends (the Journey opening its first level) must wait for that, or
  // the app takes the screen this one replaced for the one being mounted and
  // leaves this one out of the history, so going back from the level would
  // skip it.
  const mounted = ctx.app.mounted;
  const root = el("div", {
    class: "scroll",
  });
  ctx.setTitle(mode === "ai" ? t("common.duel") : t("common.levels"));
  const state = {
    source: "borgar",
    series: "",
    query: "",
    view: "list",
    packs: [],
    categories: [],
    searching: false,
  };
  const content = el("div");
  root.append(content);
  const sourceTabs = el("div", {
    class: "tabs",
  });
  const seriesTabs = el("div", {
    class: "tabs",
  });
  const searchRow = el("div", {
    class: "search-row",
  });
  const searchInput = el("input", {
    class: "input",
    type: "search",
    placeholder: t("levels.searchPlaceholder"),
    "aria-label": t("levels.search"),
  });
  let searchTimer = 0;
  on(searchInput, "input", () => {
    state.query = searchInput.value.trim();
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => render(), 180);
  });
  searchRow.append(searchInput);
  const renderSourceTabs = () => {
    clear(sourceTabs);
    const sources = [
      {
        id: "borgar",
        name: "borgar.net",
      },
      {
        id: "sourcecode",
        name: "sourcecode.se",
      },
      {
        id: "felix",
        name: "Felix (60)",
      },
      {
        id: "custom",
        name: t("common.myLevels"),
      },
    ];
    for (const src of sources) {
      const btn = el("button", {
        class: `tab${state.source === src.id ? " active" : ""}`,
        type: "button",
        text: src.name,
      });
      on(btn, "click", () => {
        state.source = src.id;
        state.series = "";
        render();
      });
      sourceTabs.append(btn);
    }
  };
  const renderSeriesTabs = () => {
    clear(seriesTabs);
    if (state.source === "custom" || state.source === "felix") {
      seriesTabs.style.display = "none";
      return;
    }
    seriesTabs.style.display = "";
    const packs = state.packs.filter((p) => p.source === state.source);
    const counts = new Map();
    for (const pack of packs) {
      counts.set(pack.category, (counts.get(pack.category) ?? 0) + pack.count);
    }
    const series = [
      {
        id: "",
        name: t("levels.all"),
        n: packs.reduce((sum, pk) => sum + pk.count, 0),
      },
      ...state.categories
        .filter((cat) => counts.has(cat.id))
        .map((cat) => ({
          id: cat.id,
          name: cat.name,
          n: counts.get(cat.id),
        })),
    ];
    for (const s of series) {
      const btn = el("button", {
        class: `tab${state.series === s.id ? " active" : ""}`,
        type: "button",
        text: `${s.name} · ${s.n}`,
      });
      on(btn, "click", () => {
        state.series = s.id;
        render();
      });
      seriesTabs.append(btn);
    }
  };
  const visiblePacks = () => {
    if (state.source === "custom") {
      const custom = customPack();
      if (custom.count) {
        return [
          {
            ...custom,
            levels: undefined,
          },
        ];
      } else {
        return [];
      }
    }
    return state.packs.filter((pack) => {
      if (pack.source !== state.source || (state.series && pack.category !== state.series)) {
        return false;
      }
      if (state.query) {
        const q = state.query.toLowerCase();
        if (!pack.name.toLowerCase().includes(q) && !pack.author.toLowerCase().includes(q)) {
          return false;
        }
      }
      return true;
    });
  };
  const runSearch = async () => {
    const query = state.query.trim();
    if (!query) {
      state.searching = false;
      return;
    }
    state.searching = true;
    const card = el("div", {
      class: "card search-results",
    });
    card.append(
      el(
        "div",
        {
          class: "row",
        },
        el("span", {
          class: "spinner",
        }),
        el("span", {
          class: "muted",
          text: t("levels.searching"),
        }),
      ),
    );
    content.append(card);
    let results = [];
    let catalog = null;
    try {
      catalog = await getCatalog();
      results = catalog.search(query, {
        source: state.source === "custom" ? undefined : state.source,
        limit: 80,
      });
    } catch {
      results = [];
    }
    if (state.query.trim() === query) {
      clear(card);
      card.append(
        el("h2", {
          text: results.length ? t("levels.results", { count: results.length }) : t("levels.noResults"),
        }),
      );
      if (!results.length) {
        card.append(
          el("p", {
            class: "muted",
            text: t("levels.searchHelp"),
          }),
        );
        return;
      }
      // `oi` is the position of the level in its collection, the same thing
      // the grid and progress use; the catalog's entry index is 1-based.
      const lookup = catalog ? positionLookup(catalog) : null;
      const positionIn = (collectionId, puzzleId) => {
        const position = lookup ? lookup(collectionId, puzzleId) : -1;
        return position >= 0 ? position : 0;
      };
      const searchLevels = results.map((hit) => {
        const rawName = hit.entry.name?.trim();
        return {
          x: hit.puzzle.layout,
          n:
            rawName && !/^\d+$/.test(rawName)
              ? rawName
              : t("common.numberedLevel", { number: hit.entry.index }),
          puzzleId: hit.puzzle.id,
          oi: positionIn(hit.collection.id, hit.puzzle.id),
          packId: hit.collection.id,
        };
      });
      results.forEach((hit, i) => {
        const btn = el("button", {
          class: "pack-row",
          type: "button",
        });
        const meta = el("div", {
          class: "meta",
        });
        const name = searchLevels[i].n;
        meta.append(
          el("strong", {
            text: name,
          }),
          el("small", {
            text: t("levels.searchResult", {
              collection: hit.collection.name,
              boxes: t("count.boxes", { count: hit.puzzle.boxes }),
              width: hit.puzzle.width,
              height: hit.puzzle.height,
              entry: hit.entry.name && hit.entry.name !== name ? ` · ${hit.entry.name}` : "",
            }),
          }),
        );
        btn.append(meta);
        const badge =
          hit.collection.source === "borgar"
            ? "borgar"
            : hit.collection.source === "felix"
              ? "felix"
              : "sourcecode";
        btn.append(
          el("span", {
            class: `badge ${badge}`,
            text: hit.collection.source === "sourcecode" ? "sc" : hit.collection.source,
          }),
        );
        on(btn, "click", () => {
          // So that "Next level" walks through the search results.
          setSequence("search", searchLevels, i);
          pendingReopen = null;
          play(
            hit.collection.id,
            hit.puzzle.layout,
            name,
            searchLevels[i].oi,
            packCount(hit.collection.id),
            hit.puzzle.id,
          );
        });
        card.append(btn);
      });
    }
  };
  const packCount = (id) => {
    const pack = state.packs.find((p) => p.id === id);
    return pack?.count ?? 1;
  };
  const render = () => {
    renderSourceTabs();
    renderSeriesTabs();
    clear(content);
    if (state.source === "custom") {
      const custom = customPack();
      content.append(
        el(
          "div",
          {
            class: "card",
          },
          el("h2", {
            text: t("common.myLevels"),
          }),
          el("p", {
            text: custom.count
              ? t("levels.customCount", { count: custom.count })
              : t("levels.emptyCustomLevels"),
          }),
        ),
      );
      if (!custom.count) {
        const btn = el(
          "button",
          {
            class: "btn primary",
            type: "button",
          },
          icon("pencil"),
          el("span", {
            text: t("levels.createLevel"),
          }),
        );
        on(btn, "click", () => {
          ctx.app.navigate((screenCtx) => editorScreen(screenCtx), {
            title: t("levels.editor"),
          });
        });
        content.append(
          el(
            "div",
            {
              class: "btn-row",
            },
            btn,
          ),
        );
        return;
      }
      const grid = el("div", {
        class: "level-grid",
      });
      const solvedCustom = customSolvedIds(custom, getProgress());
      custom.levels.forEach((lvl, i) => {
        const btn = el("button", {
          class: `level-cell${solvedCustom.has(lvl.id) ? " solved" : ""}`,
          type: "button",
          text: String(i + 1),
          title: lvl.n,
        });
        on(btn, "click", () => {
          setSequence(
            custom.id,
            custom.levels.map((item, index) => ({
              ...item,
              oi: index,
            })),
            i,
          );
          pendingReopen = { mode, id: custom.id };
          play(custom.id, lvl.x, lvl.n, i, custom.count, undefined, lvl.id);
        });
        grid.append(btn);
      });
      content.append(grid);
      return;
    }
    if (state.query.trim()) {
      runSearch();
    }
    const packs = visiblePacks();
    if (!packs.length && !state.query.trim()) {
      content.append(
        el(
          "div",
          {
            class: "card",
          },
          el("p", {
            text: t("levels.noCollections"),
          }),
        ),
      );
      return;
    }
    if (packs.length) {
      content.append(
        el("div", {
          class: "section-title",
          text: t("levels.collections"),
        }),
      );
      for (const pack of packs) {
        const btn = el("button", {
          class: "pack-row",
          type: "button",
        });
        const meta = el("div", {
          class: "meta",
        });
        meta.append(
          el("strong", {
            text: pack.name,
          }),
          el("small", {
            text: t("count.levels", { count: pack.count }),
          }),
        );
        btn.append(meta);
        const badge =
          pack.source === "borgar" ? "borgar" : pack.source === "felix" ? "felix" : "sourcecode";
        btn.append(
          el("span", {
            class: `badge ${badge}`,
            text: pack.source === "sourcecode" ? "sc" : pack.source,
          }),
        );
        on(btn, "click", () => openPack(pack));
        content.append(btn);
      }
    }
  };
  const openPack = async (packInfo) => {
    clear(content);
    content.append(
      el(
        "div",
        {
          class: "row",
        },
        el("span", {
          class: "spinner",
        }),
        el("span", {
          class: "muted",
          text: t("levels.loading"),
        }),
      ),
    );
    try {
      const pack = await loadPack(packInfo.id);
      clear(content);
      content.append(
        el(
          "div",
          {
            class: "row between",
            style: "margin-bottom:10px",
          },
          el(
            "div",
            {
              class: "grow",
            },
            el("strong", {
              text: pack.name,
            }),
            el("div", {
              class: "muted small",
              text: t("levels.packSummary", { levels: t("count.levels", { count: pack.count }), author: pack.author }),
            }),
          ),
          (() => {
            const backBtn = el(
              "button",
              {
                class: "icon-btn",
                type: "button",
                "aria-label": t("common.back"),
              },
              icon("back"),
            );
            on(backBtn, "click", render);
            return backBtn;
          })(),
        ),
      );
      await renderAbout(packInfo.id);
      // Read the marks again: they may have changed since the screen was built.
      const packRecords = getRecords();
      // Legacy packs (used when the catalog is missing) have no puzzle id, so
      // their marks are the positions kept in progress.
      const legacySolved = new Set(
        (getProgress()[packInfo.id] ?? []).filter((mark) => typeof mark === "number"),
      );
      const ordered = orderLevels(pack.levels);
      const pageCount = Math.max(1, Math.ceil(ordered.length / GRID_PAGE_SIZE));
      let page = Math.min(packPages.get(packInfo.id) ?? 0, pageCount - 1);
      const grid = el("div", {
        class: "level-grid",
      });
      const pagers = [
        el("div", {
          class: "row between nk-pager",
        }),
        el("div", {
          class: "row between nk-pager",
        }),
      ];
      const renderPage = (scroll) => {
        clear(grid);
        const start = page * GRID_PAGE_SIZE;
        ordered.slice(start, start + GRID_PAGE_SIZE).forEach((lvl, i) => {
          const pos = start + i;
          // Completion comes from the records, which know the puzzle. The
          // numbers in progress are positions in the collection and are not
          // reliable here: the catalog's own entry index is 1-based.
          const isSolved = lvl.puzzleId
            ? (packRecords[lvl.puzzleId]?.completions ?? 0) > 0
            : legacySolved.has(lvl.oi);
          const btn = el("button", {
            class: `level-cell${isSolved ? " solved" : ""}`,
            type: "button",
            text: String(pos + 1),
            title: lvl.n,
          });
          on(btn, "click", () => {
            // The sequence spans the whole collection, so "next level"
            // crosses page boundaries.
            setSequence(packInfo.id, ordered, pos);
            pendingReopen = { mode, id: packInfo.id };
            play(packInfo.id, lvl.x, lvl.n, lvl.oi, pack.count, lvl.puzzleId);
          });
          grid.append(btn);
        });
        packPages.set(packInfo.id, page);
        for (const pager of pagers) {
          clear(pager);
          pager.style.display = pageCount > 1 ? "" : "none";
          if (pageCount < 2) {
            continue;
          }
          const prev = el("button", {
            class: "btn nk-order",
            type: "button",
            text: t("levels.prevPage"),
            disabled: page === 0,
          });
          on(prev, "click", () => {
            if (page > 0) {
              page -= 1;
              renderPage(true);
            }
          });
          const next = el("button", {
            class: "btn nk-order",
            type: "button",
            text: t("levels.nextPage"),
            disabled: page === pageCount - 1,
          });
          on(next, "click", () => {
            if (page < pageCount - 1) {
              page += 1;
              renderPage(true);
            }
          });
          pager.append(
            prev,
            el("span", {
              class: "muted small",
              text: t("levels.page", {
                page: page + 1,
                pages: pageCount,
              }),
            }),
            next,
          );
        }
        if (scroll) {
          // A page change starts at the top of the grid, not wherever the
          // button that was pressed happened to be.
          grid.scrollIntoView({
            block: "start",
          });
        }
      };
      renderPage(false);
      content.append(orderToggle(() => openPack(packInfo)));
      content.append(pagers[0]);
      content.append(grid);
      content.append(pagers[1]);
      content.append(
        el(
          "div",
          {
            class: "muted small",
            style: "margin-top:10px",
          },
          el("span", {
            text: t("levels.solvedLegend"),
          }),
        ),
      );
    } catch (err) {
      clear(content);
      content.append(
        el(
          "div",
          {
            class: "card",
          },
          el("p", {
            text: err instanceof Error ? err.message : t("levels.loadFailed"),
          }),
        ),
      );
    }
  };
  const renderAbout = async (packId) => {
    let catalog;
    try {
      catalog = await getCatalog();
    } catch {
      return;
    }
    const collection = catalog.collection(packId);
    if (!collection) {
      return;
    }
    const metadata = catalog.metadataOf(packId);
    const ratings = catalog.difficultyOf(packId);
    if (!metadata.length && !ratings.length && !collection.catalogDate) {
      return;
    }
    const card = el("div", {
      class: "card",
      style: "margin-bottom:12px",
    });
    card.append(
      el("h2", {
        text: t("levels.aboutCollection"),
      }),
    );
    card.append(
      el("div", {
        class: "muted small",
        text: t("common.sourceText"),
      }),
    );
    const list = el("div", {
      class: "meta-list",
    });
    if (collection.author) {
      list.append(
        el(
          "div",
          {
            class: "small",
          },
          el("strong", {
            text: t("common.authorLabel"),
          }),
          el("span", {
            text: collection.author,
          }),
        ),
      );
    }
    if (collection.catalogDate) {
      list.append(
        el(
          "div",
          {
            class: "small",
          },
          el("strong", {
            text: t("levels.catalogLabel"),
          }),
          el("span", {
            text: collection.catalogDate,
          }),
        ),
      );
    }
    for (const meta of metadata) {
      if (meta.field === "catalog_date") {
        continue;
      }
      const source = catalog.source(meta.sourceId);
      const row = el("div", {
        class: "small",
      });
      row.append(
        el("strong", {
          text: `${fieldLabel(meta.field)}: `,
        }),
        el("span", {
          text: meta.value,
        }),
      );
      if (meta.attribution) {
        row.append(
          el("div", {
            class: "muted",
            text: `— ${meta.attribution}`,
          }),
        );
      }
      if (source) {
        const link = el("a", {
          href: source.url,
          target: "_blank",
          rel: "noreferrer",
          class: "muted",
          text: source.title,
        });
        row.append(el("div", {}, link));
      }
      list.append(row);
    }
    for (const rating of ratings) {
      const source = catalog.source(rating.sourceId);
      const category = difficultyLabel(rating.category);
      const row = el("div", {
        class: "small",
      });
      row.append(
        el("strong", {
          text: category ? t("common.difficultyCategoryLabel", { category }) : t("common.difficultyLabel"),
        }),
      );
      row.append(
        el("span", {
          text: rating.statement,
        }),
      );
      row.append(
        el("div", {
          class: "muted",
          text: `— ${rating.attribution}`,
        }),
      );
      if (source) {
        row.append(
          el(
            "div",
            {},
            el("a", {
              href: source.url,
              target: "_blank",
              rel: "noreferrer",
              class: "muted",
              text: source.title,
            }),
          ),
        );
      }
      list.append(row);
    }
    card.append(list);
    content.append(card);
  };
  const play = (packId, xsb, levelName, levelIndex, levelTotal, puzzleId, levelId) => {
    // Taken now, not inside the factory: the factory runs again whenever the
    // game screen is rebuilt (coming back from the themes), and the pending
    // position can only be taken once, so "Next level" would disappear.
    const levelPos = takePendingPosition();
    ctx.app.navigate(
      (screenCtx) =>
        import("./game.js").then((mod) =>
          mod.gameScreen(screenCtx, {
            packId,
            xsb,
            levelName,
            levelIndex,
            levelTotal,
            mode,
            puzzleId,
            levelId,
            levelPos,
          }),
        ),
      {
        title: t("common.playing"),
      },
    );
  };
  const startJourney = async () => {
    try {
      const catalog = await getCatalog();
      const records = getRecords() || {};
      const puzzles = catalog.puzzles;
      const order = puzzles.map((p, i) => i);
      const scores = puzzles.map((p) => p.boxes + p.width * 0.04 * p.height);
      order.sort((a, b) => scores[a] - scores[b] || a - b);
      const levels = [];
      const lookup = positionLookup(catalog);
      const positionIn = (collectionId, puzzleId) => {
        const position = lookup(collectionId, puzzleId);
        return position >= 0 ? position : 0;
      };
      let first = -1;
      for (const i of order) {
        const puzzle = puzzles[i];
        const entry = ((catalog.entriesByPuzzle && catalog.entriesByPuzzle.get(puzzle.id)) ||
          [])[0];
        if (!entry) {
          continue;
        }
        const name =
          entry.name && !/^\d+$/.test(String(entry.name).trim())
            ? String(entry.name).trim()
            : t("common.numberedLevel", { number: entry.index });
        levels.push({
          x: puzzle.layout,
          n: name,
          puzzleId: puzzle.id,
          // Position in the collection, like the grid and progress use.
          oi: positionIn(entry.collectionId, puzzle.id),
          packId: entry.collectionId,
        });
        if (first < 0 && (!records[puzzle.id] || !(records[puzzle.id].completions > 0))) {
          first = levels.length - 1;
        }
      }
      if (!levels.length) {
        return;
      }
      if (first < 0) {
        first = 0;
      }
      setSequence("jornada", levels, first);
      pendingReopen = null;
      const lvl = levels[first];
      await mounted;
      play(lvl.packId, lvl.x, lvl.n, lvl.oi, levels.length, lvl.puzzleId);
    } catch (err) {
      console.warn(err);
    }
  };
  loadPackIndex()
    .then((index) => {
      if (consumeJourneyRequest()) {
        startJourney();
      }
      state.packs = index.packs;
      state.categories = index.categories;
      getCatalog()
        .then((catalog) => migrateProgress(catalog))
        .catch(() => {});
      // Coming back from a level: reopen the collection it was opened from,
      // so the player lands on the same page instead of the list.
      const reopen = pendingReopen;
      pendingReopen = null;
      const startPackId = initialPackId ?? (reopen && reopen.mode === mode ? reopen.id : null);
      if (startPackId === "minhas-fases") {
        state.source = "custom";
        render();
        return;
      }
      if (startPackId) {
        const pack = index.packs.find((p) => p.id === startPackId);
        if (pack) {
          state.source = pack.source;
          if (!initialPackId) {
            state.series = pack.category ?? "";
            render(); // draws the tabs the collection view sits on
          }
          openPack(pack);
          return;
        }
      }
      render();
    })
    .catch((err) => {
      clear(content);
      content.append(
        el(
          "div",
          {
            class: "card",
          },
          el("h2", {
            text: t("levels.catalogUnavailable"),
          }),
          el("p", {
            text: err instanceof Error ? err.message : t("levels.loadError"),
          }),
        ),
      );
    });
  root.append(sourceTabs, seriesTabs, searchRow, content);
  return {
    el: root,
    destroy() {},
  };
}

/**
 * Ids of the custom levels marked as completed. Progress used to store the
 * position in the list, so older marks are converted to ids once; a mark whose
 * level no longer exists is dropped.
 */
function customSolvedIds(pack, progress) {
  const ids = new Set(pack.levels.map((lvl) => lvl.id));
  const solved = new Set();
  let changed = false;
  for (const entry of progress[pack.id] ?? []) {
    if (typeof entry === "string" && ids.has(entry)) {
      solved.add(entry);
    } else {
      changed = true;
      if (typeof entry === "number" && pack.levels[entry]) {
        solved.add(pack.levels[entry].id);
      }
    }
  }
  if (changed) {
    saveProgress({
      ...progress,
      [pack.id]: [...solved],
    });
  }
  return solved;
}

export function markSolved(packId, levelIndex, levelId) {
  const progress = getProgress();
  const solved = progress[packId] ?? [];
  // Custom levels are marked by their id, so deleting or reordering them does
  // not move the marks; catalog levels keep their index in the collection.
  const key = levelId ?? levelIndex;
  if (!solved.includes(key)) {
    solved.push(key);
    progress[packId] = solved;
    saveProgress(progress);
  }
}
