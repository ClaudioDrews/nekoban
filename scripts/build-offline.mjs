// Builds docs/nekoban-offline.html: one self-contained HTML file that opens
// straight from disk (file://), with the app, the styles, the solver worker
// and the whole level catalog inlined.
//
//   node scripts/build-offline.mjs      (run after `vite build`, or via `npm run build`)
import { build } from "vite";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tmp = path.join(root, "node_modules", ".nekoban-offline");
const outFile = path.join(root, "docs", "nekoban-offline.html");
const catalogFile = path.join(root, "public", "catalog", "catalog-v2.compact.json.gz");

// 1. The solver worker as a classic script; the app starts it from a Blob URL
//    (module workers cannot be loaded from file://).
await build({
  root,
  configFile: false,
  logLevel: "warn",
  build: {
    outDir: path.join(tmp, "worker"),
    emptyOutDir: true,
    lib: {
      entry: path.join(root, "src", "solver", "worker.js"),
      formats: ["iife"],
      name: "NekobanSolverWorker",
      fileName: () => "worker.js",
    },
  },
});

// 2. The app in a single chunk (no lazy-loaded files).
await build({
  root,
  logLevel: "warn",
  build: {
    outDir: path.join(tmp, "app"),
    emptyOutDir: true,
    modulePreload: false,
    cssCodeSplit: false,
    rollupOptions: { output: { codeSplitting: false } },
  },
});

// 3. Inline everything into the HTML.
const appDir = path.join(tmp, "app");
let html = await fs.readFile(path.join(appDir, "index.html"), "utf8");
const read = (rel) => fs.readFile(path.join(appDir, rel), "utf8");
const safeScript = (js) => js.replace(/<\/script/gi, "<\\/script").replace(/<!--/g, "<\\!--");

const cssLink = /<link rel="stylesheet"[^>]*href="\.\/([^"]+)"[^>]*>/.exec(html);
if (cssLink) {
  const css = await read(cssLink[1]);
  html = html.replace(cssLink[0], () => `<style>\n${css}</style>`);
}

const appScript = /<script type="module" crossorigin src="\.\/([^"]+)"><\/script>/.exec(html);
if (!appScript) throw new Error("app script not found in the built index.html");
const appJs = await read(appScript[1]);
if (/\bimport\(/.test(appJs)) console.warn("warning: the offline bundle still contains dynamic import()");
html = html.replace(appScript[0], "");

const workerJs = await fs.readFile(path.join(tmp, "worker", "worker.js"), "utf8");
const catalogB64 = (await fs.readFile(catalogFile)).toString("base64");

const globals =
  `<script>window.__NEKOBAN_CATALOG_GZ__=${JSON.stringify(catalogB64)};</script>\n` +
  `<script>window.__SOKOBAN_WORKER_SOURCE__=${safeScript(JSON.stringify(workerJs))};</script>\n`;
html = html.replace("</head>", () => `${globals}</head>`);
html = html.replace("</body>", () => `<script type="module">\n${safeScript(appJs)}\n</script>\n</body>`);

await fs.mkdir(path.dirname(outFile), { recursive: true });
await fs.writeFile(outFile, html);
const mb = (Buffer.byteLength(html) / 1024 / 1024).toFixed(1);
console.log(`docs/nekoban-offline.html (${mb} MB)`);
