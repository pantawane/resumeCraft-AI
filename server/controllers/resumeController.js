import { toFile } from '@imagekit/nodejs';
import { isObjectIdOrHexString } from 'mongoose';
import imagekit from '../configs/imagekit.js';
import { imageExtension } from '../configs/multer.js';
import { providersDisabled } from '../configs/runtime.js';
import Resume from '../models/Resume.js';

const editable = [
  'title', 'public', 'template', 'accent_color', 'professional_summary', 'skills',
  'personal_info', 'experience', 'project', 'education', 'achievements'
];

const missing = res => res.status(404).json({ message: 'Resume not found' });

export async function createResume(req, res) {
  const title = req.body?.title;
  if (title !== undefined && (typeof title !== 'string' || !title.trim())) {
    return res.status(400).json({ message: 'Invalid resume title' });
  }
  const resume = await Resume.create({ userId: req.userId, title });
  return res.status(201).json({ message: 'Resume created successfully', resume });
}

export async function deleteResume(req, res) {
  const deleted = await Resume.findOneAndDelete({ userId: req.userId, _id: req.params.resumeId });
  if (!deleted) return missing(res);
  return res.json({ message: 'Resume deleted successfully' });
}

export async function getResumeById(req, res) {
  const resume = await Resume.findOne({ userId: req.userId, _id: req.params.resumeId })
    .select('-__v -createdAt -updatedAt');
  return resume ? res.json({ resume }) : missing(res);
}

export async function getPublicResumeById(req, res) {
  const resume = await Resume.findOne({ public: true, _id: req.params.resumeId })
    .select('-userId -__v -createdAt -updatedAt');
  return resume ? res.json({ resume }) : missing(res);
}

export async function updateResume(req, res) {
  const { resumeId, resumeData, removeBackground } = req.body ?? {};
  if (!isObjectIdOrHexString(resumeId)) {
    return res.status(400).json({ message: 'Invalid resume ID' });
  }
  let data;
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
  const changes = Object.fromEntries(editable.filter(key => Object.hasOwn(data, key))
    .map(key => [key, data[key]]));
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
          pre: 'w-300,h-300,fo-face,z-0.75' + (String(removeBackground) === 'true' ? ',e-bgremove' : '')
        }
      });
      changes.personal_info.image = upload.url;
    } catch {
      return res.status(502).json({ message: 'Image upload failed' });
    }
  }

  const resume = await Resume.findOneAndUpdate(filter, { $set: changes }, {
    new: true, runValidators: true
  });
  return resume ? res.json({ message: 'Saved successfully', resume }) : missing(res);
}
