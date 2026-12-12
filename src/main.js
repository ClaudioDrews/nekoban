/**
 * Entry point: mounts the app shell and opens the home screen.
 */
import { locale, t } from "./i18n/index.js";
import "./input-mode.js"; // start tracking touch vs. keyboard and mouse from the first input
import "./styles.css";
import { App } from "./app.js";
import { homeScreen } from "./screens/home.js";
import { showSplash } from "./screens/splash.js";
import { onStorageDegraded } from "./storage.js";
import { toast } from "./ui.js";
import { applyPalette, inGameVibes } from "./vibes.js";

// Opened from Omarchy's Game Vibes: follow the desktop's colours.
applyPalette();

document.documentElement.lang = locale;
document.querySelector('meta[name="description"]')?.setAttribute("content", t("meta.description"));

// The web app's manifest, for installing the web version. A page opened by
// Game Vibes is served from the game's own folder, which has none.
if (!inGameVibes && (location.protocol === "https:" || location.protocol === "http:")) {
  const manifest = document.createElement("link");
  manifest.rel = "manifest";
  manifest.href = "./manifest.webmanifest";
  document.head.append(manifest);
}

const appRoot = document.getElementById("app");

if (!appRoot) {
  throw new Error(t("app.missingRoot"));
}

document.getElementById("offline-launch")?.remove();
const app = new App(appRoot);

// Tell the player once when saving stops working, instead of losing progress
// silently on the next reload.
onStorageDegraded(() => {
  toast(t("storage.degraded"), 8000);
});

const updateAppHeight = () => {
  document.documentElement.style.setProperty("--app-height", `${window.innerHeight}px`);
};

updateAppHeight();
window.addEventListener("resize", updateAppHeight);
window.addEventListener("orientationchange", () => setTimeout(updateAppHeight, 250));

document.addEventListener(
  "gesturestart",
  (event) => {
    event.preventDefault();
  },
  {
    passive: false,
  },
);

app.replace((ctx) => homeScreen(ctx), {
  title: "Nekoban",
});

// In Game Vibes, the level in progress opens where the player left it, under
// the opening screen.
if (inGameVibes) {
  import("./screens/game.js").then((mod) => mod.resumeVibesGame(app));
}

if (app.settings.showSplash) {
  showSplash({
    settings: app.settings,
  });
}
