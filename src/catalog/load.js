/**
 * Loads the gzipped level catalog: embedded (offline build) or fetched.
 */
import { t } from "../i18n/index.js";
import { Catalog } from "./catalog.js";

const CATALOG_URL = "catalog/catalog-v2.compact.json.gz";

function base64ToBytes(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

async function gunzipText(bytes) {
  // Some servers (Vite's dev server included) send .gz files with
  // `Content-Encoding: gzip`, so the browser hands us plain JSON already.
  if (!(bytes[0] === 0x1f && bytes[1] === 0x8b)) {
    return new TextDecoder().decode(bytes);
  }
  if (typeof DecompressionStream == "undefined") {
    throw new Error(t("catalog.decompressionError"));
  }
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const stream = new Blob([buffer]).stream().pipeThrough(new DecompressionStream("gzip"));
  return await new Response(stream).text();
}

async function loadCatalogBytes() {
  const embedded = globalThis.__NEKOBAN_CATALOG_GZ__;
  if (embedded) {
    return base64ToBytes(embedded);
  }
  const url = new URL(CATALOG_URL, document.baseURI).href;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(t("catalog.loadFailed", { status: res.status }));
  }
  return new Uint8Array(await res.arrayBuffer());
}

let catalogPromise = null;

export function loadCatalog() {
  catalogPromise ||= (async () => {
    const bytes = await loadCatalogBytes();
    const json = await gunzipText(bytes);
    return Catalog.fromCompact(JSON.parse(json));
  })().catch((err) => {
    catalogPromise = null;
    throw err;
  });
  return catalogPromise;
}
