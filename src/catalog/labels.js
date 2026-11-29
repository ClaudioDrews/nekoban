/**
 * Human-readable labels for catalog metadata.
 */
const FIELD_LABELS = {
  catalog_date: "Data no catálogo",
  difficulty_statement: "Dificuldade",
  description: "Descrição",
  level_composition: "Composição",
  author_time_comment: "Tempo do autor",
  author_method: "Método do autor",
  notes: "Notas",
};

export function fieldLabel(field) {
  return FIELD_LABELS[field] ?? field;
}

const DIFFICULTY_LABELS = {
  beginner: "iniciante",
  harder_than_microcosmos: "mais difícil que Micro Cosmos",
};

export function difficultyLabel(category) {
  if (category) {
    return DIFFICULTY_LABELS[category] ?? category;
  }
}
