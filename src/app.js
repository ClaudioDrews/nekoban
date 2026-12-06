/**
 * App shell: top bar, screen stack and navigation.
 */
import { t } from "./i18n/index.js";
import { clear, el, on } from "./dom.js";
import { icon } from "./icons.js";
import { loadSettings, saveSettings } from "./storage.js";
import { toast as showToast } from "./ui.js";

export class App {
  root;
  screenEl;
  topbar;
  titleEl;
  subtitleEl;
  backBtn;
  history = [];
  current;
  currentRoute;
  settings;

  constructor(root) {
    this.root = root;
    this.settings = loadSettings();
    this.titleEl = el("h1");
    this.subtitleEl = el("span", {
      class: "sub",
    });
    this.backBtn = el(
      "button",
      {
        class: "icon-btn",
        type: "button",
        "aria-label": t("common.back"),
      },
      icon("back"),
    );
    on(this.backBtn, "click", () => this.back());
    this.topbar = el(
      "header",
      {
        class: "topbar",
      },
      this.backBtn,
      this.titleEl,
    );
    this.screenEl = el("main", {
      id: "screen",
    });
    this.root.append(this.topbar, this.screenEl);
    this.setTitle("Nekoban");
  }

  get context() {
    return {
      app: this,
      settings: this.settings,
      saveSettings: () => saveSettings(this.settings),
      setTitle: (title, subtitle) => this.setTitle(title, subtitle),
      toast: (message) => this.toast(message),
    };
  }

  setTitle(title, subtitle) {
    clear(this.titleEl);
    this.titleEl.append(document.createTextNode(title));
    if (subtitle) {
      this.titleEl.append(
        el("span", {
          class: "sub",
          text: subtitle,
        }),
      );
    }
    this.subtitleEl = this.titleEl.querySelector(".sub") ?? this.subtitleEl;
  }

  toast(message) {
    showToast(message);
  }

  async navigate(factory, options = {}) {
    if (this.currentRoute && !options.replace) {
      this.history.push(this.currentRoute);
    }
    const route = {
      factory,
      title: options.title ?? "",
      subtitle: options.subtitle,
      showBack: this.history.length > 0,
    };
    await this.mount(route);
  }

  async replace(factory, options = {}) {
    const route = {
      factory,
      title: options.title ?? "",
      subtitle: options.subtitle,
      showBack: this.history.length > 0,
    };
    await this.mount(route);
  }

  back() {
    const route = this.history.pop();
    if (route) {
      this.mount(route, true);
    }
  }

  get canGoBack() {
    return this.history.length > 0;
  }

  async mount(route, isBack = false) {
    this.current?.destroy?.();
    this.current = undefined;
    clear(this.screenEl);
    this.setTitle(route.title, route.subtitle);
    this.backBtn.style.display = this.history.length > 0 || isBack ? "" : "none";
    try {
      const screen = await route.factory(this.context);
      this.current = screen;
      this.currentRoute = route;
      this.screenEl.append(screen.el);
    } catch (err) {
      const message = err instanceof Error ? err.message : t("app.openError");
      this.screenEl.append(
        el(
          "div",
          {
            class: "scroll",
          },
          el(
            "div",
            {
              class: "card",
            },
            el("h2", {
              text: t("app.errorTitle"),
            }),
            el("p", {
              text: message,
            }),
          ),
        ),
      );
    }
  }
}
