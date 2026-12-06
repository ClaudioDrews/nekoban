import { defineConfig } from "vite";
import en from "./src/i18n/en.json" with { type: "json" };

export default defineConfig({
  base: "./",
  plugins: [
    {
      name: "nekoban-page-description",
      transformIndexHtml(html, { bundle }) {
        const description = en["meta.description"]
          .replaceAll("&", "&amp;")
          .replaceAll('"', "&quot;")
          .replaceAll("<", "&lt;");
        const page = html.replace("%NEKOBAN_DESCRIPTION%", () => description);
        return bundle
          ? page.replace('href="./docs/nekoban-offline.html"', 'href="./nekoban-offline.html"')
          : page;
      },
    },
  ],
  build: {
    outDir: "docs",
    // Keep the sprite sheets inline (data: URLs), as in the original build.
    assetsInlineLimit: 100_000_000,
  },
  worker: { format: "es" },
});
