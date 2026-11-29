/**
 * Entry point: mounts the app shell and opens the home screen.
 */
import "./styles.css";
import { App } from "./app.js";
import { homeScreen } from "./screens/home.js";

const appRoot = document.getElementById("app");

if (!appRoot) {
  throw new Error("Elemento #app não encontrado");
}

const app = new App(appRoot);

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
