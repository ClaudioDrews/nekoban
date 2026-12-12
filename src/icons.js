/**
 * Inline SVG icons (24×24 paths).
 */
export function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("icon");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", ICON_PATHS[name] ?? ICON_PATHS.dot);
  path.setAttribute("fill", "currentColor");
  svg.append(path);
  return svg;
}

const ICON_PATHS = {
  dot: "M12 2a10 10 0 100 20 10 10 0 000-20z",
  back: "M15.5 4.5 8 12l7.5 7.5 1.4-1.4L10.8 12l6.1-6.1z",
  undo: "M12.5 8H8V5.5L3.5 11l4.5 5.5V13h4.5a4 4 0 010 8H8v2h4.5a6 6 0 000-12z",
  redo: "M11.5 8H16V5.5L20.5 11 16 16.5V13h-4.5a4 4 0 000 8H16v2h-4.5a6 6 0 000-12z",
  reset: "M12 5V2L7 6l5 4V7a5 5 0 11-5 5H5a7 7 0 107-7z",
  bulb: "M9 21h6v-2H9v2zm3-19a7 7 0 00-4 12.7V17h8v-2.3A7 7 0 0012 2zm0 4a3 3 0 011 5.8V13h-2V7.8A3 3 0 0112 6z",
  play: "M8 5v14l11-7z",
  pause: "M6 5h4v14H6zm8 0h4v14h-4z",
  next: "M8 5l8 7-8 7z",
  prev: "M16 5l-8 7 8 7z",
  home: "M12 3 2 12h3v9h6v-6h2v6h6v-9h3z",
  grid: "M3 3h8v8H3zm10 0h8v8h-8zM3 13h8v8H3zm10 0h8v8h-8z",
  pencil:
    "M3 17.3V21h3.8L17.8 10 14 6.2zM20.7 7.1a1 1 0 000-1.4l-2.4-2.4a1 1 0 00-1.4 0L15 5.1 18.9 9z",
  palette:
    "M12 3a9 9 0 000 18c.8 0 1.5-.7 1.5-1.5 0-.4-.1-.7-.3-1-.2-.3-.3-.6-.3-1 0-.8.7-1.5 1.5-1.5H16a5 5 0 005-5c0-4.4-4-8-9-8zm-5.5 9a1.5 1.5 0 110-3 1.5 1.5 0 010 3zm3-4a1.5 1.5 0 110-3 1.5 1.5 0 010 3zm5 0a1.5 1.5 0 110-3 1.5 1.5 0 010 3zm3 4a1.5 1.5 0 110-3 1.5 1.5 0 010 3z",
  settings:
    "M19.4 13a7.8 7.8 0 000-2l2.1-1.6-2-3.5-2.5 1a7.6 7.6 0 00-1.7-1L15 3.3h-4L10.4 6a7.6 7.6 0 00-1.7 1l-2.5-1-2 3.5L6.3 11a7.8 7.8 0 000 2l-2.1 1.6 2 3.5 2.5-1c.5.4 1.1.8 1.7 1l.6 2.7h4l.6-2.7c.6-.2 1.2-.6 1.7-1l2.5 1 2-3.5zM13 15a3 3 0 110-6 3 3 0 010 6z",
  copy: "M16 1H4a2 2 0 00-2 2v14h2V3h12zm3 4H8a2 2 0 00-2 2v14a2 2 0 002 2h11a2 2 0 002-2V7a2 2 0 00-2-2zm0 16H8V7h11z",
  download: "M11 3h2v8h4l-5 6-5-6h4zM4 19h16v2H4z",
  plus: "M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z",
  trash: "M9 3h6l1 2h4v2H4V5h4zm-3 6h12l-1 12H7z",
  save: "M17 3H5a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2V7zm-5 16a3 3 0 110-6 3 3 0 010 6zm3-10H5V5h10z",
  search:
    "M15.5 14h-.8l-.3-.3a6.5 6.5 0 10-.7.7l.3.3v.8l5 5 1.5-1.5zm-6 0a4.5 4.5 0 110-9 4.5 4.5 0 010 9z",
  close:
    "M18.3 5.7 12 12l6.3 6.3-1.4 1.4L10.6 13.4 4.3 19.7 2.9 18.3 9.2 12 2.9 5.7l1.4-1.4L10.6 10.6l6.3-6.3z",
  sparkle:
    "M12 2l1.8 5.2L19 9l-5.2 1.8L12 16l-1.8-5.2L5 9l5.2-1.8zm6.5 10.5.9 2.6 2.6.9-2.6.9-.9 2.6-.9-2.6-2.6-.9 2.6-.9zM5.5 13l.8 2.2 2.2.8-2.2.8L5.5 19l-.8-2.2L2.5 16l2.2-.8z",
  robot:
    "M12 2a2 2 0 012 2v1h4a3 3 0 013 3v7a3 3 0 01-3 3H6a3 3 0 01-3-3V8a3 3 0 013-3h4V4a2 2 0 012-2zM8.5 10a1.5 1.5 0 100 3 1.5 1.5 0 000-3zm7 0a1.5 1.5 0 100 3 1.5 1.5 0 000-3z",
  check: "M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z",
  info: "M12 2a10 10 0 100 20 10 10 0 000-20zm1 15h-2v-6h2zm0-8h-2V7h2z",
  volume: "M4 9v6h4l5 4V5L8 9zm12.5 3a4 4 0 00-2.5-3.7v7.4a4 4 0 002.5-3.7z",
  target:
    "M12 2a10 10 0 100 20 10 10 0 000-20zm0 4a6 6 0 110 12 6 6 0 010-12zm0 4a2 2 0 100 4 2 2 0 000-4z",
  flag: "M5 2h2v20H5zm3 2h12l-3 4.5 3 4.5H8z",
  folder: "M2 5a2 2 0 012-2h6l2 2h8a2 2 0 012 2v11a2 2 0 01-2 2H4a2 2 0 01-2-2zm2 4v9h16V9z",
  trophy:
    "M7 2h10v2h4v3a5 5 0 01-4.6 5A5 5 0 0113 14.9V18h3v4H8v-4h3v-3.1A5 5 0 017.6 12 5 5 0 013 7V4h4zM5 6v1a3 3 0 002 2.8V6zm14 0h-2v3.8A3 3 0 0019 7z",
  split: "M3 3h18v18H3zm1 1v7h16V4zm0 8v7h16v-7z",
  up: "M12 3.5 20 12h-4.5v8.5h-7V12H4z",
  down: "M12 20.5 4 12h4.5V3.5h7V12H20z",
  left: "M3.5 12 12 4v4.5h8.5v7H12V20z",
  right: "M20.5 12 12 20v-4.5H3.5v-7H12V4z",
  arrowUp: "M12 3.5 20 12h-4.5v8.5h-7V12H4z",
};
