/**
 * Modal dialogs and toasts.
 */
import { t } from "./i18n/index.js";
import { el, on } from "./dom.js";
import { icon } from "./icons.js";

export function showModal(options) {
  const previousFocus = options.keyboardActions ? document.activeElement : null;
  const overlay = el("div", {
    class: "overlay",
  });
  const modal = el("div", {
    class: "modal",
  });
  modal.append(
    el("h2", {
      text: options.title,
    }),
  );
  if (options.body) {
    if (typeof options.body == "string") {
      modal.append(
        el("p", {
          text: options.body,
        }),
      );
    } else {
      modal.append(options.body);
    }
  }
  let closed = false;
  const close = () => {
    if (closed) {
      return;
    }
    closed = true;
    const restoreFocus = previousFocus?.isConnected && modal.contains(document.activeElement);
    overlay.remove();
    document.removeEventListener("keydown", onKey);
    if (restoreFocus) {
      previousFocus.focus();
    }
    options.onClose?.();
  };
  const actionButtons = [];
  if (options.actions?.length) {
    const row = el("div", {
      class: "btn-row",
    });
    for (const action of options.actions) {
      const btn = el("button", {
        class: `btn${action.primary ? " primary" : ""}${action.danger ? " danger" : ""}`,
        type: "button",
        text: action.label,
      });
      on(btn, "click", () => {
        if (action.onClick?.call(action) !== false) {
          close();
        }
      });
      row.append(btn);
      actionButtons.push(btn);
    }
    modal.append(row);
  }
  const closeBtn = el(
    "button",
    {
      class: "icon-btn",
      type: "button",
      "aria-label": t("common.close"),
    },
    icon("close"),
  );
  on(closeBtn, "click", close);
  modal.append(
    el(
      "div",
      {
        class: "row",
        style: "justify-content:flex-end;margin-top:10px",
      },
      closeBtn,
    ),
  );
  overlay.append(modal);
  document.body.append(overlay);
  if (options.keyboardActions && actionButtons.length) {
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-label", options.title);
    const tabStops = [...actionButtons, closeBtn];
    on(modal, "keydown", (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey) {
        return;
      }
      const step = event.key === "Tab" ? (event.shiftKey ? -1 : 1) : {
        ArrowUp: -1,
        ArrowLeft: -1,
        ArrowDown: 1,
        ArrowRight: 1,
      }[event.key];
      if (!step) {
        return;
      }
      const buttons = event.key === "Tab" ? tabStops : actionButtons;
      const current = buttons.indexOf(document.activeElement);
      const next = current === -1
        ? (step < 0 ? buttons.length - 1 : 0)
        : (current + step + buttons.length) % buttons.length;
      event.preventDefault();
      event.stopPropagation();
      buttons[next].focus();
    });
    const primaryIndex = options.actions.findIndex((action) => action.primary);
    (actionButtons[primaryIndex] ?? actionButtons[0]).focus();
  }
  const onKey = (event) => {
    if (event.key === "Escape") {
      // Mark Escape as handled so the app does not also treat it as "go back".
      event.preventDefault();
      if (options.dismissible !== false) {
        close();
      }
    }
  };
  document.addEventListener("keydown", onKey);
  if (options.dismissible !== false) {
    on(overlay, "click", (event) => {
      if (event.target === overlay) {
        close();
      }
    });
  }
  return close;
}

let toastTimer = 0;

export function toast(message, duration = 2200) {
  const existing = document.querySelector(".toast");
  if (existing) {
    existing.remove();
  }
  const node = el("div", {
    class: "toast",
    text: message,
  });
  document.body.append(node);
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => node.remove(), duration);
}
