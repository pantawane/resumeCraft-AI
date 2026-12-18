import { createHash } from 'node:crypto';
import { Router } from 'express';
import { isObjectIdOrHexString } from 'mongoose';
import { isLocal, isTest } from '../configs/runtime.js';
import { applyVerified, recommend, searchText, type Hit } from '../controllers/optimizer.js';
import { validResult } from '../controllers/matchingResults.js';
import Resume from '../models/Resume.js';
import { Profile } from './profileRoutes.js';
import { toInput } from './matchingRoutes.js';

const router = Router();
const categories = ['Technical skills', 'Professional summaries', 'Projects', 'Experience', 'Internships'];

class MatcherError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

async function local(path: 'retrieve' | 'score', body: unknown): Promise<unknown> {
  try {
    const result = await fetch('http://127.0.0.1:8014/' + path, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(60000),
      headers: { 'Content-Type': 'application/json', 'X-ResumeCraft': 'local-v1' },
      body: JSON.stringify(body),
    });
    if (result.status === 429) throw new MatcherError(429, 'Matcher busy. Try again shortly.');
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

function retrieval(data: unknown, size: number) {
  if (!data || typeof data !== 'object') return;
  if ('error' in data && typeof data.error === 'string') throw new MatcherError(422, data.error);
  if (!('rows' in data) || !Array.isArray(data.rows) || data.rows.length > size ||
      !data.rows.every(row => row && Number.isInteger(row.index) && row.index >= 0 && row.index < size &&
        Number.isFinite(row.rank) && Array.isArray(row.matches) &&
        row.matches.every((tag: unknown) => typeof tag === 'string'))) return;
  return { rows: data.rows as Hit[], semantic: 'semantic' in data && data.semantic === true,
    limited: 'limited' in data && data.limited === true };
}

router.post('/', async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  if (!isLocal && !isTest) return res.status(503).json({ message: 'Optimization requires local mode.' });
  const { resumeId, description, selected = [], revision, save = false } = req.body ?? {};
  if (typeof resumeId !== 'string' || !isObjectIdOrHexString(resumeId) ||
      typeof description !== 'string' || !description.trim() || description.length > 20000 ||
      !Array.isArray(selected) || selected.length > 30 || !selected.every(Number.isSafeInteger) ||
      new Set(selected).size !== selected.length || typeof save !== 'boolean' || (save && !selected.length)) {
    return res.status(400).json({ message: 'Check the job, resume and selected changes.' });
  }
  const userId = req.userId;
  const original = await Resume.findOne({ userId, _id: resumeId }).select('+versionRoot').lean();
  if (!original) return res.status(404).json({ message: 'Resume unavailable.' });
  const profile = await Profile.findOne({ userId }).lean();
  const claims = (profile?.claims ?? []).filter(c => categories.includes(c.category) && c.status !== 'excluded');
  const stamp = createHash('sha256').update(JSON.stringify([original, profile?.revision, description])).digest('hex');
  if ((selected.length || revision !== undefined) && revision !== stamp) {
    return res.status(409).json({ message: 'Resume, job or profile changed. Start a new review.' });
  }
  try {
    const hits = retrieval(await local('retrieve', { description, claims: claims.map(searchText) }), claims.length);
    if (!hits) throw new MatcherError(502, 'Invalid evidence results.');
    const items = recommend(original, claims, hits.rows);
    const root = original.versionRoot ?? original._id;
    const draft = new Resume({ ...original, _id: undefined, createdAt: undefined, updatedAt: undefined,
      __v: undefined, public: false, userId, versionRoot: root });
    if (!applyVerified(draft, items, selected)) {
      return res.status(422).json({ message: 'Only current verified suggestions can be applied.' });
    }
    const resumes = [toInput(original), toInput(draft)];
    const comparison = await local('score', { mode: 'compare', description, resumes,
      asOf: new Date().toISOString().slice(0, 7) });
    if (!validResult(comparison, 'compare', resumes.map(row => row.id))) {
      throw new MatcherError(502, 'Invalid comparison results.');
    }
    if (save) {
      const current = await Profile.exists({ userId, revision: profile?.revision });
      if (!current || !await Resume.exists({ userId, _id: resumeId, updatedAt: original.updatedAt })) {
        return res.status(409).json({ message: 'Source changed during review. Refresh and retry.' });
      }
      draft.title = original.title.replace(/ · Tailored \w+$/, '') + ' · Tailored ' + String(draft._id).slice(-6);
      await draft.save();
    }
    const versions = await Resume.find({ userId, $or: [{ _id: root }, { versionRoot: root }] })
      .select('title updatedAt').sort({ updatedAt: -1 }).lean();
    return res.status(save ? 201 : 200).json({ revision: stamp, items, comparison, versions,
      preview: draft.toObject(), semantic: hits.semantic, limited: hits.limited });
  } catch (error) {
    if (error instanceof MatcherError) return res.status(error.status).json({ message: error.message });
    throw error;
  }
});

export default router;
