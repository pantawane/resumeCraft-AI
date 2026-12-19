import { Router } from 'express';
import { isObjectIdOrHexString } from 'mongoose';
import Resume from '../models/Resume.js';
import { isLocal, isTest } from '../configs/runtime.js';
import { composeLetter } from '../controllers/coverLetter.js';

const router = Router();
router.use((_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  if (!isLocal && !isTest) return res.status(503).json({ message: 'Documents require local mode.' });
  next();
});

// Preview can use unsaved edits. No file paths, custom templates or raw TeX are accepted.
router.post('/render', async (req, res) => {
  const { resume } = req.body ?? {};
  if (!resume || typeof resume !== 'object' || Array.isArray(resume) || !resume.personal_info) {
    return res.status(400).json({ message: 'Provide a structured resume.' });
  }
  const { full_name, email, phone, location, profession, linkedin, website, coding_profile } = resume.personal_info;
  const body = JSON.stringify({
    personal_info: { full_name, email, phone, location, profession, linkedin, website, coding_profile },
    professional_summary: resume.professional_summary, skills: resume.skills,
    project: resume.project, experience: resume.experience,
    education: resume.education, achievements: resume.achievements,
  });
  if (Buffer.byteLength(body) > 64000) return res.status(413).json({ message: 'Shorten the resume before exporting.' });
  try {
    const result = await fetch('http://127.0.0.1:8014/render', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(50000),
      headers: { 'Content-Type': 'application/json', 'X-ResumeCraft': 'local-v1' }, body,
    });
    const data = await result.json().catch(() => null);
    if (!result.ok) {
      const status = [413, 422, 429, 503, 504].includes(result.status) ? result.status : 502;
      return res.status(status).json({ message: typeof data?.detail === 'string' ? data.detail : 'Check resume fields and retry.' });
    }
    if (typeof data?.pdf !== 'string' || !data.pdf.startsWith('JVBER') ||
        typeof data.preview !== 'string' || !data.preview.startsWith('iVBOR') ||
        typeof data.tex !== 'string' || !Number.isFinite(data.fill)) {
      return res.status(502).json({ message: 'Invalid document response.' });
    }
    return res.json({ pdf: data.pdf, preview: data.preview, tex: data.tex, fill: data.fill });
  } catch (error) {
    if (error instanceof Error && error.name === 'TimeoutError') return res.status(504).json({ message: 'Export timed out.' });
    return res.status(503).json({ message: 'Start the local document service on port 8014.' });
  }
});

router.post('/letter', async (req, res) => {
  const { resumeId, company, role, description } = req.body ?? {};
  const valid = (s: unknown, limit: number) => typeof s === 'string' && !!s.trim() && s.length <= limit;
  if (typeof resumeId !== 'string' || !isObjectIdOrHexString(resumeId) ||
      !valid(company, 150) || !valid(role, 150) || !valid(description, 20000)) {
    return res.status(400).json({ message: 'Select a resume and enter the company, role and job description.' });
  }
  const resume = await Resume.findOne({ _id: resumeId, userId: req.userId }).lean();
  if (!resume) return res.status(404).json({ message: 'Resume unavailable.' });
  const letter = composeLetter(resume, company.trim(), role.trim(), description);
  if (!letter) return res.status(422).json({ message: 'Add a name and relevant skills or examples to this resume.' });
  return res.json(letter);
});

export default router;
