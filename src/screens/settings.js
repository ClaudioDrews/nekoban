/**
 * Settings: OpenRouter, AI opponent, game options, progress.
 */
import { t } from "../i18n/index.js";
import { OpenRouterError, listModels } from "../ai/openrouter.js";
import { el, on } from "../dom.js";
import { icon } from "../icons.js";
import { clearProgress, getProgress } from "../storage.js";
import { showModal, toast } from "../ui.js";

export function settingsScreen(ctx) {
  const root = el("div", {
    class: "scroll",
  });
  ctx.setTitle(t("common.settings"));
  const routerCard = el("div", {
    class: "card",
  });
  routerCard.append(
    el("h2", {
      text: "OpenRouter",
    }),
  );
  routerCard.append(
    el("p", {
      text: t("settings.openRouterIntro"),
    }),
  );
  const keyInput = el("input", {
    class: "input",
    type: "password",
    placeholder: "sk-or-v1-…",
    autocomplete: "off",
    value: ctx.settings.openRouterKey,
  });
  on(keyInput, "input", () => {
    ctx.settings.openRouterKey = keyInput.value.trim();
    ctx.saveSettings();
  });
  const modelInput = el("input", {
    class: "input",
    type: "text",
    placeholder: "google/gemini-2.5-flash",
    value: ctx.settings.openRouterModel,
  });
  on(modelInput, "input", () => {
    ctx.settings.openRouterModel = modelInput.value.trim();
    ctx.saveSettings();
  });
  const imageModelInput = el("input", {
    class: "input",
    type: "text",
    placeholder: "google/gemini-2.5-flash-image",
    value: ctx.settings.openRouterImageModel,
  });
  on(imageModelInput, "input", () => {
    ctx.settings.openRouterImageModel = imageModelInput.value.trim();
    ctx.saveSettings();
  });
  const status = el("div", {
    class: "muted small",
    style: "margin-top:8px",
  });
  const testBtn = el(
    "button",
    {
      class: "btn",
      type: "button",
    },
    icon("check"),
    el("span", {
      text: t("settings.testConnection"),
    }),
  );
  on(testBtn, "click", async () => {
    if (!ctx.settings.openRouterKey) {
      status.textContent = t("settings.enterKey");
      return;
    }
    status.textContent = t("settings.testingConnection");
    testBtn.disabled = true;
    try {
      const models = await listModels({
        apiKey: ctx.settings.openRouterKey,
        referer: location.origin,
        appTitle: "Nekoban",
      });
      status.textContent = t("settings.connected", { count: models.length });
    } catch (err) {
      status.textContent = err instanceof OpenRouterError ? err.message : t("settings.connectionFailed");
    } finally {
      testBtn.disabled = false;
    }
  });
  routerCard.append(
    el(
      "div",
      {
        style: "margin-top:12px",
      },
      el("div", {
        class: "muted small",
        text: t("settings.apiKey"),
      }),
      keyInput,
    ),
    el(
      "div",
      {
        style: "margin-top:10px",
      },
      el("div", {
        class: "muted small",
        text: t("settings.textModel"),
      }),
      modelInput,
    ),
    el(
      "div",
      {
        style: "margin-top:10px",
      },
      el("div", {
        class: "muted small",
        text: t("settings.imageModel"),
      }),
      imageModelInput,
    ),
    el(
      "div",
      {
        class: "btn-row",
        style: "margin-top:12px",
      },
      testBtn,
    ),
    status,
  );
  const aiCard = el("div", {
    class: "card",
  });
  aiCard.append(
    el("h2", {
      text: t("settings.opponent"),
    }),
  );
  aiCard.append(
    el("p", {
      text: ctx.settings.openRouterKey
        ? t("settings.remoteOpponent")
        : t("settings.localOpponent"),
    }),
  );
  const skillRow = el("div", {
    class: "row between",
    style: "margin-top:10px",
  });
  skillRow.append(
    el("span", {
      text: t("settings.difficulty"),
    }),
  );
  const skillSelect = el("select", {
    class: "input",
    style: "width:auto;min-width:140px",
  });
  for (const [value, label] of [
    ["1", t("settings.easy")],
    ["2", t("settings.medium")],
    ["3", t("settings.hard")],
  ]) {
    const option = el("option", {
      value,
      text: label,
    });
    if (String(ctx.settings.aiSkill) === value) {
      option.selected = true;
    }
    skillSelect.append(option);
  }
  on(skillSelect, "change", () => {
    ctx.settings.aiSkill = Number(skillSelect.value);
    ctx.saveSettings();
  });
  skillRow.append(skillSelect);
  aiCard.append(skillRow);
  const gameCard = el("div", {
    class: "card",
  });
  gameCard.append(
    el("h2", {
      text: t("settings.game"),
    }),
  );
  const toggleRow = (label, key, hint) => {
    const row = el("div", {
      class: "row between",
      style: "padding:9px 0;border-bottom:1px solid var(--line)",
    });
    row.append(
      el(
        "div",
        {
          class: "grow",
        },
        el("div", {
          text: label,
        }),
        el("div", {
          class: "muted small",
          text: hint,
        }),
      ),
    );
    const sw = el("button", {
      class: "switch",
      type: "button",
      role: "switch",
      "aria-checked": String(ctx.settings[key]),
      "aria-label": label,
    });
    on(sw, "click", () => {
      ctx.settings[key] = !ctx.settings[key];
      sw.setAttribute("aria-checked", String(ctx.settings[key]));
      ctx.saveSettings();
    });
    row.append(sw);
    return row;
  };
  gameCard.append(
    toggleRow(t("settings.sound"), "soundEnabled", t("settings.soundDescription")),
    toggleRow(t("settings.vibration"), "hapticsEnabled", t("settings.vibrationDescription")),
    toggleRow(t("settings.grid"), "showGrid", t("settings.gridDescription")),
    toggleRow(t("settings.splash"), "showSplash", t("settings.splashDescription")),
  );
  const speedRow = el("div", {
    class: "row between",
    style: "padding:9px 0;border-bottom:1px solid var(--line)",
  });
  speedRow.append(
    el(
      "div",
      {
        class: "grow",
      },
      el("div", {
        text: t("settings.animationSpeed"),
      }),
      el("div", {
        class: "muted small",
        text: t("settings.animationDescription"),
      }),
    ),
  );
  const speedSelect = el("select", {
    class: "input",
    style: "width:auto;min-width:140px",
  });
  for (const [value, label] of [
    ["0.5", t("settings.slow")],
    ["1", t("settings.normal")],
    ["2", t("settings.fast")],
    ["3", t("settings.instant")],
  ]) {
    const option = el("option", {
      value,
      text: label,
    });
    if (String(ctx.settings.animationSpeed) === value) {
      option.selected = true;
    }
    speedSelect.append(option);
  }
  on(speedSelect, "change", () => {
    ctx.settings.animationSpeed = Number(speedSelect.value);
    ctx.saveSettings();
  });
  speedRow.append(speedSelect);
  gameCard.append(speedRow);
  const touchRow = el("div", {
    class: "row between",
    style: "padding:9px 0;border-bottom:1px solid var(--line)",
  });
  const touchLabelId = "touch-controls-label";
  touchRow.append(
    el(
      "div",
      {
        class: "grow",
      },
      el("div", {
        id: touchLabelId,
        text: t("settings.touchControls"),
      }),
      el("div", {
        class: "muted small",
        text: t("settings.touchControlsDescription"),
      }),
    ),
  );
  const touchSelect = el("select", {
    class: "input",
    style: "width:auto;min-width:140px",
    "aria-labelledby": touchLabelId,
  });
  for (const [value, label] of [
    ["auto", t("settings.touchControlsAuto")],
    ["always", t("settings.touchControlsAlways")],
    ["never", t("settings.touchControlsNever")],
  ]) {
    const option = el("option", {
      value,
      text: label,
    });
    if ((ctx.settings.touchControls ?? "auto") === value) {
      option.selected = true;
    }
    touchSelect.append(option);
  }
  on(touchSelect, "change", () => {
    ctx.settings.touchControls = touchSelect.value;
    ctx.saveSettings();
  });
  touchRow.append(touchSelect);
  gameCard.append(touchRow);
  const sideRow = el("div", {
    class: "row between",
    style: "padding:9px 0;border-bottom:1px solid var(--line)",
  });
  sideRow.append(
    el(
      "div",
      {
        class: "grow",
      },
      el("div", {
        text: t("settings.duelSide"),
      }),
      el("div", {
        class: "muted small",
        text: t("settings.duelSideDescription"),
      }),
    ),
  );
  const sideSelect = el("select", {
    class: "input",
    style: "width:auto;min-width:140px",
  });
  for (const [value, label] of [
    ["top", t("settings.bottom")],
    ["bottom", t("settings.top")],
  ]) {
    const option = el("option", {
      value,
      text: label,
    });
    if (ctx.settings.aiSide === value) {
      option.selected = true;
    }
    sideSelect.append(option);
  }
  on(sideSelect, "change", () => {
    ctx.settings.aiSide = sideSelect.value;
    ctx.saveSettings();
  });
  sideRow.append(sideSelect);
  gameCard.append(sideRow);
  const progressSummary = (progress) =>
    t("settings.progressSummary", {
      levels: t("count.completedLevels", {
        count: Object.values(progress).reduce((sum, list) => sum + list.length, 0),
      }),
      collections: t("count.collections", { count: Object.keys(progress).length }),
    });
  const summary = el("p", {
    text: progressSummary(getProgress()),
  });
  const progressCard = el(
    "div",
    {
      class: "card",
    },
    el("h2", {
      text: t("settings.progress"),
    }),
    summary,
  );
  const clearBtn = el(
    "button",
    {
      class: "btn danger",
      type: "button",
    },
    icon("trash"),
    el("span", {
      text: t("settings.clearProgress"),
    }),
  );
  on(clearBtn, "click", () => {
    showModal({
      title: t("settings.confirmClear"),
      body: t("settings.clearDescription"),
      actions: [
        {
          label: t("common.cancel"),
        },
        {
          label: t("settings.clear"),
          danger: true,
          onClick: () => {
            clearProgress();
            summary.textContent = progressSummary({});
            toast(t("settings.progressCleared"));
          },
        },
      ],
    });
  });
  progressCard.append(
    el(
      "div",
      {
        class: "btn-row",
        style: "margin-top:12px",
      },
      clearBtn,
    ),
  );
  const aboutCard = el(
    "div",
    {
      class: "card",
    },
    el("h2", {
      text: t("common.about"),
    }),
    el("p", {
      html: t("settings.credits"),
    }),
  );
  root.append(routerCard, aiCard, gameCard, progressCard, aboutCard);
  return {
    el: root,
  };
}
