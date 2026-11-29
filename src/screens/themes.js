/**
 * Theme picker, guides, prompts and AI theme generation.
 */
import { OpenRouterError, generateImage } from "../ai/openrouter.js";
import { NEKO_PROMPT, TILES_PROMPT } from "../ai/prompts.js";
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
} from "../themes.js";
import { showModal, toast } from "../ui.js";
import { settingsScreen } from "./settings.js";

export function themesScreen(ctx) {
  const root = el("div", {
    class: "scroll",
  });
  ctx.setTitle("Temas", "Ambiente 4×2 + Neko 4×8");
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
        toast(`Tema "${theme.name}" aplicado`);
      });
      grid.append(chip);
    }
  };
  renderThemes();
  const downloadButton = (label, href, filename) => {
    const btn = el(
      "button",
      {
        class: "btn",
        type: "button",
      },
      icon("download"),
      el("span", {
        text: label,
      }),
    );
    on(btn, "click", () => {
      const link = document.createElement("a");
      link.href = href;
      link.download = filename;
      document.body.append(link);
      link.click();
      link.remove();
      toast(`${label.replace("Baixar ", "")} baixado`);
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
      const text = `${prompt}Quero um tema de [descreva aqui o estilo desejado].`;
      try {
        await navigator.clipboard.writeText(text);
        toast("Prompt copiado");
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
      text: "Crie o seu tema",
    }),
    el("p", {
      text: "Um tema tem duas folhas: o ambiente (4×2, 64 px) e o personagem Neko (4×8, 32 px). Baixe os guias para referência ou copie os prompts para gerar o tema numa IA de imagens — ou conecte uma API OpenRouter e descreva o tema aqui mesmo.",
    }),
  );
  const tilesGuide = el("img", {
    src: GUIDE_TILES,
    alt: "Guia do ambiente",
    style:
      "width:100%;max-width:320px;display:block;margin:12px auto;border-radius:10px;border:1px solid var(--line)",
  });
  const nekoGuide = el("img", {
    src: GUIDE_NEKO,
    alt: "Guia do personagem Neko",
    style:
      "width:100%;max-width:320px;display:block;margin:12px auto;border-radius:10px;border:1px solid var(--line)",
  });
  createCard.append(
    el("h3", {
      class: "small",
      text: "Folha do ambiente (4×2)",
    }),
    tilesGuide,
    el(
      "div",
      {
        class: "btn-row",
        style: "margin-top:8px",
      },
      downloadButton("Baixar guia", GUIDE_TILES, "nekoban-guia-ambiente.png"),
      copyPromptButton("Copiar prompt", TILES_PROMPT),
    ),
    el("h3", {
      class: "small",
      text: "Folha do Neko (4×8)",
      style: "margin-top:18px",
    }),
    nekoGuide,
    el(
      "div",
      {
        class: "btn-row",
        style: "margin-top:8px",
      },
      downloadButton("Baixar guia", GUIDE_NEKO, "nekoban-guia-neko.png"),
      copyPromptButton("Copiar prompt", NEKO_PROMPT),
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
      text: "Gerar com IA",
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
      text: "Meus temas",
    }),
  );
  const mine = getCustomThemes();
  if (!mine.length) {
    mineCard.append(
      el("p", {
        text: "Os temas que você gerar aparecem aqui.",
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
          "aria-label": "Excluir",
        },
        icon("trash"),
      );
      on(deleteBtn, "click", () => {
        saveCustomThemes(getCustomThemes().filter((t) => t.id !== theme.id));
        renderThemes();
        toast("Tema excluído");
      });
      row.append(deleteBtn);
      mineCard.append(row);
    }
  }
  root.append(
    el("div", {
      class: "section-title",
      text: "Temas disponíveis",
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
          text: "A chave é guardada apenas neste dispositivo e é enviada diretamente ao OpenRouter a partir do seu navegador.",
        }),
        input,
      );
      showModal({
        title: "Conectar ao OpenRouter",
        body,
        actions: [
          {
            label: "Cancelar",
            onClick: () => resolve(null),
          },
          {
            label: "Conectar",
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
        placeholder: "Ex.: cavernas de cristal com caixas de madeira e um gato siamés",
      });
      showModal({
        title: "Descreva o tema",
        body: input,
        actions: [
          {
            label: "Cancelar",
            onClick: () => resolve(null),
          },
          {
            label: "Gerar",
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
      toast("Gerando o ambiente com IA…", 6000);
      const tilesRaw = await generateImage(
        `${TILES_PROMPT}${description}

IMPORTANTE: entregue APENAS a spritesheet 4 colunas × 2 linhas, sem texto.`,
        GUIDE_TILES,
        config,
      );
      const tiles = await normalizeTileSheet(tilesRaw);
      toast("Gerando o Neko com IA…", 6000);
      const nekoRaw = await generateImage(
        `${NEKO_PROMPT}${description}

IMPORTANTE: entregue APENAS a folha do personagem 4 colunas × 8 linhas, sem texto.`,
        GUIDE_NEKO,
        config,
      );
      const neko = await normalizeNekoSheet(nekoRaw);
      const name = description.slice(0, 42) || "Tema IA";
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
      toast("Tema criado e aplicado!");
    } catch (err) {
      const message =
        err instanceof OpenRouterError || err instanceof Error
          ? err.message
          : "Falha ao gerar o tema.";
      showModal({
        title: "Não foi possível gerar o tema",
        body: message,
        actions: [
          {
            label: "Fechar",
          },
          {
            label: "Trocar modelo",
            onClick: () => {
              ctx.app.navigate((screenCtx) => settingsScreen(screenCtx), {
                title: "Configurações",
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
      title: "Prompt para gerar o tema",
      body: textarea,
      actions: [
        {
          label: "Fechar",
          primary: true,
        },
      ],
    });
  }
  return {
    el: root,
  };
}
