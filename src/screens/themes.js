/**
 * Theme picker, guides, prompts and AI theme generation.
 */
import { t } from "../i18n/index.js";
import {
  NEKO_PROMPT,
  NEKO_PROMPT_SUFFIX,
  THEME_DESCRIPTION_PLACEHOLDER,
  TILES_PROMPT,
  TILES_PROMPT_SUFFIX,
} from "../ai/prompts.js";
import { OpenRouterError, generateImage } from "../ai/openrouter.js";
import { clear, el, on } from "../dom.js";
import { icon } from "../icons.js";
import { getCustomThemes, saveCustomThemes } from "../storage.js";
import {
  GUIDE_NEKO,
  GUIDE_TILES,
  allThemes,
  drawThemePreview,
  normalizeNekoSheet,
  normalizeTileSheet,
  renderThemeGuide,
} from "../themes.js";
import { showModal, toast } from "../ui.js";
import { settingsScreen } from "./settings.js";

export function themesScreen(ctx) {
  const root = el("div", {
    class: "scroll",
  });
  ctx.setTitle(t("common.themes"), t("themes.sheetSizes"));
  const grid = el("div", {
    class: "grid",
    style: "display:grid;grid-template-columns:1fr 1fr;gap:10px",
  });
  const renderThemes = () => {
    clear(grid);
    for (const theme of allThemes()) {
      const chip = el("button", {
        class: "theme-chip",
        type: "button",
        style: "width:auto",
      });
      if (theme.id === ctx.settings.themeId) {
        chip.classList.add("selected");
      }
      const thumb = document.createElement("canvas");
      thumb.className = "theme-thumb";
      thumb.setAttribute("aria-label", theme.name);
      drawThemePreview(theme, thumb);
      chip.append(
        thumb,
        el("span", {
          text: theme.name,
        }),
      );
      on(chip, "click", () => {
        ctx.settings.themeId = theme.id;
        ctx.saveSettings();
        renderThemes();
        toast(t("themes.applied", { name: theme.name }));
      });
      grid.append(chip);
    }
  };
  renderThemes();
  const downloadButton = (image, filename) => {
    const btn = el(
      "button",
      {
        class: "btn",
        type: "button",
      },
      icon("download"),
      el("span", {
        text: t("themes.downloadGuide"),
      }),
    );
    on(btn, "click", () => {
      if (!image.getAttribute("src")) {
        toast(t("themes.guideLoadFailed"));
        return;
      }
      const link = document.createElement("a");
      link.href = image.src;
      link.download = filename;
      document.body.append(link);
      link.click();
      link.remove();
      toast(t("themes.guideSaved"));
    });
    return btn;
  };
  const copyPromptButton = (label, prompt) => {
    const btn = el(
      "button",
      {
        class: "btn",
        type: "button",
      },
      icon("copy"),
      el("span", {
        text: label,
      }),
    );
    on(btn, "click", async () => {
      const text = prompt + THEME_DESCRIPTION_PLACEHOLDER;
      try {
        await navigator.clipboard.writeText(text);
        toast(t("themes.promptCopied"));
      } catch {
        showPrompt(text);
      }
    });
    return btn;
  };
  const createCard = el(
    "div",
    {
      class: "card",
    },
    el("h2", {
      text: t("themes.createOwn"),
    }),
    el("p", {
      text: t("themes.creationGuide"),
    }),
  );
  const tilesGuide = el("img", {
    alt: t("themes.tilesGuide"),
    style:
      "width:100%;max-width:320px;display:block;margin:12px auto;border-radius:10px;border:1px solid var(--line)",
  });
  const nekoGuide = el("img", {
    alt: t("themes.nekoGuide"),
    style:
      "width:100%;max-width:320px;display:block;margin:12px auto;border-radius:10px;border:1px solid var(--line)",
  });
  for (const [kind, image] of [["tiles", tilesGuide], ["neko", nekoGuide]]) {
    renderThemeGuide(kind)
      .then((src) => {
        image.src = src;
      })
      .catch((error) => console.warn(error));
  }
  createCard.append(
    el("h3", {
      class: "small",
      text: t("themes.tilesSheet"),
    }),
    tilesGuide,
    el(
      "div",
      {
        class: "btn-row",
        style: "margin-top:8px",
      },
      downloadButton(tilesGuide, t("themes.tilesGuideFilename")),
      copyPromptButton(t("themes.copyPrompt"), TILES_PROMPT),
    ),
    el("h3", {
      class: "small",
      text: t("themes.nekoSheet"),
      style: "margin-top:18px",
    }),
    nekoGuide,
    el(
      "div",
      {
        class: "btn-row",
        style: "margin-top:8px",
      },
      downloadButton(nekoGuide, t("themes.nekoGuideFilename")),
      copyPromptButton(t("themes.copyPrompt"), NEKO_PROMPT),
    ),
  );
  const generateBtn = el(
    "button",
    {
      class: "btn primary",
      type: "button",
    },
    icon("sparkle"),
    el("span", {
      text: t("themes.generateWithAi"),
    }),
  );
  on(generateBtn, "click", () => void generateTheme());
  createCard.append(
    el(
      "div",
      {
        class: "btn-row",
        style: "margin-top:14px",
      },
      generateBtn,
    ),
  );
  const mineCard = el(
    "div",
    {
      class: "card",
    },
    el("h2", {
      text: t("themes.myThemes"),
    }),
  );
  const mine = getCustomThemes();
  if (!mine.length) {
    mineCard.append(
      el("p", {
        text: t("themes.noCustomThemes"),
      }),
    );
  } else {
    for (const theme of mine) {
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
            text: theme.name,
          }),
        ),
      );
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
        saveCustomThemes(getCustomThemes().filter((t) => t.id !== theme.id));
        renderThemes();
        toast(t("themes.deleted"));
      });
      row.append(deleteBtn);
      mineCard.append(row);
    }
  }
  root.append(
    el("div", {
      class: "section-title",
      text: t("themes.available"),
    }),
    grid,
    createCard,
    mineCard,
  );
  function askApiKey() {
    return new Promise((resolve) => {
      const input = el("input", {
        class: "input",
        type: "password",
        placeholder: "sk-or-v1-…",
        autocomplete: "off",
      });
      const body = el("div");
      body.append(
        el("p", {
          text: t("themes.keyPrivacy"),
        }),
        input,
      );
      showModal({
        title: t("themes.connectOpenRouter"),
        body,
        actions: [
          {
            label: t("common.cancel"),
            onClick: () => resolve(null),
          },
          {
            label: t("themes.connect"),
            primary: true,
            onClick: () => {
              const key = input.value.trim();
              if (key) {
                ctx.settings.openRouterKey = key;
                ctx.saveSettings();
                resolve(key);
                return true;
              } else {
                return false;
              }
            },
          },
        ],
      });
    });
  }
  function askDescription() {
    return new Promise((resolve) => {
      const input = el("textarea", {
        class: "textarea",
        style: "min-height:110px",
        placeholder: t("themes.example"),
      });
      showModal({
        title: t("themes.describe"),
        body: input,
        actions: [
          {
            label: t("common.cancel"),
            onClick: () => resolve(null),
          },
          {
            label: t("themes.generate"),
            primary: true,
            onClick: () => {
              const text = input.value.trim();
              if (text) {
                resolve(text);
                return true;
              } else {
                return false;
              }
            },
          },
        ],
      });
      setTimeout(() => input.focus(), 120);
    });
  }
  async function generateTheme() {
    if (!ctx.settings.openRouterKey && !(await askApiKey())) {
      return;
    }
    const description = await askDescription();
    if (!description) {
      return;
    }
    const config = {
      apiKey: ctx.settings.openRouterKey,
      model: ctx.settings.openRouterImageModel,
      referer: location.origin,
      appTitle: "Nekoban",
    };
    try {
      toast(t("themes.generatingTiles"), 6000);
      const tilesRaw = await generateImage(
        `${TILES_PROMPT}${description}\n\n${TILES_PROMPT_SUFFIX}`,
        GUIDE_TILES,
        config,
      );
      const tiles = await normalizeTileSheet(tilesRaw);
      toast(t("themes.generatingNeko"), 6000);
      const nekoRaw = await generateImage(
        `${NEKO_PROMPT}${description}\n\n${NEKO_PROMPT_SUFFIX}`,
        GUIDE_NEKO,
        config,
      );
      const neko = await normalizeNekoSheet(nekoRaw);
      const name = description.slice(0, 42) || t("themes.aiTheme");
      const themes = getCustomThemes();
      const id = `ai-${Date.now()}`;
      themes.push({
        id,
        name,
        image: tiles,
        character: neko,
        createdAt: Date.now(),
      });
      saveCustomThemes(themes);
      ctx.settings.themeId = id;
      ctx.saveSettings();
      renderThemes();
      toast(t("themes.created"));
    } catch (err) {
      const message =
        err instanceof OpenRouterError || err instanceof Error
          ? err.message
          : t("themes.generationFailed");
      showModal({
        title: t("themes.generationError"),
        body: message,
        actions: [
          {
            label: t("common.close"),
          },
          {
            label: t("themes.changeModel"),
            onClick: () => {
              ctx.app.navigate((screenCtx) => settingsScreen(screenCtx), {
                title: t("common.settings"),
              });
            },
          },
        ],
      });
    }
  }
  function showPrompt(text) {
    const textarea = el("textarea", {
      class: "textarea",
      style: "min-height:200px",
    });
    textarea.value = text;
    textarea.readOnly = true;
    showModal({
      title: t("themes.themePrompt"),
      body: textarea,
      actions: [
        {
          label: t("common.close"),
          primary: true,
        },
      ],
    });
  }
  return {
    el: root,
  };
}
