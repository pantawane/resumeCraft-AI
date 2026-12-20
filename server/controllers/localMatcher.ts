import type { Hit } from './optimizer.js';

export const categories = ['Technical skills', 'Professional summaries', 'Projects', 'Experience', 'Internships'];

export class MatcherError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export async function local(path: 'retrieve' | 'score' | 'render', body: unknown): Promise<unknown> {
  try {
    const result = await fetch('http://127.0.0.1:8014/' + path, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(60000),
      headers: { 'Content-Type': 'application/json', 'X-ResumeCraft': 'local-v1' },
      body: JSON.stringify(body),
    });
    if (result.status === 429) throw new MatcherError(429, 'Matcher busy. Try again shortly.');
    if (path === 'render' && [422, 503, 504].includes(result.status)) {
      throw new MatcherError(result.status, result.status === 422
        ? 'Check contact links and shorten the original to fit a single TecnoAI page.'
        : 'The local LaTeX compiler is unavailable or timed out.');
    }
    if ([413, 422].includes(result.status)) throw new MatcherError(result.status, 'Check resume and profile section sizes.');
    if (!result.ok) throw new MatcherError(502, 'Matching failed.');
    return await result.json();
  } catch (error) {
    if (error instanceof MatcherError) throw error;
    if (error instanceof SyntaxError) throw new MatcherError(502, 'Invalid matcher response.');
    if (error instanceof Error && error.name === 'TimeoutError') throw new MatcherError(504, 'Matcher timed out.');
    throw new MatcherError(503, 'Start the local matching service on port 8014.');
  }
}

export function retrieval(data: unknown, size: number) {
  if (!data || typeof data !== 'object') return;
  if ('error' in data && typeof data.error === 'string') throw new MatcherError(422, data.error);
  if (!('rows' in data) || !Array.isArray(data.rows) || data.rows.length > size ||
      !data.rows.every(row => row && Number.isInteger(row.index) && row.index >= 0 && row.index < size &&
        Number.isFinite(row.rank) && Array.isArray(row.matches) &&
        row.matches.every((tag: unknown) => typeof tag === 'string'))) return;
  return { rows: data.rows as Hit[], semantic: 'semantic' in data && data.semantic === true,
    limited: 'limited' in data && data.limited === true };
}
