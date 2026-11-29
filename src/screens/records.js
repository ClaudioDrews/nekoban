/**
 * Records: totals, recent sessions, best times, most attempted.
 */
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

function formatDate(ts) {
  const d = new Date(ts);
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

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
  ctx.setTitle("Recordes");
  const content = el("div");
  root.append(content);
  const collectionNames = new Map();
  const label = (rec) => {
    const collection = collectionNames.get(rec.collectionId);
    if (collection) {
      return `${rec.levelName || "Fase"} · ${collection}`;
    } else {
      return rec.levelName || "Fase";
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
      stat(String(solved), "fases vencidas"),
      stat(String(wins), "vitórias"),
      stat(String(attempts), "tentativas"),
      stat(formatDuration(totalTime), "tempo total"),
    );
    content.append(stats);
    const recentCard = el("div", {
      class: "card",
    });
    recentCard.append(
      el("h2", {
        text: "Últimas partidas",
      }),
    );
    if (!sessions.length) {
      recentCard.append(
        el("p", {
          class: "muted",
          text: "Nenhuma partida registrada ainda. Jogue uma fase para começar o histórico.",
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
            text: `${formatDate(session.startedAt)} · ${session.moves} mov · ${session.pushes} empurrões${session.elapsedMs != null ? ` · ${formatDuration(session.elapsedMs)}` : ""}`,
          }),
        );
        if (session.hintsUsed) {
          info.append(
            el("small", {
              class: "muted",
              text: `${session.hintsUsed} dica(s)`,
            }),
          );
        }
        if (session.solverAssisted) {
          info.append(
            el("small", {
              class: "muted",
              text: "com solver",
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
        text: "Melhores tempos",
      }),
    );
    if (!best.length) {
      bestCard.append(
        el("p", {
          class: "muted",
          text: "Ainda não há recordes. Vença uma fase para registrar o seu melhor tempo.",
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
            text: `${rec.bestMoves ?? "—"} mov`,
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
    const mostTried = records
      .filter((v) => v.completions > 0)
      .sort((v, E) => E.attempts - v.attempts)
      .slice(0, 10);
    if (mostTried.length) {
      const card = el("div", {
        class: "card",
      });
      card.append(
        el("h2", {
          text: "Mais tentadas",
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
            text: `${rec.attempts} tentativa(s)`,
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
