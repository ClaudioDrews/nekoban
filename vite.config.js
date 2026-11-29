import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  build: {
    outDir: "docs",
    // Keep the sprite sheets inline (data: URLs), as in the original build.
    assetsInlineLimit: 100_000_000,
  },
  worker: { format: "es" },
});
