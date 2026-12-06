/**
 * Human-readable labels for catalog metadata.
 */
import { t } from "../i18n/index.js";
const FIELD_LABELS = {
  catalog_date: t("catalog.date"),
  difficulty_statement: t("catalog.difficulty"),
  description: t("catalog.description"),
  level_composition: t("catalog.composition"),
  author_time_comment: t("catalog.authorTime"),
  author_method: t("catalog.authorMethod"),
  notes: t("catalog.notes"),
};

export function fieldLabel(field) {
  return FIELD_LABELS[field] ?? field;
}

const DIFFICULTY_LABELS = {
  beginner: t("catalog.beginner"),
  harder_than_microcosmos: t("catalog.harderThanMicrocosmos"),
};

export function difficultyLabel(category) {
  if (category) {
    return DIFFICULTY_LABELS[category] ?? category;
  }
}
