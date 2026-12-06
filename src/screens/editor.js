/**
 * Level editor (grid and ASCII) and "My levels".
 */
import { t } from "../i18n/index.js";
import { clear, el, on } from "../dom.js";
import { icon } from "../icons.js";
import { levelToXsb, parseLevel } from "../levels/xsb.js";
import { getCustomLevels, saveCustomLevels } from "../storage.js";
import { showModal, toast } from "../ui.js";
import { levelsScreen } from "./levels.js";

const EDITOR_PALETTE = [
  {
    char: " ",
    label: t("editor.floor"),
    cls: "",
  },
  {
    char: "#",
    label: t("editor.wall"),
    cls: "wall",
  },
  {
    char: ".",
    label: t("editor.target"),
    cls: "target",
  },
  {
    char: "$",
    label: t("editor.box"),
    cls: "box",
  },
  {
    char: "@",
    label: t("editor.player"),
    cls: "player",
  },
];

const DEFAULT_GRID = ["#######", "#     #", "# @$. #", "#     #", "#######"];

/**
 * The board being edited when the player pressed Test. The editor is rebuilt
 * when the player comes back from the test, and this puts the draft back
 * instead of the saved level or the sample. Used once, by the next editor.
 */
let pendingDraft = null;

export function editorScreen(ctx, levelId) {
  const root = el("div", {
    class: "scroll",
  });
  ctx.setTitle(t("common.editor"), t("common.myLevels"));
  const existing = levelId ? getCustomLevels().find((lvl) => lvl.id === levelId) : undefined;
  let width = 7;
  let height = 5;
  let cells = [];
  let name = existing?.name ?? t("editor.sampleTitle");
  let brush = "#";
  let asciiMode = false;
  const emptyCell = () => ({
    wall: false,
    target: false,
    box: false,
    player: false,
  });
  const loadDefault = () => {
    width = DEFAULT_GRID[0].length;
    height = DEFAULT_GRID.length;
    cells = [];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const ch = DEFAULT_GRID[y][x] ?? " ";
        const cell = emptyCell();
        if (ch === "#") {
          cell.wall = true;
        } else if (ch === ".") {
          cell.target = true;
        } else if (ch === "$") {
          cell.box = true;
        } else if (ch === "@") {
          cell.player = true;
        }
        cells.push(cell);
      }
    }
  };
  const loadXsb = (xsb) => {
    try {
      const level = parseLevel(
        "temp",
        xsb.split(`
`),
      );
      width = level.width;
      height = level.height;
      cells = [];
      for (let i = 0; i < width * height; i++) {
        const cell = emptyCell();
        cell.wall = level.walls[i] === 1;
        cell.target = level.targets[i] === 1;
        cell.box = level.boxes.includes(i);
        cell.player = level.player === i;
        cells.push(cell);
      }
      return true;
    } catch {
      return false;
    }
  };
  if (existing) {
    if (!loadXsb(existing.xsb)) {
      loadDefault();
    }
    name = existing.name;
  } else {
    loadDefault();
  }
  // Coming back from a test: restore the draft that was being tested.
  const draft = pendingDraft?.levelId === (levelId ?? null) ? pendingDraft : null;
  pendingDraft = null;
  if (draft && loadXsb(draft.xsb)) {
    name = draft.name;
  }
  const idx = (x, y) => y * width + x;
  const cellAt = (x, y) => cells[idx(x, y)];
  const toXsb = () => {
    const level = {
      width,
      height,
      walls: new Uint8Array(width * height),
      targets: new Uint8Array(width * height),
      boxes: [],
      player: -1,
    };
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const cell = cellAt(x, y);
        const i = idx(x, y);
        if (cell.wall) {
          level.walls[i] = 1;
        }
        if (cell.target) {
          level.targets[i] = 1;
        }
        if (cell.box) {
          level.boxes.push(i);
        }
        if (cell.player) {
          level.player = i;
        }
      }
    }
    return levelToXsb(level);
  };
  const paint = (x, y) => {
    if (x < 0 || y < 0 || x >= width || y >= height) {
      return;
    }
    const cell = cellAt(x, y);
    if (brush === "#") {
      cell.wall = true;
      cell.target = false;
    } else if (brush === ".") {
      cell.target = true;
      cell.wall = false;
      cell.box = false;
      cell.player = false;
    } else if (brush === "$") {
      cell.box = true;
      cell.wall = false;
      cell.target = false;
      cell.player = false;
    } else if (brush === "@") {
      cell.player = true;
      cell.wall = false;
      cell.target = false;
      cell.box = false;
    } else {
      cell.wall = false;
      cell.target = false;
      cell.box = false;
      cell.player = false;
    }
    renderGrid();
  };
  const resize = (newWidth, newHeight) => {
    const next = [];
    for (let y = 0; y < newHeight; y++) {
      for (let x = 0; x < newWidth; x++) {
        next.push(
          x < width && y < height
            ? {
                ...cells[idx(x, y)],
              }
            : emptyCell(),
        );
      }
    }
    width = newWidth;
    height = newHeight;
    cells = next;
    renderGrid();
  };
  const palette = el("div", {
    class: "palette",
  });
  const grid = el("div", {
    class: "editor-grid",
  });
  const textarea = el("textarea", {
    class: "textarea",
    spellcheck: "false",
    "aria-label": t("editor.asciiLevel"),
  });
  const asciiWrap = el(
    "div",
    {
      style: "display:none",
    },
    textarea,
  );
  const status = el("div", {
    class: "muted small",
  });
  const renderPalette = () => {
    clear(palette);
    for (const item of EDITOR_PALETTE) {
      const btn = el("button", {
        class: brush === item.char ? "active" : "",
        type: "button",
        title: item.label,
        text: item.char === " " ? "␣" : item.char,
      });
      on(btn, "click", () => {
        brush = item.char;
        renderPalette();
      });
      palette.append(btn);
    }
  };
  const renderGrid = () => {
    clear(grid);
    grid.style.gridTemplateColumns = `repeat(${width}, 24px)`;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const cell = cellAt(x, y);
        const cls = cell.wall
          ? "wall"
          : cell.player
            ? "player"
            : cell.box
              ? "box"
              : cell.target
                ? "target"
                : "";
        const ch = cell.wall ? "#" : cell.player ? "@" : cell.box ? "$" : cell.target ? "." : "";
        const btn = el("button", {
          class: `ed-cell ${cls}`,
          type: "button",
          text: ch,
        });
        on(btn, "click", () => paint(x, y));
        grid.append(btn);
      }
    }
    const boxes = cells.filter((c) => c.box).length;
    const targets = cells.filter((c) => c.target).length;
    const players = cells.filter((c) => c.player).length;
    status.textContent = t("editor.boardSummary", {
      width,
      height,
      boxes: t("count.boxes", { count: boxes }),
      targets: t("count.targets", { count: targets }),
      players: t("count.players", { count: players }),
    });
    if (asciiMode) {
      textarea.value = toXsb();
    }
  };
  const sizeRow = el("div", {
    class: "row",
    style: "justify-content:center;gap:6px;margin-bottom:10px",
  });
  const widthMinus = el(
    "button",
    {
      class: "icon-btn",
      type: "button",
      "aria-label": t("editor.decreaseWidth"),
    },
    el("span", {
      text: "−",
    }),
  );
  const widthPlus = el(
    "button",
    {
      class: "icon-btn",
      type: "button",
      "aria-label": t("editor.increaseWidth"),
    },
    el("span", {
      text: "+",
    }),
  );
  const heightMinus = el(
    "button",
    {
      class: "icon-btn",
      type: "button",
      "aria-label": t("editor.decreaseHeight"),
    },
    el("span", {
      text: "−",
    }),
  );
  const heightPlus = el(
    "button",
    {
      class: "icon-btn",
      type: "button",
      "aria-label": t("editor.increaseHeight"),
    },
    el("span", {
      text: "+",
    }),
  );
  on(widthMinus, "click", () => resize(Math.max(3, width - 1), height));
  on(widthPlus, "click", () => resize(Math.min(24, width + 1), height));
  on(heightMinus, "click", () => resize(width, Math.max(3, height - 1)));
  on(heightPlus, "click", () => resize(width, Math.min(24, height + 1)));
  sizeRow.append(
    el("span", {
      class: "muted small",
      text: t("editor.width"),
    }),
    widthMinus,
    widthPlus,
    el("span", {
      class: "muted small",
      text: t("editor.height"),
    }),
    heightMinus,
    heightPlus,
  );
  const gridWrap = el("div", {}, grid, status);
  const toggleBtn = el(
    "button",
    {
      class: "btn ghost",
      type: "button",
    },
    icon("pencil"),
    el("span", {
      text: t("editor.showAscii"),
    }),
  );
  on(toggleBtn, "click", () => {
    if (asciiMode && !loadXsb(textarea.value)) {
      // Stay in the text view: going back to the grid would throw away the
      // text, which the player may be halfway through fixing.
      toast(t("editor.invalidAscii"));
      return;
    }
    if (asciiMode) {
      renderGrid();
    }
    asciiMode = !asciiMode;
    asciiWrap.style.display = asciiMode ? "" : "none";
    gridWrap.style.display = asciiMode ? "none" : "";
    palette.style.display = asciiMode ? "none" : "";
    sizeRow.style.display = asciiMode ? "none" : "";
    toggleBtn.lastElementChild.textContent = asciiMode ? t("editor.showGrid") : t("editor.showAscii");
    if (asciiMode) {
      textarea.value = toXsb();
    }
  });
  on(textarea, "blur", () => {
    if (!loadXsb(textarea.value)) {
      // Keep what was typed: it is often only invalid halfway through an edit.
      // The grid keeps the last valid board until the text parses again.
      toast(t("editor.invalidAscii"));
      return;
    }
    renderGrid();
  });
  if (draft?.asciiMode) {
    toggleBtn.click(); // the draft was tested from the text view
  }
  const nameInput = el("input", {
    class: "input",
    type: "text",
    value: name,
    placeholder: t("editor.levelName"),
  });
  on(nameInput, "input", () => {
    name = nameInput.value;
  });
  const saveBtn = el(
    "button",
    {
      class: "btn primary",
      type: "button",
    },
    icon("save"),
    el("span", {
      text: t("editor.saveLevel"),
    }),
  );
  on(saveBtn, "click", () => {
    const xsb = asciiMode ? textarea.value : toXsb();
    const check = validateXsb(xsb);
    if (!check.ok) {
      showModal({
        title: t("common.invalidLevel"),
        body: check.message,
        actions: [
          {
            label: t("common.ok"),
            primary: true,
          },
        ],
      });
      return;
    }
    const levels = getCustomLevels();
    const now = Date.now();
    if (existing) {
      const found = levels.find((lv) => lv.id === existing.id);
      if (found) {
        found.xsb = xsb;
        found.name = name.trim() || t("editor.unnamed");
        found.updatedAt = now;
      }
    } else {
      levels.push({
        id: `custom-${now}-${Math.random().toString(36).slice(2, 7)}`,
        name: name.trim() || t("common.numberedLevel", { number: levels.length + 1 }),
        xsb,
        createdAt: now,
        updatedAt: now,
      });
    }
    saveCustomLevels(levels);
    toast(t("editor.saved"));
    ctx.app.navigate((screenCtx) => levelsScreen(screenCtx, "solo", "minhas-fases"), {
      title: t("common.myLevels"),
      replace: true,
    });
  });
  const testBtn = el(
    "button",
    {
      class: "btn",
      type: "button",
    },
    icon("play"),
    el("span", {
      text: t("editor.test"),
    }),
  );
  on(testBtn, "click", () => {
    const xsb = asciiMode ? textarea.value : toXsb();
    const check = validateXsb(xsb);
    if (!check.ok) {
      showModal({
        title: t("common.invalidLevel"),
        body: check.message,
        actions: [
          {
            label: t("common.ok"),
            primary: true,
          },
        ],
      });
      return;
    }
    // The editor is rebuilt on the way back from the test: keep the draft.
    pendingDraft = {
      levelId: levelId ?? null,
      xsb,
      name,
      asciiMode,
    };
    ctx.app.navigate(
      (screenCtx) =>
        import("./game.js").then((mod) =>
          mod.gameScreen(screenCtx, {
            packId: "minhas-fases",
            xsb,
            levelName: name.trim() || t("editor.untitledLevel"),
            levelIndex: 0,
            levelTotal: 1,
            mode: "solo",
            // A playtest must not mark the first saved level as completed.
            playtest: true,
          }),
        ),
      {
        title: t("editor.testing"),
      },
    );
  });
  const mine = getCustomLevels();
  const mineCard = el(
    "div",
    {
      class: "card",
    },
    el("h2", {
      text: t("common.myLevels"),
    }),
  );
  if (!mine.length) {
    mineCard.append(
      el("p", {
        text: t("common.noCustomLevels"),
      }),
    );
  } else {
    const list = el("div", {
      class: "level-list",
    });
    for (const lvl of mine) {
      const row = el("div", {
        class: "row between",
        style: "padding:7px 0;border-bottom:1px solid var(--line)",
      });
      row.append(
        el(
          "div",
          {
            class: "grow",
          },
          el("strong", {
            class: "small",
            text: lvl.name,
          }),
          el("div", {
            class: "muted small",
            text: t("editor.lines", { count: lvl.xsb.split("\n").length }),
          }),
        ),
      );
      const editBtn = el(
        "button",
        {
          class: "icon-btn",
          type: "button",
          "aria-label": t("editor.edit"),
        },
        icon("pencil"),
      );
      on(editBtn, "click", () => {
        ctx.app.navigate((screenCtx) => editorScreen(screenCtx, lvl.id), {
          title: t("common.editor"),
        });
      });
      const deleteBtn = el(
        "button",
        {
          class: "icon-btn",
          type: "button",
          "aria-label": t("common.delete"),
        },
        icon("trash"),
      );
      on(deleteBtn, "click", () => {
        saveCustomLevels(getCustomLevels().filter((lv) => lv.id !== lvl.id));
        toast(t("editor.deleted"));
        ctx.app.navigate((screenCtx) => editorScreen(screenCtx), {
          title: t("common.editor"),
          replace: true,
        });
      });
      row.append(editBtn, deleteBtn);
      list.append(row);
    }
    mineCard.append(list);
  }
  root.append(
    el(
      "div",
      {
        class: "card",
      },
      el("h2", {
        text: t("editor.newLevel"),
      }),
      el("p", {
        text: t("editor.instructions"),
      }),
    ),
    el(
      "div",
      {
        class: "row",
        style: "margin-bottom:10px",
      },
      nameInput,
    ),
    palette,
    sizeRow,
    gridWrap,
    el(
      "div",
      {
        class: "btn-row",
        style: "margin-top:12px",
      },
      saveBtn,
      testBtn,
    ),
    el(
      "div",
      {
        class: "btn-row",
        style: "margin-top:8px",
      },
      toggleBtn,
    ),
    asciiWrap,
    mineCard,
  );
  renderPalette();
  renderGrid();
  return {
    el: root,
  };
}

function validateXsb(xsb) {
  let players = 0;
  let boxes = 0;
  let targets = 0;
  for (const line of xsb.split(`
`)) {
    for (const ch of line) {
      if (ch === "@" || ch === "+") {
        players++;
      } else if (ch === "$" || ch === "*") {
        boxes++;
      }
      if (ch === "." || ch === "*" || ch === "+") {
        targets++;
      }
    }
  }
  if (players !== 1) {
    return {
      ok: false,
      message: t("editor.onePlayer"),
    };
  } else if (boxes === 0) {
    return {
      ok: false,
      message: t("editor.atLeastOneBox"),
    };
  } else if (targets < boxes) {
    return {
      ok: false,
      message: t("editor.tooFewTargets", {
        boxes: t("count.boxes", { count: boxes }),
        targets: t("count.targets", { count: targets }),
      }),
    };
  } else {
    return {
      ok: true,
      message: "",
    };
  }
}
