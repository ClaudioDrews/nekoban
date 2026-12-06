/**
 * "Level info" sheet: record, provenance and occurrences in the catalog.
 */
import { t } from "../i18n/index.js";
import { difficultyLabel, fieldLabel } from "../catalog/labels.js";
import { el } from "../dom.js";
import { getCatalog } from "../levels/packs.js";
import { getRecords } from "../storage.js";
import { showModal } from "../ui.js";

function formatTime(ms) {
  if (ms == null) {
    return "—";
  }
  const secs = Math.floor(ms / 1000);
  return `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
}

export async function showLevelInfo(app, level) {
  const details = el("div");
  const meta = el("div", {
    class: "meta-list",
  });
  const record = level.puzzleId ? getRecords()[level.puzzleId] : undefined;
  if (record) {
    meta.append(
      el(
        "div",
        {
          class: "small",
        },
        el("strong", {
          text: t("levelInfo.recordLabel"),
        }),
        el("span", {
          text: t("game.resultSummary", {
            moves: t("count.shortMoves", { count: record.bestMoves ?? "—" }),
            pushes: t("count.pushes", { count: record.bestPushes ?? "—" }),
            time: formatTime(record.bestTimeMs),
          }),
        }),
      ),
      el("div", {
        class: "small muted",
        text: t("levelInfo.attemptSummary", {
          completions: t("count.completions", { count: record.completions }),
          attempts: t("count.attempts", { count: record.attempts }),
        }),
      }),
    );
  }
  showModal({
    title: level.levelName || t("common.levelInfo"),
    body: el("div", {}, meta, details),
    actions: [
      {
        label: t("common.close"),
        primary: true,
      },
    ],
  });
  let catalog;
  try {
    catalog = await getCatalog();
  } catch {
    details.append(
      el("p", {
        class: "muted",
        text: t("levelInfo.catalogUnavailable"),
      }),
    );
    return;
  }
  const puzzle = level.puzzleId ? catalog.puzzle(level.puzzleId) : null;
  const collection = catalog.collection(level.collectionId);
  if (collection) {
    const difficulty = catalog.difficultyOf(collection.id);
    const metadata = catalog.metadataOf(collection.id);
    if (difficulty.length || metadata.length) {
      const card = el("div", {
        class: "card",
      });
      card.append(
        el("h2", {
          text: t("levelInfo.provenance"),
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
      for (const entry of difficulty) {
        const source = catalog.source(entry.sourceId);
        const category = difficultyLabel(entry.category);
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
            text: entry.statement,
          }),
        );
        row.append(
          el("div", {
            class: "muted",
            text: `— ${entry.attribution}`,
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
      for (const entry of metadata) {
        if (entry.field === "catalog_date") {
          continue;
        }
        const source = catalog.source(entry.sourceId);
        const row = el("div", {
          class: "small",
        });
        row.append(
          el("strong", {
            text: `${fieldLabel(entry.field)}: `,
          }),
          el("span", {
            text: entry.value,
          }),
        );
        if (entry.attribution) {
          row.append(
            el("div", {
              class: "muted",
              text: `— ${entry.attribution}`,
            }),
          );
        }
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
      details.append(card);
    }
  }
  if (puzzle) {
    const card = el("div", {
      class: "card",
    });
    card.append(
      el("h2", {
        text: t("levelInfo.board"),
      }),
    );
    const list = el("div", {
      class: "meta-list",
    });
    list.append(
      el(
        "div",
        {
          class: "small",
        },
        el("strong", {
          text: t("levelInfo.sizeLabel"),
        }),
        el("span", {
          text: `${puzzle.width}×${puzzle.height}`,
        }),
      ),
    );
    list.append(
      el(
        "div",
        {
          class: "small",
        },
        el("strong", {
          text: t("levelInfo.boxesLabel"),
        }),
        el("span", {
          text: t("levelInfo.boxesAndTargets", {
            boxes: puzzle.boxes,
            targets: t("count.targets", { count: puzzle.targets }),
          }),
        }),
      ),
    );
    list.append(
      el("div", {
        class: "small muted",
        text: t("levelInfo.catalogId", { id: puzzle.id }),
      }),
    );
    card.append(list);
    details.append(card);
    const occurrences = catalog.occurrences(puzzle.id);
    if (occurrences.length > 1) {
      const occCard = el("div", {
        class: "card",
      });
      occCard.append(
        el("h2", {
          text: t("levelInfo.occurrences", { count: occurrences.length }),
        }),
      );
      const occList = el("div", {
        class: "meta-list",
      });
      const sourceName = (source) => {
        switch (source) {
          case "borgar":
            return "borgar.net";
          case "sourcecode":
            return "sourcecode.se";
          case "felix":
            return "felix-schindler";
          default:
            return source;
        }
      };
      for (const occ of occurrences) {
        occList.append(
          el(
            "div",
            {
              class: "small",
            },
            el("strong", {
              text: `${occ.collection.name} (${sourceName(occ.collection.source)}): `,
            }),
            el("span", {
              text: t("common.numberedLevel", { number: occ.index + 1 }) + (occ.name ? ` (${occ.name})` : ""),
            }),
          ),
        );
      }
      occCard.append(occList);
      details.append(occCard);
    }
  }
}
