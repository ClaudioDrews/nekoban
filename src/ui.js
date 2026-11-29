/**
 * Modal dialogs and toasts.
 */
import { el, on } from "./dom.js";
import { icon } from "./icons.js";

export function showModal(options) {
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
  const close = () => {
    overlay.remove();
    document.removeEventListener("keydown", onKey);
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
    }
    modal.append(row);
  }
  const closeBtn = el(
    "button",
    {
      class: "icon-btn",
      type: "button",
      "aria-label": "Fechar",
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
  const onKey = (event) => {
    if (event.key === "Escape" && options.dismissible !== false) {
      close();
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
