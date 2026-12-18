import { jest } from '@jest/globals';
import mongoose from 'mongoose';
import { importLinkedIn } from '../controllers/aiController.js';
import { linkedInFields } from '../controllers/linkedInFields.js';
import { profileTransformation } from '../configs/multer.js';
import ai from '../configs/ai.js';
import Resume from '../models/Resume.js';

afterEach(() => { jest.restoreAllMocks(); });

test('LinkedIn fields survive storage and ownership comes from the signed-in user', async () => {
  const parsed = {
    personal_info: { name: 'Sample Person' },
    experience: [{ title: 'Developer', startDate: '2024-10', endDate: 'Present', description: ['A', 'B'] }],
    education: [{ endDate: '2026' }],
    public: true,
    userId: new mongoose.Types.ObjectId(),
  };
  jest.spyOn(ai, 'complete').mockResolvedValue(JSON.stringify(parsed));
  const userId = new mongoose.Types.ObjectId();
  const req = { body: { pdfText: 'Synthetic profile' }, userId: userId.toString() };
  const res = { json: jest.fn(), status: jest.fn().mockReturnThis() };
  await importLinkedIn(req as Parameters<typeof importLinkedIn>[0], res as unknown as Parameters<typeof importLinkedIn>[1]);
  expect(res.status).not.toHaveBeenCalled();
  const saved = await Resume.findOne({ userId }).lean().orFail();
  expect(saved.userId?.toString()).toBe(userId.toString());
  expect(saved.public).toBe(false);
  expect(saved.personal_info?.full_name).toBe('Sample Person');
  expect(saved.experience[0]).toMatchObject({
    position: 'Developer', start_date: '2024-10', is_current: true, end_date: '', description: 'A\nB',
  });
  expect(saved.education[0].graduation_date).toBe('2026');
});

test('canonical import fields take precedence when legacy fields are also present', () => {
  const result = linkedInFields({
    personal_info: { full_name: 'Canonical', name: 'Legacy' },
    experience: [{ position: 'Engineer', title: 'Other', endDate: '2025-03' }],
  });
  expect(result.personal_info.full_name).toBe('Canonical');
  expect(result.experience[0]).toMatchObject({ position: 'Engineer', end_date: '2025-03', is_current: false });
  expect(result.project).toEqual([]);
});

test.each([['yes', true], ['true', true], ['false', false], [undefined, false]])(
  'background removal flag %s is handled without treating false as truthy',
  (flag, enabled) => {
    expect(profileTransformation(flag).includes('e-bgremove')).toBe(enabled);
  }
);
