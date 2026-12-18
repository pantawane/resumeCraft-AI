import { validResult } from '../controllers/matchingResults.js';
import { Router } from 'express';
import { isObjectIdOrHexString } from 'mongoose';
import Resume from '../models/Resume.js';
import { isLocal, isTest } from '../configs/runtime.js';
import type { StoredResume } from '../types/http.js';

const router = Router();
const join = (...values: unknown[]) => values.filter(Boolean).join(' ').trim();

export function toInput(row: StoredResume & { _id: unknown }) {
  const info = row.personal_info;
  const experience = row.experience.map(entry => ({
    position: entry.position || '',
    description: entry.description || '',
    start_date: entry.start_date || '',
    end_date: entry.end_date || '',
    is_current: Boolean(entry.is_current),
  }));
  return {
    id: String(row._id), title: row.title,
    hasName: Boolean(info?.full_name?.trim()),
    hasContact: Boolean(info?.email?.trim() || info?.phone?.trim()),
    skills: row.skills.filter(value => value?.trim()),
    summary: row.professional_summary || '',
    education: row.education.map(entry => join(entry.degree, entry.field)).filter(Boolean),
    experience,
    evidence: [
      ...experience.map(entry => join(entry.position, entry.description)),
      ...row.project.map(project => join(project.name, project.type, project.description)),
    ].filter(Boolean),
  };
}

router.post('/analyze', async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  if (!isLocal && !isTest) return res.status(503).json({ message: 'Local matching is not enabled on this host.' });
  const { mode, resumeIds, description = '' } = req.body ?? {};
  if (!['health', 'match', 'rank', 'compare'].includes(mode) ||
      typeof description !== 'string' || description.length > 20000 ||
      !Array.isArray(resumeIds) || resumeIds.length > 25 ||
      !resumeIds.every(id => typeof id === 'string' && isObjectIdOrHexString(id)) ||
      new Set(resumeIds).size !== resumeIds.length ||
      (mode === 'rank' ? resumeIds.length < 2 : resumeIds.length !== (mode === 'compare' ? 2 : 1))) {
    return res.status(400).json({ message: 'Check the analysis mode, selected resumes and job text.' });
  }
  const rows = await Resume.find({ userId: req.userId, _id: { $in: resumeIds } }).lean();
  const byId = new Map(rows.map(row => [String(row._id), toInput(row)]));
  if (rows.length !== resumeIds.length || resumeIds.some(id => !byId.has(id))) {
    return res.status(404).json({ message: 'A selected resume is unavailable.' });
  }
  try {
    const result = await fetch('http://127.0.0.1:8014/score', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(60000),
      headers: { 'Content-Type': 'application/json', 'X-ResumeCraft': 'local-v1' },
      body: JSON.stringify({ mode, resumes: resumeIds.map(id => byId.get(id)),
        description: mode === 'health' ? '' : description.trim(), asOf: new Date().toISOString().slice(0, 7) }),
    });
    if (result.status === 429) return res.status(429).json({ message: 'Matcher busy. Retry after the current analysis.' });
    if ([413, 422].includes(result.status)) return res.status(result.status).json({ message: 'Reduce the selected batch or check resume section sizes.' });
    if (!result.ok) return res.status(502).json({ message: 'Local matcher could not process this report.' });
    const data: unknown = await result.json().catch(() => null);
    if (!validResult(data, mode, resumeIds)) {
      return res.status(502).json({ message: 'Invalid response from the local matcher.' });
    }
    return res.json(data);
  } catch (error) {
    if (error instanceof Error && error.name === 'TimeoutError') {
      return res.status(504).json({ message: 'Matching timed out. Try fewer resumes.' });
    }
    return res.status(503).json({ message: 'Start the local matching service on port 8014 and try again.' });
  }
});

export default router;
