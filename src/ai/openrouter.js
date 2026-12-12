/**
 * Minimal OpenRouter client (chat, image generation, model list).
 * The API key never leaves the browser except to openrouter.ai.
 */
import { t } from "../i18n/index.js";
const OPENROUTER_CHAT_URL = "https://openrouter.ai/api/v1/chat/completions";
const CHAT_TIMEOUT_MS = 60000;
const IMAGE_TIMEOUT_MS = 120000;

/**
 * fetch that gives up after `timeoutMs`, so a stalled request cannot freeze the
 * screen. The deadline covers the body as well: it is cleared once the body has
 * been read, or when `done()` is called for a response nobody reads.
 */
async function fetchWithTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const done = () => clearTimeout(timer);
  try {
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
    });
    return {
      ok: res.ok,
      status: res.status,
      done,
      json: () => res.json().finally(done),
      blob: () => res.blob().finally(done),
    };
  } catch (err) {
    done();
    throw err;
  }
}

export class OpenRouterError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
    this.name = "OpenRouterError";
  }
}

async function openRouterRequest(body, config) {
  if (!config.apiKey) {
    throw new OpenRouterError(t("openRouter.keyRequired"));
  }
  const headers = {
    Authorization: `Bearer ${config.apiKey}`,
    "Content-Type": "application/json",
  };
  if (config.referer) {
    headers["HTTP-Referer"] = config.referer;
  }
  if (config.appTitle) {
    headers["X-Title"] = config.appTitle;
  }
  let res;
  try {
    res = await fetchWithTimeout(
      OPENROUTER_CHAT_URL,
      {
        method: "POST",
        headers,
        body: JSON.stringify(body),
      },
      CHAT_TIMEOUT_MS,
    );
  } catch (err) {
    throw new OpenRouterError(
      err?.name === "AbortError" ? t("openRouter.timedOut") : t("openRouter.networkFailed"),
    );
  }
  if (!res.ok) {
    let detail = "";
    try {
      const data = await res.json();
      detail = data?.error?.message ?? data?.message ?? "";
    } catch {}
    throw new OpenRouterError(detail || t("openRouter.httpError", { status: res.status }), res.status);
  }
  try {
    return await res.json();
  } catch (err) {
    // The body stalled: the deadline above aborts the read.
    throw new OpenRouterError(
      err?.name === "AbortError" ? t("openRouter.timedOut") : t("openRouter.networkFailed"),
    );
  }
}

export async function chatText(messages, config, options = {}) {
  const data = await openRouterRequest(
    {
      model: config.model ?? "google/gemini-2.5-flash",
      messages,
      temperature: options.temperature ?? 0.7,
      max_tokens: options.maxTokens ?? 600,
      // OpenRouter's reasoning settings, e.g. { enabled: false }.
      ...(options.reasoning ? { reasoning: options.reasoning } : {}),
    },
    config,
  );
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content == "string") {
    return content;
  } else if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part == "string") {
          return part;
        } else {
          return part?.text ?? "";
        }
      })
      .join("")
      .trim();
  } else {
    return "";
  }
}

export async function generateImage(prompt, referenceImage, config) {
  const data = await openRouterRequest(
    {
      model: config.model ?? "google/gemini-2.5-flash-image",
      modalities: ["image", "text"],
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: prompt,
            },
            {
              type: "image_url",
              image_url: {
                url: referenceImage,
              },
            },
          ],
        },
      ],
      temperature: 0.8,
    },
    config,
  );
  const message = data?.choices?.[0]?.message;
  const url = extractImageUrl(message);
  if (url) {
    if (url.startsWith("data:")) {
      return url;
    }
    let res;
    try {
      res = await fetchWithTimeout(url, {}, IMAGE_TIMEOUT_MS);
    } catch {
      // The image host may refuse cross-origin downloads; either way there is
      // nothing to convert.
      throw new OpenRouterError(t("openRouter.imageDownloadFailed"));
    }
    if (!res.ok) {
      res.done();
      throw new OpenRouterError(t("openRouter.imageDownloadFailed"));
    }
    let blob;
    try {
      blob = await res.blob();
    } catch {
      // The download stalled past the deadline.
      throw new OpenRouterError(t("openRouter.imageDownloadFailed"));
    }
    return await blobToDataUrl(blob);
  }
  const text = typeof message?.content == "string" ? message.content : "";
  throw new OpenRouterError(
    text
      ? t("openRouter.textInsteadOfImage", { text: text.slice(0, 180) })
      : t("openRouter.noImage"),
  );
}

function extractImageUrl(message) {
  if (!message) {
    return null;
  }
  const parts = [];
  if (Array.isArray(message.images)) {
    parts.push(...message.images);
  }
  if (Array.isArray(message.content)) {
    parts.push(...message.content);
  }
  for (const part of parts) {
    const url = part?.image_url?.url ?? part?.url ?? part?.image_url;
    if (typeof url == "string" && url.length > 0) {
      return url;
    }
  }
  if (typeof message.content == "string") {
    const md = /!\[[^\]]*\]\((data:image\/[^)]+|https?:\/\/[^)\s]+)\)/.exec(message.content);
    if (md) {
      return md[1];
    }
    const inline = /(data:image\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+)/.exec(message.content);
    if (inline) {
      return inline[1];
    }
  }
  return null;
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error(t("openRouter.imageConversionFailed")));
    reader.readAsDataURL(blob);
  });
}

export async function listModels(config) {
  if (!config.apiKey) {
    return [];
  }
  let res;
  try {
    res = await fetchWithTimeout(
      "https://openrouter.ai/api/v1/models",
      {
        headers: {
          Authorization: `Bearer ${config.apiKey}`,
          ...(config.referer
            ? {
                "HTTP-Referer": config.referer,
              }
            : {}),
          ...(config.appTitle
            ? {
                "X-Title": config.appTitle,
              }
            : {}),
        },
      },
      CHAT_TIMEOUT_MS,
    );
  } catch (err) {
    throw new OpenRouterError(
      err?.name === "AbortError" ? t("openRouter.timedOut") : t("openRouter.networkFailed"),
    );
  }
  if (!res.ok) {
    res.done();
    throw new OpenRouterError(t("openRouter.listFailed", { status: res.status }));
  }
  let data;
  try {
    data = await res.json();
  } catch (err) {
    throw new OpenRouterError(
      err?.name === "AbortError" ? t("openRouter.timedOut") : t("openRouter.networkFailed"),
    );
  }
  return (data?.data ?? []).map((m) => {
    return {
      id: m.id,
      name: m.name ?? m.id,
    };
  });
}
