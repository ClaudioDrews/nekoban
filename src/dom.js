/**
 * Tiny DOM helpers.
 */
export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) {
    if (value != null && value !== false) {
      if (name === "class") {
        node.className = String(value);
      } else if (name === "text") {
        node.textContent = String(value);
      } else if (name === "html") {
        node.innerHTML = String(value);
      } else if (name.startsWith("data-") || name.startsWith("aria-")) {
        node.setAttribute(name, String(value));
      } else if (value === true) {
        node.setAttribute(name, "");
      } else {
        node.setAttribute(name, String(value));
      }
    }
  }
  for (const child of children) {
    if (child != null && child !== false) {
      node.append(typeof child == "string" || typeof child == "number" ? String(child) : child);
    }
  }
  return node;
}

export function clear(node) {
  while (node.firstChild) {
    node.removeChild(node.firstChild);
  }
}

export function on(target, type, handler, options) {
  target.addEventListener(type, handler, options);
}
