import Resume from '../models/Resume.js';
import { buildDraft, type Evidence } from '../controllers/profileDraft.js';
import { Router } from 'express';
import { Schema, model } from 'mongoose';

const categories = ['Personal details', 'Education', 'Experience', 'Internships', 'Technical skills',
  'Projects', 'Certifications', 'Achievements', 'Professional summaries', 'Other'];
const statuses = ['pending', 'verified', 'excluded'];
const layout = new Schema({
  source: { type: String, required: true },
  order: { type: Number, required: true },
  group: { type: String, maxlength: 45 },
  links: { type: [String], default: undefined },
}, { _id: false });
const claim = new Schema({
  category: { type: String, enum: categories, required: true },
  text: { type: String, required: true, trim: true, maxlength: 2000 },
  sources: [String],
  layout: { type: [layout], default: undefined },
  status: { type: String, enum: statuses, required: true },
}, { _id: false });

export const Profile = model('MasterProfile', new Schema({
  userId: { type: Schema.Types.ObjectId, unique: true, required: true },
  revision: { type: Number, required: true },
  claims: [claim],
}, { timestamps: true }));

type ClaimInput = { category: string; text: string; status: string; sources: string[] };

function validLayout(rows: unknown, sources: string[]) {
  if (rows === undefined) return true;
  if (!Array.isArray(rows) || rows.length > sources.length) return false;
  const seen = new Set<string>();
  for (const row of rows) {
    if (!row || !sources.includes(row.source) || seen.has(row.source) ||
        !Number.isSafeInteger(row.order) || row.order < 0 || row.order > 100000) return false;
    if (row.group !== undefined && (typeof row.group !== 'string' || row.group.length > 45)) return false;
    seen.add(row.source);
    if (row.links !== undefined && (!Array.isArray(row.links) || row.links.length > 3 ||
        !row.links.every((url: unknown) => typeof url === 'string' && url.length <= 2048 &&
          /^https?:\/\//i.test(url) && URL.canParse(url)))) return false;
  }
  return true;
}

function validClaim(item: unknown): item is ClaimInput {
  if (!item || typeof item !== 'object') return false;
  const { category, text, status, sources } = item as Record<string, unknown>;
  return typeof category === 'string' && categories.includes(category)
    && typeof status === 'string' && statuses.includes(status)
    && typeof text === 'string' && !!text.trim() && text.length <= 2000
    && Array.isArray(sources) && sources.length > 0 && sources.length <= 100
    && sources.every(s => typeof s === 'string' && !!s.trim() && s.length <= 260)
    && new Set(sources).size === sources.length && validLayout((item as Record<string, unknown>).layout, sources);
}

function uniqueClaims(claims: ClaimInput[]) {
  const keys = claims.map(({ category, text }) =>
    category + '/' + text.normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase());
  return new Set(keys).size === keys.length;
}

const router = Router();
const projection = { _id: 0, claims: 1, revision: 1 };

router.use((_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});

router.get('/', async (req, res) => {
  const profile = await Profile.findOne({ userId: req.userId }, projection).lean();
  res.json({ revision: profile?.revision ?? 0, claims: profile?.claims ?? [] });
});

router.put('/', async (req, res) => {
  const { revision, claims } = req.body ?? {};
  if (!Number.isSafeInteger(revision) || revision < 0 || !Array.isArray(claims)
    || claims.length > 2000 || !claims.every(validClaim)) {
    return res.status(400).json({ message: 'Invalid profile. Check the fields and limit the profile to 2,000 entries.' });
  }

  if (!uniqueClaims(claims)) {
    return res.status(400).json({ message: 'Combine duplicate entries within each section before saving.' });
  }

  // Only the first save can create a profile. Stale tabs must never replace newer edits.
  const conflict = () => res.status(409).json({ message: 'Profile changed in another tab. Reload before saving again.' });
  try {
    const record = await Profile.findOneAndUpdate(
      { userId: req.userId, revision },
      { $set: { claims }, $inc: { revision: 1 } },
      { upsert: revision === 0, returnDocument: 'after', runValidators: true, projection },
    ).lean();
    if (!record) return conflict();
    return res.json({ revision: record.revision, claims: record.claims });
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 11000) return conflict();
    throw error;
  }
});

router.post('/resumes', async (req, res) => {
  const { revision, sources } = req.body ?? {};
  if (!Number.isSafeInteger(revision) || !Array.isArray(sources) || !sources.length || sources.length > 30 ||
      !sources.every(source => typeof source === 'string' && /\.pdf$/i.test(source) && source.length <= 260)) {
    return res.status(400).json({ message: 'Select up to 30 PDF sources.' });
  }
  const userId = req.userId;
  const profile = await Profile.findOne({ userId, revision }).lean<{ claims: Evidence[] }>();
  if (!profile) return res.status(409).json({ message: 'Save the latest profile before creating drafts.' });
  const drafts = [];
  const skipped = [];
  for (const source of new Set<string>(sources)) {
    const fields = buildDraft(profile.claims, source);
    if (!fields) {
      skipped.push(source);
      continue;
    }
    const now = new Date();
    const result = await Resume.findOneAndUpdate({ userId, importSource: source }, {
      $setOnInsert: { ...fields, public: false, template: 'tecnoai', createdAt: now, updatedAt: now },
    }, { upsert: true, returnDocument: 'after', timestamps: false, includeResultMetadata: true,
      projection: { title: 1 }, runValidators: true });
    drafts.push({ id: result.value?._id, title: result.value?.title, created: !result.lastErrorObject?.updatedExisting });
  }
  return res.status(drafts.some(row => row.created) ? 201 : 200).json({ drafts, skipped });
});

export default router;
