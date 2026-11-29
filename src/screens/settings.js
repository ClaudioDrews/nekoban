/**
 * Settings: OpenRouter, AI opponent, game options, progress.
 */
import { OpenRouterError, listModels } from "../ai/openrouter.js";
import { el, on } from "../dom.js";
import { icon } from "../icons.js";
import { getProgress, saveProgress } from "../storage.js";
import { showModal, toast } from "../ui.js";

export function settingsScreen(ctx) {
  const root = el("div", {
    class: "scroll",
  });
  ctx.setTitle("Configurações");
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
      text: "Conecte uma chave para gerar temas com IA e jogar contra uma IA remota. A chave fica apenas neste navegador.",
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
      text: "Testar conexão",
    }),
  );
  on(testBtn, "click", async () => {
    if (!ctx.settings.openRouterKey) {
      status.textContent = "Informe uma chave primeiro.";
      return;
    }
    status.textContent = "Testando…";
    testBtn.disabled = true;
    try {
      const models = await listModels({
        apiKey: ctx.settings.openRouterKey,
        referer: location.origin,
        appTitle: "Nekoban",
      });
      status.textContent = `Conectado! ${models.length} modelos disponíveis.`;
    } catch (err) {
      status.textContent = err instanceof OpenRouterError ? err.message : "Falha na conexão.";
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
        text: "Chave da API",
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
        text: "Modelo de texto (IA jogadora)",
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
        text: "Modelo de imagem (geração de temas)",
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
      text: "Adversário de IA",
    }),
  );
  aiCard.append(
    el("p", {
      text: ctx.settings.openRouterKey
        ? "A IA remota usará o modelo de texto acima. Sem chave, o jogo usa o solver local."
        : "Sem chave do OpenRouter, a IA usa o solver A* local (ainda forte, mas previsível).",
    }),
  );
  const skillRow = el("div", {
    class: "row between",
    style: "margin-top:10px",
  });
  skillRow.append(
    el("span", {
      text: "Nível de dificuldade",
    }),
  );
  const skillSelect = el("select", {
    class: "input",
    style: "width:auto;min-width:140px",
  });
  for (const [value, label] of [
    ["1", "Fácil"],
    ["2", "Médio"],
    ["3", "Difícil"],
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
      text: "Jogo",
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
    toggleRow("Som", "soundEnabled", "Efeitos sonoros ao mover e ao vencer"),
    toggleRow("Vibração", "hapticsEnabled", "Retorno tátil ao mover blocos"),
    toggleRow("Grade", "showGrid", "Mostra as linhas da grade no tabuleiro"),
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
        text: "Velocidade da animação",
      }),
      el("div", {
        class: "muted small",
        text: "Quão rápido o boneco e as caixas se movem",
      }),
    ),
  );
  const speedSelect = el("select", {
    class: "input",
    style: "width:auto;min-width:140px",
  });
  for (const [value, label] of [
    ["0.5", "Lenta"],
    ["1", "Normal"],
    ["2", "Rápida"],
    ["3", "Instantânea"],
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
        text: "Sua tela no duelo",
      }),
      el("div", {
        class: "muted small",
        text: "Onde fica o seu tabuleiro na tela dividida",
      }),
    ),
  );
  const sideSelect = el("select", {
    class: "input",
    style: "width:auto;min-width:140px",
  });
  for (const [value, label] of [
    ["top", "Embaixo"],
    ["bottom", "Em cima"],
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
  const progress = getProgress();
  const solvedCount = Object.values(progress).reduce((sum, list) => sum + list.length, 0);
  const progressCard = el(
    "div",
    {
      class: "card",
    },
    el("h2", {
      text: "Progresso",
    }),
    el("p", {
      text: `${solvedCount} fase(s) concluída(s) em ${Object.keys(progress).length} coleção(ões).`,
    }),
  );
  const clearBtn = el(
    "button",
    {
      class: "btn danger",
      type: "button",
    },
    icon("trash"),
    el("span", {
      text: "Limpar progresso",
    }),
  );
  on(clearBtn, "click", () => {
    showModal({
      title: "Limpar progresso?",
      body: "Todas as fases marcadas como concluídas serão desmarcadas. Suas fases e temas não são afetados.",
      actions: [
        {
          label: "Cancelar",
        },
        {
          label: "Limpar",
          danger: true,
          onClick: () => {
            saveProgress({});
            toast("Progresso limpo");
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
      text: "Sobre",
    }),
    el("p", {
      html: "Nekoban para celular em retrato. Fases: <strong>borgar.net</strong>, <strong>sourcecode.se</strong> e <strong>felix-schindler.github.io</strong>. Solver A* com detecção de deadlocks inspirado em <strong>dangarfield/sokoban-solver</strong> (Festival).",
    }),
  );
  root.append(routerCard, aiCard, gameCard, progressCard, aboutCard);
  return {
    el: root,
  };
}
