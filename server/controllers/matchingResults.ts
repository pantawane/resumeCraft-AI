function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function list(value: unknown, check: (entry: unknown) => boolean) {
  return Array.isArray(value) && value.every(check);
}

function strings(value: unknown) {
  return list(value, item => typeof item === 'string');
}

function percentage(value: unknown) {
  return value === null || (typeof value === 'number' && value >= 0 && value <= 100);
}

function validReport(row: unknown) {
  if (!object(row) || typeof row.id !== 'string' || typeof row.title !== 'string' ||
      typeof row.reason !== 'string' || typeof row.recommendation !== 'string' ||
      !percentage(row.score) || typeof row.quality !== 'number' || !percentage(row.quality)) return false;
  const textLists = ['eligibility', 'advice', 'matched', 'missing', 'preferredMatched', 'preferredMissing'];
  return textLists.every(key => strings(row[key]))
    && list(row.factors, f => object(f) && typeof f.label === 'string' && typeof f.reason === 'string'
      && percentage(f.score) && typeof f.weight === 'number' && f.weight > 0)
    && list(row.evidence, e => object(e) && typeof e.text === 'string' && strings(e.skills))
    && list(row.responsibilities, r => object(r) && typeof r.text === 'string' && typeof r.task === 'string'
      && typeof r.similarity === 'number' && r.similarity >= 0 && r.similarity <= 1);
}

interface CheckedResult {
  reports: { id: string; title: string; score: number | null; reason: string }[];
}

export function validResult(data: unknown, mode: string, ids: string[]): data is CheckedResult {
  if (!object(data) || data.mode !== mode || typeof data.model !== 'string' ||
      typeof data.version !== 'string' || typeof data.asOf !== 'string' ||
      !strings(data.tasks) || !strings(data.warnings) ||
      !(data.delta === null || (typeof data.delta === 'number' && Math.abs(data.delta) <= 100)) ||
      !Array.isArray(data.reports) || data.reports.length !== ids.length ||
      !data.reports.every(validReport)) return false;
  const returned = data.reports.map(row => row.id);
  return new Set(returned).size === ids.length &&
    ids.every((id, index) => mode === 'rank' ? returned.includes(id) : returned[index] === id);
}
