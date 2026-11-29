/**
 * Home screen: theme strip and main menu.
 */
import { clear, el, on } from "../dom.js";
import { icon } from "../icons.js";
import { customPack } from "../levels/packs.js";
import { requestJourney } from "../levels/sequence.js";
import { editorScreen } from "./editor.js";
import { levelsScreen } from "./levels.js";
import { recordsScreen } from "./records.js";
import { settingsScreen } from "./settings.js";
import { themesScreen } from "./themes.js";
import { allThemes, drawThemePreview, getTheme, loadThemeImage, preloadTheme } from "../themes.js";

export function homeScreen(ctx) {
  const root = el("div", {
    class: "scroll",
  });
  ctx.setTitle("Nekoban");
  const hero = el(
    "div",
    {
      class: "hero",
    },
    el("div", {
      class: "logo",
      text: "NEKOBAN",
    }),
    el("div", {
      class: "tag",
      text: "Empurre as caixas. Não há como puxar.",
    }),
  );
  root.append(hero);
  root.append(
    el("div", {
      class: "section-title",
      text: "Tema",
    }),
  );
  const strip = el("div", {
    class: "theme-strip",
  });
  const renderStrip = () => {
    clear(strip);
    for (const theme of allThemes()) {
      const chip = el("button", {
        class: `theme-chip${theme.id === ctx.settings.themeId ? " selected" : ""}`,
        type: "button",
      });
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
        renderStrip();
        ctx.toast(`Tema "${theme.name}" aplicado`);
      });
      strip.append(chip);
    }
  };
  renderStrip();
  root.append(strip);
  root.append(
    el("div", {
      class: "section-title",
      text: "Jogar",
    }),
  );
  const menu = el("div", {
    class: "menu-grid",
  });
  const menuItem = (iconName, title, subtitle, onClick) => {
    const btn = el("button", {
      class: "menu-item",
      type: "button",
    });
    btn.append(
      icon(iconName),
      el("strong", {
        text: title,
      }),
      el("small", {
        text: subtitle,
      }),
    );
    on(btn, "click", onClick);
    return btn;
  };
  menu.append(
    menuItem("target", "Jornada", "Do mais fácil ao mais difícil, direto ao jogo", () => {
      requestJourney();
      ctx.app.navigate((screenCtx) => levelsScreen(screenCtx, "solo"), {
        title: "Jornada",
      });
    }),
    menuItem("grid", "Fases", "Mais de 44 mil fases agrupadas por coleção", () => {
      ctx.app.navigate((screenCtx) => levelsScreen(screenCtx, "solo"), {
        title: "Fases",
      });
    }),
    menuItem("split", "Duelo com IA", "Tela dividida: você contra a máquina", () => {
      ctx.app.navigate((screenCtx) => levelsScreen(screenCtx, "ai"), {
        title: "Duelo com IA",
      });
    }),
    menuItem("pencil", "Editor de fases", "Crie e edite os seus puzzles em ASCII", () => {
      ctx.app.navigate((screenCtx) => editorScreen(screenCtx), {
        title: "Minhas fases",
      });
    }),
    menuItem("bulb", "Recordes", "Seu histórico e os melhores tempos", () => {
      ctx.app.navigate((screenCtx) => recordsScreen(screenCtx), {
        title: "Recordes",
      });
    }),
    menuItem("palette", "Temas", "Spritesheets prontos ou gerados por IA", () => {
      ctx.app.navigate((screenCtx) => themesScreen(screenCtx), {
        title: "Temas",
      });
    }),
    menuItem("settings", "Configurações", "API OpenRouter, som e preferências", () => {
      ctx.app.navigate((screenCtx) => settingsScreen(screenCtx), {
        title: "Configurações",
      });
    }),
  );
  const mine = customPack();
  menu.append(
    menuItem(
      "target",
      "Minhas fases",
      mine.count
        ? `${mine.count} fase${mine.count === 1 ? "" : "s"} criada${mine.count === 1 ? "" : "s"}`
        : "Nenhuma fase ainda — crie a primeira",
      () => {
        ctx.app.navigate((screenCtx) => levelsScreen(screenCtx, "solo", "minhas-fases"), {
          title: "Minhas fases",
        });
      },
    ),
  );
  root.append(menu);
  const about = el(
    "div",
    {
      class: "card",
      style: "margin-top:14px",
    },
    el("h2", {
      text: "Sobre",
    }),
    el("p", {
      html: "Fases de <strong>borgar.net</strong>, <strong>sourcecode.se</strong> e <strong>felix-schindler.github.io</strong>. Solver A* inspirado no <strong>dangarfield/sokoban-solver</strong>. O personagem é o <strong>Neko</strong>, um gato com 24 poses. Cada tema traz o ambiente (4×2) e o gato (4×8) — gere o seu com IA via OpenRouter.",
    }),
  );
  root.append(about);
  const theme = getTheme(ctx.settings.themeId);
  preloadTheme(theme);
  loadThemeImage(theme).catch(() => {});
  return {
    el: root,
  };
}
