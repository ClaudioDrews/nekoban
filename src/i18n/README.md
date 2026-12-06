# Translate Nekoban

Copy `en.json` to a new JSON file in this directory, using a BCP 47 language tag
as its filename (for example, `es.json`). Translate the values and keep the keys,
the names inside `{placeholders}`, and any HTML tags. Each catalog is included
automatically in both builds. English supplies any missing translations.

Plural messages use the categories returned by `Intl.PluralRules` for the
catalog's locale. Always provide an `other` form. A numeric key such as `"0"`
overrides the locale's category for that exact count.

The browser's primary language selects an exact match, then a language-level
match, and finally English. With the current catalogs, all Portuguese preferences
use Brazilian Portuguese. Level names, collection names, and original catalog
metadata come from their sources and do not belong in these files. Prompts sent to AI models are not interface text either: they live, in English
only, in `src/ai/prompts.js`.

Run `npm run build` and check the web and offline builds in a browser with the
new language set as its primary preference.
