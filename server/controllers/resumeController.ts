import type { Response } from 'express';
import type { Body } from '../types/http.js';
type ResumeRequest = Body<{ title?: string; resumeId?: string; resumeData?: unknown; removeBackground?: string }>;
import { toFile } from '@imagekit/nodejs';
import { isObjectIdOrHexString } from 'mongoose';
import imagekit from '../configs/imagekit.js';
import { imageExtension, profileTransformation } from '../configs/multer.js';
import { isLocal, isTest, providersDisabled } from '../configs/runtime.js';
import Resume from '../models/Resume.js';

const editable = [
  'title', 'public', 'template', 'accent_color', 'professional_summary', 'skills',
  'personal_info', 'experience', 'project', 'education', 'achievements'
];

const missing = (res: Response) => res.status(404).json({ message: 'Resume not found' });

export async function createResume(req: ResumeRequest, res: Response) {
  const title = req.body?.title;
  if (title !== undefined && (typeof title !== 'string' || !title.trim())) {
    return res.status(400).json({ message: 'Invalid resume title' });
  }
  // Hosted deployments keep the legacy editor until document rendering is enabled.
  const template = isLocal || isTest ? 'tecnoai' : 'classic';
  const resume = await Resume.create({ userId: req.userId, title, template });
  return res.status(201).json({ message: 'Resume created successfully', resume });
}

export async function deleteResume(req: ResumeRequest, res: Response) {
  const deleted = await Resume.findOneAndDelete({ userId: req.userId, _id: req.params.resumeId });
  if (!deleted) return missing(res);
  return res.json({ message: 'Resume deleted successfully' });
}

export async function getResumeById(req: ResumeRequest, res: Response) {
  const resume = await Resume.findOne({ userId: req.userId, _id: req.params.resumeId })
    .select('-__v -createdAt -updatedAt');
  return resume ? res.json({ resume }) : missing(res);
}

export async function getPublicResumeById(req: ResumeRequest, res: Response) {
  res.set('Cache-Control', 'no-store');
  const resume = await Resume.findOne({ public: true, _id: req.params.resumeId })
    .select('-userId -__v -createdAt -updatedAt');
  return resume ? res.json({ resume }) : missing(res);
}

export async function updateResume(req: ResumeRequest, res: Response) {
  const { resumeId, resumeData, removeBackground } = req.body ?? {};
  if (!isObjectIdOrHexString(resumeId)) {
    return res.status(400).json({ message: 'Invalid resume ID' });
  }
  let data: unknown;
  try {
    data = typeof resumeData === 'string' ? JSON.parse(resumeData) : resumeData;
  } catch {
    return res.status(400).json({ message: 'Invalid resume JSON' });
  }
  if (!data || typeof data !== 'object' || Array.isArray(data) ||
      ('public' in data && typeof data.public !== 'boolean')) {
    return res.status(400).json({ message: 'Invalid resume data' });
  }

  const filter = { userId: req.userId, _id: resumeId };
  const fields = data as Record<string, unknown>;
  const changes = Object.fromEntries(editable.filter(key => Object.hasOwn(data, key))
    .map(key => [key, fields[key]]));
  if (!Object.keys(changes).length) {
    return res.status(400).json({ message: 'No editable fields provided' });
  }

  if (req.file) {
    if (!changes.personal_info || typeof changes.personal_info !== 'object' ||
        Array.isArray(changes.personal_info)) {
      return res.status(400).json({ message: 'Missing personal information' });
    }
    const extension = imageExtension(req.file);
    if (!extension) return res.status(415).json({ message: 'Expected a PNG, JPEG or WebP image' });
    if (!await Resume.exists(filter)) return missing(res);
    if (providersDisabled) return res.status(503).json({ message: 'Image provider disabled' });

    const fileName = 'resume.' + extension;
    try {
      const upload = await imagekit.files.upload({
        file: await toFile(req.file.buffer, fileName, { type: req.file.mimetype }),
        fileName,
        folder: 'user-resumes',
        transformation: {
          pre: profileTransformation(removeBackground)
        }
      });
      if (!upload.url) return res.status(502).json({ message: 'Missing image URL' });
      changes.personal_info = { ...changes.personal_info, image: upload.url };
    } catch {
      return res.status(502).json({ message: 'Image upload failed' });
    }
  }

  const resume = await Resume.findOneAndUpdate(filter, { $set: changes }, {
    new: true, runValidators: true
  });
  return resume ? res.json({ message: 'Saved successfully', resume }) : missing(res);
}
