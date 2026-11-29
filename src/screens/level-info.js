/**
 * "Level info" sheet: record, provenance and occurrences in the catalog.
 */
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
          text: "Seu recorde: ",
        }),
        el("span", {
          text: `${formatTime(record.bestTimeMs)} · ${record.bestMoves ?? "—"} mov · ${record.bestPushes ?? "—"} empurrões`,
        }),
      ),
      el("div", {
        class: "small muted",
        text: `${record.completions} conclusão(ões) em ${record.attempts} tentativa(s).`,
      }),
    );
  }
  showModal({
    title: level.levelName || "Ficha da fase",
    body: el("div", {}, meta, details),
    actions: [
      {
        label: "Fechar",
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
        text: "Catálogo indisponível: a procedência não pôde ser consultada.",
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
          text: "Procedência",
        }),
      );
      card.append(
        el("div", {
          class: "muted small",
          text: "Textos conforme o catálogo de origem.",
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
              text: "Autor: ",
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
            text: category ? `Dificuldade (${category}): ` : "Dificuldade: ",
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
        text: "A fase",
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
          text: "Tamanho: ",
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
          text: "Caixas: ",
        }),
        el("span", {
          text: `${puzzle.boxes} · ${puzzle.targets} alvo(s)`,
        }),
      ),
    );
    list.append(
      el("div", {
        class: "small muted",
        text: `Identidade no catálogo: ${puzzle.id}`,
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
          text: `Aparece em ${occurrences.length} lugares`,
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
              text: `fase ${occ.index + 1}${occ.name ? ` (${occ.name})` : ""}`,
            }),
          ),
        );
      }
      occCard.append(occList);
      details.append(occCard);
    }
  }
}
