// Treat provider JSON as untrusted until every field consumed by React is checked.
function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function text(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function strings(value: unknown): boolean {
  return Array.isArray(value) && value.every(text);
}

function score(value: unknown): boolean {
  return typeof value === 'number' && value >= 0 && value <= 100;
}

export function validAnalysis(value: unknown, matching: boolean): boolean {
  if (!record(value) || !record(value.sections)) return false;
  const sections = Object.values(value.sections);
  return score(value.overall_score) && sections.length > 0 && sections.every(score)
    && text(value.verdict) && strings(value.strengths) && strings(value.improvements)
    && ((!matching && value.match_score === undefined) || score(value.match_score))
    && ((!matching && value.matched_keywords === undefined) || strings(value.matched_keywords))
    && ((!matching && value.missing_keywords === undefined) || strings(value.missing_keywords));
}

export function validQuestions(value: unknown): boolean {
  if (!record(value) || !text(value.candidate_name) || !text(value.job_title)) return false;
  return ['technical', 'behavioral', 'situational', 'resume_based'].every(category => {
    const rows = value[category];
    return Array.isArray(rows) && rows.length > 0 && rows.every((row: unknown) =>
      record(row) && text(row.question) && text(row.tip) && text(row.difficulty)
      && ['Easy', 'Medium', 'Hard'].includes(row.difficulty));
  });
}

export function validSuggestions(value: unknown): boolean {
  return record(value) && text(value.original) && Array.isArray(value.suggestions)
    && value.suggestions.length > 0 && value.suggestions.every((row: unknown) =>
      record(row) && text(row.text) && text(row.improvement));
}
