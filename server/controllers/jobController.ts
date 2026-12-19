import type { Response } from 'express';
import type { Body, JobInput } from '../types/http.js';
import { isObjectIdOrHexString } from 'mongoose';
import Resume from '../models/Resume.js';
import JobApplication from "../models/JobApplication.js";

function validJobUrl(value: unknown) {
  if (value === undefined || value === '') return true;
  return typeof value === 'string' && URL.canParse(value) &&
    ['https:', 'http:'].includes(new URL(value).protocol);
}

// Get all jobs for user
export const getAllJobs = async (req: Body<JobInput>, res: Response) => {
  const jobs = await JobApplication.find({ userId: req.userId })
    .sort({ createdAt: -1 })
    .select(req.query.summary === 'true' ? 'company position status createdAt' : '');
  res.json({ jobs });
};

const limits = {
  company: 150, position: 150, salary: 150, location: 300, status: 20,
  notes: 10000, jobUrl: 2048, description: 20000, coverLetter: 20000,
} as const;
const references = ['originalResumeId', 'optimizedResumeId'] as const;

function parseFields(body: JobInput) {
  const fields: JobInput = {};
  for (const key of Object.keys(limits) as (keyof typeof limits)[]) {
    const value = body[key];
    if (value === undefined) continue;
    if (typeof value !== 'string' || value.length > limits[key]) return;
    fields[key] = value.trim();
  }
  if (!validJobUrl(fields.jobUrl) || fields.company === '' || fields.position === '') return;
  for (const key of references) {
    if (body[key] === undefined) continue;
    if (!isObjectIdOrHexString(body[key])) return;
    fields[key] = body[key];
  }
  const score = body.matchScore;
  if (score !== undefined) {
    if (score !== null && (!Number.isFinite(score) || score < 0 || score > 100)) return;
    fields.matchScore = score;
  }
  return Object.keys(fields).length ? fields : undefined;
}

async function saveJob(req: Body<JobInput>, res: Response, creating: boolean) {
  const fields = parseFields(req.body ?? {});
  const jobId = req.body?.jobId;
  if (!fields || (creating ? !fields.company || !fields.position : !isObjectIdOrHexString(jobId))) {
    return res.status(400).json({ message: 'Check company, position and application fields' });
  }
  const job = creating ? new JobApplication({ userId: req.userId }) :
    await JobApplication.findOne({ _id: jobId, userId: req.userId });
  if (!job) return res.status(404).json({ message: 'Job not found' });

  if (!creating && req.body.__v !== undefined && req.body.__v !== job.__v) {
    return res.status(409).json({ message: 'Application changed. Reload before saving.' });
  }

  // Keep history editable even when a previously linked resume has since been deleted.
  const changed = references.filter(key => fields[key] && fields[key] !== job[key]?.toString());
  const ids = [...new Set(changed.map(key => fields[key]))];
  if (ids.length && await Resume.countDocuments({ userId: req.userId, _id: { $in: ids } }) !== ids.length) {
    return res.status(404).json({ message: 'Resume not found' });
  }
  const newDescription = fields.description !== undefined && fields.description !== job.description;
  if (!creating && (changed.length || newDescription)) fields.matchScore = null;
  job.set(fields);
  if (job.optimizedResumeId && (!job.originalResumeId || job.optimizedResumeId.equals(job.originalResumeId))) {
    return res.status(400).json({ message: 'Select distinct original and optimized resumes' });
  }
  if (job.matchScore != null && (!job.originalResumeId || !job.description)) {
    return res.status(400).json({ message: 'A recorded score requires a resume and job description' });
  }
  if (!job.appliedDate && !['saved', 'prepared'].includes(job.status)) job.appliedDate = new Date();
  try {
    await job.save();
  } catch (error) {
    if (error instanceof Error && error.name === 'VersionError') {
      return res.status(409).json({ message: 'Application changed. Reload before saving.' });
    }
    throw error;
  }
  return res.status(creating ? 201 : 200).json({ message: 'Application saved', job });
}

export const addJob = (req: Body<JobInput>, res: Response) => saveJob(req, res, true);
export const updateJob = (req: Body<JobInput>, res: Response) => saveJob(req, res, false);

// Delete job
export const deleteJob = async (req: Body<JobInput>, res: Response) => {
  const { jobId } = req.params;

  const job = await JobApplication.findOneAndDelete({
    _id: jobId,
    userId: req.userId,
  });

  if (!job) {
    return res.status(404).json({ message: "Job not found" });
  }

  res.json({ message: "Job deleted successfully" });
};
