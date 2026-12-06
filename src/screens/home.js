/**
 * Home screen: theme strip and main menu.
 */
import { t } from "../i18n/index.js";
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
      text: t("home.tagline"),
    }),
  );
  root.append(hero);
  root.append(
    el("div", {
      class: "section-title",
      text: t("common.theme"),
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
        ctx.toast(t("themes.applied", { name: theme.name }));
      });
      strip.append(chip);
    }
  };
  renderStrip();
  root.append(strip);
  root.append(
    el("div", {
      class: "section-title",
      text: t("home.play"),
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
    menuItem("target", t("common.journey"), t("home.journeyDescription"), () => {
      requestJourney();
      ctx.app.navigate((screenCtx) => levelsScreen(screenCtx, "solo"), {
        title: t("common.journey"),
      });
    }),
    menuItem("grid", t("common.levels"), t("home.levelsDescription"), () => {
      ctx.app.navigate((screenCtx) => levelsScreen(screenCtx, "solo"), {
        title: t("common.levels"),
      });
    }),
    menuItem("split", t("common.duel"), t("home.duelDescription"), () => {
      ctx.app.navigate((screenCtx) => levelsScreen(screenCtx, "ai"), {
        title: t("common.duel"),
      });
    }),
    menuItem("pencil", t("common.editor"), t("home.editorDescription"), () => {
      ctx.app.navigate((screenCtx) => editorScreen(screenCtx), {
        title: t("common.myLevels"),
      });
    }),
    menuItem("bulb", t("common.records"), t("home.recordsDescription"), () => {
      ctx.app.navigate((screenCtx) => recordsScreen(screenCtx), {
        title: t("common.records"),
      });
    }),
    menuItem("palette", t("common.themes"), t("home.themesDescription"), () => {
      ctx.app.navigate((screenCtx) => themesScreen(screenCtx), {
        title: t("common.themes"),
      });
    }),
    menuItem("settings", t("common.settings"), t("home.settingsDescription"), () => {
      ctx.app.navigate((screenCtx) => settingsScreen(screenCtx), {
        title: t("common.settings"),
      });
    }),
  );
  const mine = customPack();
  menu.append(
    menuItem(
      "target",
      t("common.myLevels"),
      mine.count
        ? t("home.customLevelCount", { count: mine.count })
        : t("home.emptyCustomLevels"),
      () => {
        ctx.app.navigate((screenCtx) => levelsScreen(screenCtx, "solo", "minhas-fases"), {
          title: t("common.myLevels"),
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
      text: t("common.about"),
    }),
    el("p", {
      html: t("home.credits"),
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
