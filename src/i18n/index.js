/**
 * Translation catalogs are bundled at build time, including in the offline HTML.
 */
const catalogs = new Map(
  Object.entries(import.meta.glob("./*.json", { eager: true, import: "default" }))
    .map(([path, messages]) => [path.slice(2, -5), messages]),
);

const defaultLocale = "en";
const preferredLocale = (globalThis.navigator?.language ?? "").toLowerCase();
const preferredLanguage = preferredLocale.split("-")[0];
const availableLocales = [...catalogs.keys()];

export const locale =
  availableLocales.find((tag) => tag.toLowerCase() === preferredLocale) ??
  availableLocales.find((tag) => tag.toLowerCase() === preferredLanguage) ??
  availableLocales.find((tag) => tag.toLowerCase().split("-")[0] === preferredLanguage) ??
  defaultLocale;

const messages = catalogs.get(locale);
const fallback = catalogs.get(defaultLocale);
const plurals = new Intl.PluralRules(locale);
const fallbackPlurals = new Intl.PluralRules(defaultLocale);

export function t(key, params) {
  const hasTranslation = Object.hasOwn(messages, key);
  let message = hasTranslation ? messages[key] : fallback[key] ?? key;
  if (typeof message !== "string") {
    const rules = hasTranslation ? plurals : fallbackPlurals;
    const count = params?.count;
    message = message[count] ?? message[rules.select(count)] ?? message.other;
  }
  return params ? message.replace(/\{(\w+)\}/g, (match, name) => params[name] ?? match) : message;
}
