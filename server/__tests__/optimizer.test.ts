import { jest } from '@jest/globals';
import request from 'supertest';
import app from '../server.js';
import Resume from '../models/Resume.js';
import { recommend, applyVerified, searchText } from '../controllers/optimizer.js';

const path = '/api/optimizer';
const description = 'Build React and TypeScript apps with Docker for enterprise users.';
const claim = (category: string, text: string, status = 'verified') =>
  ({ category, text, status, sources: ['sample.pdf'] });
const hit = (index: number) => ({ index, matches: ['React'], rank: 4 });
async function signup(email: string) {
  const result = await request(app).post('/api/users/register')
    .send({ name: 'Tester', email, password: 'long-example' }).expect(201);
  return 'Bearer ' + result.body.token;
}

afterEach(() => { jest.restoreAllMocks(); });

test('unverified, ambiguous and conflicting numbers are never eligible', () => {
  const resume = new Resume({ project: [{ name: 'A' }, { name: 'A' }], experience: [{ company: 'Z' }] });
  const claims = [claim('Projects', 'A: React dashboard'), claim('Technical skills', 'React', 'pending'),
    claim('Experience', 'Z: Improved React load time by 50%'), claim('Experience', 'Z: Improved React load time by 80%')];
  const items = recommend(resume, claims, claims.map((_, i) => hit(i)));
  expect(items).toHaveLength(4);
  expect(items.every(item => !item.verified)).toBe(true);
  expect(applyVerified(resume, items, [0])).toBe(false);
  expect(applyVerified(resume, items, [999])).toBe(false);
});

test('only explicit skill, summary and named entry text are copied', () => {
  const resume = new Resume({ project: [{ name: 'A' }], experience: [{ company: 'Z' }] });
  const claims = [claim('Projects', 'A: Built React UI'), claim('Technical skills', 'React'),
    claim('Experience', 'Z: Maintained React UI'), claim('Professional summaries', 'React engineer'),
    claim('Professional summaries', 'Another React summary')];
  const items = recommend(resume, claims, claims.map((_, i) => hit(i)));
  expect(applyVerified(resume, items, [0, 1, 2, 3])).toBe(true);
  expect(resume.project[0].description).toBe('Built React UI');
  expect(resume.experience[0].description).toBe('Maintained React UI');
  expect(resume.professional_summary).toBe('React engineer');
  expect(resume.skills).toEqual(['React']);
  expect(items[4].verified).toBe(false);
});

test('ownership, invalid input, unavailable service, invalid retrieval and stale revision', async () => {
  await request(app).post(path).send({}).expect(401);
  const token = await signup('private@example.org');
  const other = await signup('another@example.org');
  const created = await request(app).post('/api/resumes/create').set('Authorization', token).send({}).expect(201);
  const resumeId = created.body.resume._id;
  const call = jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));
  const run = (body: object) => request(app).post(path).set('Authorization', token).send({ resumeId, description, ...body });
  await request(app).post(path).set('Authorization', other).send({ resumeId, description }).expect(404);
  await run({ selected: [0, 0] }).expect(400);
  await run({ save: true }).expect(400);
  await run({ selected: [1], revision: 'expired' }).expect(409);
  expect(call).not.toHaveBeenCalled();
  await run({}).expect(503);
  call.mockResolvedValueOnce(Response.json({ rows: [hit(99)] }));
  await run({}).expect(502);
  call.mockResolvedValueOnce(new Response('', { status: 429 }));
  await run({}).expect(429);
  call.mockResolvedValueOnce(Response.json({ error: 'Incomplete description' }));
  await run({}).expect(422);
});

test('an internship imported twice can only add one bullet', () => {
  const resume = new Resume({ experience: [{ company: 'Demo' }] });
  const text = 'Demo: Built React interfaces';
  const items = recommend(resume, [claim('Internships', text, 'pending'), claim('Experience', text)], [hit(0), hit(1)]);
  expect(items).toHaveLength(1);
  expect(items[0].verified).toBe(true);
  expect(applyVerified(resume, items, [1])).toBe(true);
  expect(resume.experience[0].description).toBe('Built React interfaces');
});

test('saved changes use only server evidence and preserve the public source', async () => {
  const token = await signup('reviewer@example.org');
  const send = (path: string) => request(app).post(path).set('Authorization', token);
  const created = await send('/api/resumes/create').send({ title: 'Web' }).expect(201);
  const resumeId = created.body.resume._id;
  await request(app).put('/api/resumes/update').set('Authorization', token)
    .send({ resumeId, resumeData: { public: true, skills: ['TypeScript'] } }).expect(200);
  const claims = [claim('Technical skills', 'React'), claim('Technical skills', 'Docker', 'pending'),
    claim('Technical skills', 'Excluded text', 'excluded'), claim('Personal details', 'Private name')];
  const profile = (revision: number) => request(app).put('/api/profile').set('Authorization', token)
    .send({ revision, claims }).expect(200);
  await profile(0);
  const mock = jest.spyOn(globalThis, 'fetch').mockImplementation(async (url, options) => {
    const body = JSON.parse(String(options?.body));
    if (String(url).endsWith('/retrieve')) {
      expect(body.claims).toEqual(['React', 'Docker']);
      return Response.json({ rows: [hit(0), hit(1)] });
    }
    const reports = body.resumes.map(({ id }: { id: string }) => ({
      id, title: 'Web', score: 50, quality: 50, recommendation: 'Review', reason: '',
      matched: [], missing: [], preferredMatched: [], preferredMissing: [], factors: [],
      evidence: [], responsibilities: [], eligibility: [], advice: [],
    }));
    return Response.json({ reports, mode: 'compare', model: 'Rules', asOf: '2026-12',
      delta: 0, version: '1.1', tasks: [], warnings: [] });
  });
  const base = { resumeId, description };
  const preview = await send(path).send(base).expect(200);
  const save = { ...base, save: true, revision: preview.body.revision, value: 'Unsupported 500%' };
  await send(path).send({ ...save, selected: [1] }).expect(422);
  const result = await send(path).send({ ...save, selected: [0] }).expect(201);
  expect(result.body.preview).toMatchObject({ skills: ['TypeScript', 'React'], public: false });
  expect(result.body.versions).toHaveLength(2);
  expect(await Resume.findById(resumeId).lean()).toMatchObject({ skills: ['TypeScript'], public: true });
  await profile(1);
  mock.mockClear();
  await send(path).send({ ...save, selected: [0] }).expect(409);
  expect(mock).not.toHaveBeenCalled();
});

test('project names cannot substantiate a skill and repeated imports cannot flood the same entry', () => {
  const resume = new Resume({ project: [{ name: 'AI Studio' }] });
  const rows = [claim('Projects', 'AI Studio: Built a React form'), claim('Projects', 'AI Studio: Built React forms'),
    claim('Technical skills', 'React'), claim('Technical skills', 'ReactJS')];
  expect(searchText(rows[0])).toBe('Built a React form');
  const items = recommend(resume, rows, rows.map((_, i) => hit(i)));
  expect(items.filter(row => row.verified).map(row => row.id)).toEqual([0, 2]);
});
