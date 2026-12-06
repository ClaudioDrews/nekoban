/**
 * Modal dialogs and toasts.
 */
import { t } from "./i18n/index.js";
import { el, on } from "./dom.js";
import { icon } from "./icons.js";

// Open dialogs, oldest first. Only the top one answers the keyboard.
const openModals = [];

const TABBABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const tabbablesIn = (modal) =>
  [...modal.querySelectorAll(TABBABLE)].filter((node) => node.getClientRects().length > 0);

const isTextField = (node) =>
  node instanceof HTMLElement &&
  (node.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(node.tagName));

export function showModal(options) {
  const previousFocus = document.activeElement;
  const overlay = el("div", {
    class: "overlay",
  });
  const modal = el("div", {
    class: "modal",
    // Focusable from code only, so a dialog with no control can still hold
    // the focus.
    tabindex: "-1",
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
  const actionButtons = [];
  let closed = false;
  let onKey = null;
  const handle = {
    modal,
  };
  const close = () => {
    if (closed) {
      return;
    }
    closed = true;
    const active = document.activeElement;
    const restoreFocus =
      previousFocus?.isConnected && (modal.contains(active) || active === document.body);
    overlay.remove();
    if (onKey) {
      document.removeEventListener("keydown", onKey);
    }
    const index = openModals.indexOf(handle);
    if (index >= 0) {
      openModals.splice(index, 1);
    }
    if (restoreFocus) {
      previousFocus.focus();
    }
    options.onClose?.();
  };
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
  // Every dialog is a real dialog: it takes the focus when it opens, keeps Tab
  // inside while it is open, and gives the focus back when it closes. Enter and
  // Space are left alone: they reach whichever control holds the focus.
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");
  modal.setAttribute("aria-label", options.title);
  openModals.push(handle);
  onKey = (event) => {
    if (openModals[openModals.length - 1] !== handle) {
      return; // a newer dialog is on top
    }
    if (event.altKey || event.ctrlKey || event.metaKey) {
      return;
    }
    if (event.key === "Escape") {
      // Mark Escape as handled so the app does not also treat it as "go back".
      event.preventDefault();
      if (options.dismissible !== false) {
        close();
      }
      return;
    }
    const active = document.activeElement;
    if (event.key === "Tab") {
      const stops = tabbablesIn(modal);
      if (!stops.length) {
        event.preventDefault();
        modal.focus();
        return;
      }
      const current = stops.indexOf(active);
      const step = event.shiftKey ? -1 : 1;
      const next =
        current === -1
          ? step < 0
            ? stops.length - 1
            : 0
          : (current + step + stops.length) % stops.length;
      event.preventDefault();
      event.stopPropagation();
      stops[next].focus();
      return;
    }
    // Dialogs meant to be answered with the keyboard also move between their
    // actions with the arrows; a text field keeps its own arrow keys.
    if (!options.keyboardActions || !actionButtons.length || isTextField(event.target)) {
      return;
    }
    const step = {
      ArrowUp: -1,
      ArrowLeft: -1,
      ArrowDown: 1,
      ArrowRight: 1,
    }[event.key];
    if (!step) {
      return;
    }
    const current = actionButtons.indexOf(active);
    const next =
      current === -1
        ? step < 0
          ? actionButtons.length - 1
          : 0
        : (current + step + actionButtons.length) % actionButtons.length;
    event.preventDefault();
    event.stopPropagation();
    actionButtons[next].focus();
  };
  document.addEventListener("keydown", onKey);
  if (options.dismissible !== false) {
    on(overlay, "click", (event) => {
      if (event.target === overlay) {
        close();
      }
    });
  }
  // Focus goes to the primary action when the dialog is meant to be answered
  // with the keyboard, otherwise to the first control (a text field when there
  // is one, so typing works right away).
  if (options.keyboardActions && actionButtons.length) {
    const primaryIndex = options.actions.findIndex((action) => action.primary);
    (actionButtons[primaryIndex] ?? actionButtons[0]).focus();
  } else {
    const stops = tabbablesIn(modal);
    (stops.find((node) => isTextField(node)) ?? stops[0] ?? modal).focus();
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
