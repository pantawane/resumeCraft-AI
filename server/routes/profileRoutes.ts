import { Router } from 'express';
import { Schema, model } from 'mongoose';

const categories = ['Personal details', 'Education', 'Experience', 'Internships', 'Technical skills',
  'Projects', 'Certifications', 'Achievements', 'Professional summaries', 'Other'];
const statuses = ['pending', 'verified', 'excluded'];
const claim = new Schema({
  category: { type: String, enum: categories, required: true },
  text: { type: String, required: true, trim: true, maxlength: 2000 },
  sources: [String],
  status: { type: String, enum: statuses, required: true },
}, { _id: false });

export const Profile = model('MasterProfile', new Schema({
  userId: { type: Schema.Types.ObjectId, unique: true, required: true },
  revision: { type: Number, required: true },
  claims: [claim],
}, { timestamps: true }));

type ClaimInput = { category: string; text: string; status: string; sources: string[] };

function validClaim(item: unknown): item is ClaimInput {
  if (!item || typeof item !== 'object') return false;
  const { category, text, status, sources } = item as Record<string, unknown>;
  return typeof category === 'string' && categories.includes(category)
    && typeof status === 'string' && statuses.includes(status)
    && typeof text === 'string' && !!text.trim() && text.length <= 2000
    && Array.isArray(sources) && sources.length > 0 && sources.length <= 100
    && sources.every(s => typeof s === 'string' && !!s.trim() && s.length <= 260)
    && new Set(sources).size === sources.length;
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

export default router;
