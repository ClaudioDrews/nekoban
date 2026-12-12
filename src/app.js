/**
 * App shell: top bar, screen stack and navigation.
 */
import { t } from "./i18n/index.js";
import { clear, el, on } from "./dom.js";
import { icon } from "./icons.js";
import { loadSettings, saveSettings } from "./storage.js";
import { showModal, toast as showToast } from "./ui.js";
import { inGameVibes, leaveToGameVibes } from "./vibes.js";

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
      // Focusable from code only, so a new screen can take focus away from
      // the button that opened it without adding a Tab stop.
      tabindex: "-1",
    });
    this.root.append(this.topbar, this.screenEl);
    this.setTitle("Nekoban");
    on(window, "keydown", (event) => this.onKeyDown(event));
  }

  /**
   * Keyboard handling shared by every screen:
   * - Escape: the screen's own action (for example, pause), otherwise go back;
   * - ?: the keyboard shortcuts;
   * - arrow keys: move focus to the nearest control in that direction,
   *   unless the screen uses the arrows itself (the game).
   */
  onKeyDown(event) {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    if (document.querySelector(".overlay")) {
      return;
    }
    const target = event.target;
    const typing =
      target instanceof HTMLElement &&
      (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
    if (event.key === "Escape") {
      if (typing) {
        target.blur();
        event.preventDefault();
        return;
      }
      if (this.current?.onEscape?.()) {
        event.preventDefault();
        return;
      }
      if (this.canGoBack) {
        event.preventDefault();
        this.back();
      } else if (leaveToGameVibes()) {
        // The home screen is the root: Escape goes back to the Game Vibes list.
        event.preventDefault();
      }
      return;
    }
    if (typing) {
      return;
    }
    if (inGameVibes && (event.key === "m" || event.key === "M")) {
      // Game Vibes games mute with M.
      event.preventDefault();
      this.settings.soundEnabled = !this.settings.soundEnabled;
      saveSettings(this.settings);
      this.toast(this.settings.soundEnabled ? t("vibes.soundOn") : t("vibes.soundOff"));
      return;
    }
    if (event.key === "?") {
      event.preventDefault();
      this.showShortcuts();
      return;
    }
    const step = {
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
    }[event.key];
    if (step && !this.current?.usesArrowKeys && this.moveFocus(step[0], step[1])) {
      event.preventDefault();
    }
  }

  /** Focusable controls of the current screen, in document order. */
  focusables() {
    return [
      ...this.screenEl.querySelectorAll(
        'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"]), input:not([type="hidden"]), select, textarea',
      ),
    ];
  }

  /** Spatial navigation: focus the nearest visible control in direction (dx, dy). */
  moveFocus(dx, dy) {
    const selector =
      'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"]), input:not([type="hidden"]), select, textarea';
    const controls = [...this.root.querySelectorAll(selector)].filter((node) => {
      const rect = node.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && getComputedStyle(node).visibility !== "hidden";
    });
    if (!controls.length) {
      return false;
    }
    const active = document.activeElement;
    if (!controls.includes(active)) {
      // Nothing focused yet: start from the first control of the screen.
      const first = controls.find((node) => this.screenEl.contains(node)) ?? controls[0];
      first.focus();
      return true;
    }
    const from = active.getBoundingClientRect();
    const fromX = from.left + from.width / 2;
    const fromY = from.top + from.height / 2;
    let best = null;
    let bestScore = Infinity;
    for (const node of controls) {
      if (node === active) {
        continue;
      }
      const rect = node.getBoundingClientRect();
      // Distance along the direction, measured edge to edge so that wide and
      // narrow controls in the same row or column compare fairly.
      const along =
        dx > 0 ? rect.left - from.right : dx < 0 ? from.left - rect.right : dy > 0 ? rect.top - from.bottom : from.top - rect.bottom;
      if (along < -4) {
        continue;
      }
      // Offset across the direction: zero when the two overlap.
      const across = dx
        ? Math.max(0, rect.top - from.bottom, from.top - rect.bottom)
        : Math.max(0, rect.left - from.right, from.left - rect.right);
      const centerAcross = dx
        ? Math.abs(rect.top + rect.height / 2 - fromY)
        : Math.abs(rect.left + rect.width / 2 - fromX);
      const score = Math.max(0, along) + across * 3 + centerAcross * 0.1;
      if (score < bestScore) {
        bestScore = score;
        best = node;
      }
    }
    if (!best) {
      return false;
    }
    best.focus();
    best.scrollIntoView({ block: "nearest", inline: "nearest" });
    return true;
  }

  showShortcuts() {
    const rows = [
      ...(this.current?.shortcuts ?? []),
      ["Tab / Shift+Tab", t("shortcuts.nextControl")],
      [t("shortcuts.arrowKeys"), t("shortcuts.moveFocus")],
      ["Enter / Space", t("shortcuts.activate")],
      ["Esc", t("shortcuts.back")],
      ...(inGameVibes ? [["M", t("vibes.mute")]] : []),
      ["?", t("shortcuts.help")],
    ];
    const own = this.current?.shortcuts ?? [];
    // Drop general rows that the screen overrides: in the game the arrow keys
    // move Neko instead of the focus, and Escape pauses instead of going back.
    const dropped = new Set();
    if (this.current?.usesArrowKeys) {
      dropped.add(t("shortcuts.moveFocus"));
    }
    if (own.some(([keys]) => String(keys).split(" / ").includes("Esc"))) {
      dropped.add(t("shortcuts.back"));
    }
    for (let i = rows.length - 1; i >= own.length; i--) {
      if (dropped.has(rows[i][1])) {
        rows.splice(i, 1);
      }
    }
    const table = el("table", {
      class: "shortcuts",
    });
    for (const [keys, action] of rows) {
      table.append(
        el(
          "tr",
          {},
          el(
            "th",
            {
              scope: "row",
            },
            ...String(keys)
              .split(" / ")
              .flatMap((key, i) => [i ? " / " : null, el("kbd", { text: key })]),
          ),
          el("td", {
            text: action,
          }),
        ),
      );
    }
    showModal({
      title: t("shortcuts.title"),
      body: table,
      actions: [
        {
          label: t("common.close"),
          primary: true,
        },
      ],
      keyboardActions: true,
      onClose: () => this.current?.onResume?.(),
    });
    this.current?.onPause?.();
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

  /**
   * Mounts one screen at a time. A second navigation made while a screen is
   * still loading waits for it, so two screens are never mounted together and
   * the first one always gets destroyed.
   */
  enqueue(route, isBack = false) {
    // A mount that failed must not take the navigations queued behind it down too.
    const run = (this.pending ?? Promise.resolve())
      .catch(() => {})
      .then(() => this.mount(route, isBack));
    this.pending = run;
    run
      .finally(() => {
        if (this.pending === run) {
          this.pending = null;
        }
      })
      .catch(() => {});
    return run;
  }

  /** Resolves once the screen being mounted is on screen. */
  get mounted() {
    return this.pending ?? Promise.resolve();
  }

  navigate(factory, options = {}) {
    // While a screen is still loading, the current route is the one already
    // on its way out: pushing it again would duplicate the history entry. A
    // screen that has to navigate from its own mount (the Journey opening a
    // level) waits for `app.mounted` first, so that the screen it replaces is
    // the one that gets pushed.
    if (this.currentRoute && !options.replace && !this.pending) {
      // Remember which control was focused, to restore it on the way back.
      this.currentRoute.focusIndex = this.focusables().indexOf(document.activeElement);
      this.history.push(this.currentRoute);
    }
    const route = {
      factory,
      title: options.title ?? "",
      subtitle: options.subtitle,
      showBack: this.history.length > 0,
    };
    return this.enqueue(route);
  }

  replace(factory, options = {}) {
    const route = {
      factory,
      title: options.title ?? "",
      subtitle: options.subtitle,
      showBack: this.history.length > 0,
    };
    return this.enqueue(route);
  }

  back() {
    const route = this.history.pop();
    if (route) {
      this.enqueue(route, true);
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
    this.backBtn.style.display = this.history.length > 0 ? "" : "none";
    try {
      const screen = await route.factory(this.context);
      this.current = screen;
      this.currentRoute = route;
      this.screenEl.append(screen.el);
      // The button that opened this screen is gone: move focus to the new
      // screen, so Tab and the arrow keys continue from here.
      const active = document.activeElement;
      // Leave focus alone only if the new screen already put it somewhere inside itself.
      if (!(active && active !== this.screenEl && this.screenEl.contains(active))) {
        const previous = isBack && route.focusIndex >= 0 ? this.focusables()[route.focusIndex] : null;
        if (previous) {
          previous.focus({ preventScroll: true });
          previous.scrollIntoView({ block: "nearest" });
        } else {
          this.screenEl.focus({ preventScroll: true });
        }
      }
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
