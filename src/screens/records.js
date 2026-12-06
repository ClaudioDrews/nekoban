/**
 * Records: totals, recent sessions, best times, most attempted.
 */
import { locale, t } from "../i18n/index.js";
import { clear, el } from "../dom.js";
import { icon } from "../icons.js";
import { getCatalog } from "../levels/packs.js";
import { getRecords, getSessions } from "../storage.js";

function formatDuration(ms) {
  if (ms == null) {
    return "—";
  }
  const secs = Math.floor(ms / 1000);
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  } else {
    return `${m}:${String(s).padStart(2, "0")}`;
  }
}

const sessionDate = new Intl.DateTimeFormat(locale, { dateStyle: "short", timeStyle: "short" });

function historyIcon(session) {
  if (session.completed) {
    return "check";
  } else if (session.solverAssisted) {
    return "robot";
  } else {
    return "reset";
  }
}

export function recordsScreen(ctx) {
  const root = el("div", {
    class: "scroll",
  });
  ctx.setTitle(t("common.records"));
  const content = el("div");
  root.append(content);
  const collectionNames = new Map();
  const label = (rec) => {
    const collection = collectionNames.get(rec.collectionId);
    if (collection) {
      return `${rec.levelName || t("common.level")} · ${collection}`;
    } else {
      return rec.levelName || t("common.level");
    }
  };
  const render = () => {
    clear(content);
    const records = Object.values(getRecords());
    const sessions = getSessions().slice().reverse();
    const wins = records.reduce((v, E) => v + E.completions, 0);
    const attempts = records.reduce((v, E) => v + E.attempts, 0);
    const solved = records.filter((v) => v.completions > 0).length;
    const totalTime = records
      .filter((v) => v.bestTimeMs != null)
      .map((v) => v.bestTimeMs)
      .sort((v, E) => v - E)
      .reduce((v, E) => v + E, 0);
    const stats = el("div", {
      class: "stat-grid",
    });
    const stat = (value, label) =>
      el(
        "div",
        {
          class: "stat",
        },
        el("strong", {
          text: value,
        }),
        el("small", {
          text: label,
        }),
      );
    stats.append(
      stat(String(solved), t("records.completedLevels")),
      stat(String(wins), t("records.wins")),
      stat(String(attempts), t("records.attempts")),
      stat(formatDuration(totalTime), t("records.totalTime")),
    );
    content.append(stats);
    const recentCard = el("div", {
      class: "card",
    });
    recentCard.append(
      el("h2", {
        text: t("records.recentGames"),
      }),
    );
    if (!sessions.length) {
      recentCard.append(
        el("p", {
          class: "muted",
          text: t("records.emptyHistory"),
        }),
      );
    } else {
      const list = el("div", {
        class: "history-list",
      });
      for (const session of sessions.slice(0, 30)) {
        const row = el("div", {
          class: "history-row",
        });
        const mark = el(
          "span",
          {
            class: `history-mark${session.completed ? " done" : ""}`,
          },
          icon(historyIcon(session)),
        );
        row.append(mark);
        const info = el("div", {
          class: "grow",
        });
        info.append(
          el("strong", {
            text: label(session),
          }),
          el("small", {
            text: t("records.sessionSummary", {
              date: Number.isFinite(session.startedAt) ? sessionDate.format(session.startedAt) : "—",
              moves: t("count.shortMoves", { count: session.moves }),
              pushes: t("count.pushes", { count: session.pushes }),
              time: session.elapsedMs != null ? ` · ${formatDuration(session.elapsedMs)}` : "",
            }),
          }),
        );
        if (session.hintsUsed) {
          info.append(
            el("small", {
              class: "muted",
              text: t("records.hints", { count: session.hintsUsed }),
            }),
          );
        }
        if (session.solverAssisted) {
          info.append(
            el("small", {
              class: "muted",
              text: t("records.withSolver"),
            }),
          );
        }
        row.append(info);
        list.append(row);
      }
      recentCard.append(list);
    }
    content.append(recentCard);
    const best = records
      .filter((v) => v.completions > 0)
      .sort((v, E) => {
        return (v.bestTimeMs ?? Infinity) - (E.bestTimeMs ?? Infinity);
      });
    const bestCard = el("div", {
      class: "card",
    });
    bestCard.append(
      el("h2", {
        text: t("records.bestTimes"),
      }),
    );
    if (!best.length) {
      bestCard.append(
        el("p", {
          class: "muted",
          text: t("records.emptyRecords"),
        }),
      );
    } else {
      const list = el("div", {
        class: "record-list",
      });
      for (const rec of best.slice(0, 50)) {
        const row = el("div", {
          class: "record-row",
        });
        row.append(
          el("strong", {
            text: label(rec),
          }),
          el("span", {
            class: "grow",
          }),
          el("span", {
            class: "muted small",
            text: t("count.shortMoves", { count: rec.bestMoves ?? "—" }),
          }),
          el("span", {
            class: "record-time",
            text: formatDuration(rec.bestTimeMs),
          }),
        );
        list.append(row);
      }
      bestCard.append(list);
    }
    content.append(bestCard);
    // Every level played, including the ones never completed: those are the
    // ones the player struggled with.
    const mostTried = records.sort((v, E) => E.attempts - v.attempts).slice(0, 10);
    if (mostTried.length) {
      const card = el("div", {
        class: "card",
      });
      card.append(
        el("h2", {
          text: t("records.mostAttempted"),
        }),
      );
      const list = el("div", {
        class: "record-list",
      });
      for (const rec of mostTried) {
        const row = el("div", {
          class: "record-row",
        });
        row.append(
          el("strong", {
            text: label(rec),
          }),
          el("span", {
            class: "grow",
          }),
          el("span", {
            class: "muted small",
            text: t("count.attempts", { count: rec.attempts }),
          }),
        );
        list.append(row);
      }
      card.append(list);
      content.append(card);
    }
  };
  render();
  getCatalog()
    .then((catalog) => {
      for (const collection of catalog.collections) {
        collectionNames.set(collection.id, collection.name);
      }
      render();
    })
    .catch(() => {});
  return {
    el: root,
    destroy() {},
  };
}
