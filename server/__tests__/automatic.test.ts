import { recommend, searchText } from '../controllers/optimizer.js';
import { removeRepeatedCount } from '../controllers/candidatePlans.js';
import { jest } from '@jest/globals';
import request from 'supertest';
import app from '../server.js';
import Resume from '../models/Resume.js';

const path = '/api/optimizer/automatic';
const description = 'Develop React and TypeScript applications in Docker.';
const signup = async (name: string) => {
  const result = await request(app).post('/api/users/register')
    .send({ name, email: name + '@example.org', password: 'test-only-password' }).expect(201);
  return 'Bearer ' + result.body.token;
};

afterEach(() => { jest.restoreAllMocks(); });

async function fixture() {
  const token = await signup('builder');
  const post = (route: string) => request(app).post(route).set('Authorization', token);
  const create = async (title: string) =>
    (await post('/api/resumes/create').send({ title }).expect(201)).body.resume._id;
  const id = await create('Web');
  await create('Other');
  await Resume.updateOne({ _id: id }, { public: true, skills: ['Java', 'TypeScript'] });
  await request(app).put('/api/profile').set('Authorization', token).send({ revision: 0,
    claims: ['React', 'Docker'].map((text, i) => ({ text, category: 'Technical skills',
      status: i ? 'pending' : 'verified', sources: ['sample.pdf'] })) }).expect(200);
  return { id, token, run: () => post(path).send({ description, public: true, skills: ['Fake'] }) };
}

function matcher(options: { regress?: boolean; overflow?: boolean; broken?: boolean; preferConcise?: boolean; longPage?: boolean } = {}) {
  return jest.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
    const body = JSON.parse(String(init?.body));
    if (String(url).endsWith('/render')) {
      if (options.longPage && body.project.some((p: {description: string}) =>
        p.description.includes('TypeScript, React') && p.description.includes('Deployed'))) {
        return new Response('', { status: 422 });
      }
      if (options.overflow && body.skills.includes('React')) return new Response('', { status: 422 });
      return Response.json(options.broken ? {} : { pdf: 'JVBER...', fill: 95 });
    }
    if (String(url).endsWith('/retrieve')) {
      return Response.json({ rows: body.claims.map((text: string, index: number) =>
        ({ index, rank: index + 1, matches: [text] })).reverse() });
    }
    const reports = body.resumes.map((row: { id: string; title: string; skills: string[]; evidence: string[] }) => ({
      id: row.id, title: row.title, quality: 75, recommendation: 'Check', reason: '',
      score: row.title === 'Other' ? 30 :
        options.preferConcise && row.evidence.some(line => line.includes('Deployed') && !line.includes('TypeScript, React')) ? 90 :
        row.skills.includes('React') ? options.regress ? 40 : 85 : 70,
      matched: [], missing: [], preferredMatched: [], preferredMissing: [], factors: [],
      evidence: [], responsibilities: [], eligibility: [], advice: [],
    }));
    return Response.json({ reports, mode: body.mode, model: 'Rules', asOf: body.asOf,
      delta: null, version: '1.1', tasks: [], warnings: [] });
  });
}

test('only originals are ranked, private copies use approved evidence and retries preserve edits', async () => {
  const { id, run } = await fixture();
  const other = await signup('observer');
  await request(app).post('/api/resumes/create').set('Authorization', other).send({ title: 'Private' }).expect(201);
  matcher();
  const { body } = await run().expect(201);
  expect(body.ranking.reports).toHaveLength(2);
  expect(body.comparison.reports[1].score).toBe(85);
  expect(body.pending).toBe(1);
  const copy = await Resume.findById(body.saved._id).select('+versionRoot').lean();
  expect(String(copy?.versionRoot)).toBe(id);
  expect(copy).toMatchObject({ template: 'tecnoai', public: false, skills: ['TypeScript', 'Java', 'React'] });
  expect(await Resume.findById(id).lean()).toMatchObject({ public: true, skills: ['Java', 'TypeScript'] });
  await Resume.updateOne({ _id: body.saved._id }, { title: 'My edit', skills: ['Java'] });
  const retry = await run().expect(200);
  expect(retry.body.saved.title).toBe('My edit');
  expect(retry.body.saved._id).toBe(body.saved._id);
  expect(retry.body.saved.skills).toBeUndefined();
  expect(retry.body.comparison.reports.map((row: { score: number }) => row.score)).toEqual([70, 70]);
  expect(retry.body.fill).toBeUndefined();
  expect(retry.body.ranking.reports).toHaveLength(2);
  expect(await Resume.countDocuments()).toBe(4);
});

test.each([{ regress: true }, { overflow: true }])('falls back safely on %j', async options => {
  const { run } = await fixture();
  matcher(options);
  const { body } = await run().expect(201);
  expect(body.changes).toEqual([]);
  expect(body.comparison.reports[1].score).toBe(70);
});

test('invalid requests and failed rendering cannot write a draft', async () => {
  await request(app).post(path).send({ description }).expect(401);
  const token = await signup('empty');
  await request(app).post(path).set('Authorization', token).send({ description: ' ' }).expect(400);
  await request(app).post(path).set('Authorization', token).send({ description }).expect(422);
  const { run } = await fixture();
  matcher({ broken: true });
  await run().expect(502);
  expect(await Resume.countDocuments()).toBe(2);
});

test('reordering keeps verified evidence attached to the correct project', async () => {
  const { id, token, run } = await fixture();
  await Resume.updateOne({ _id: id }, { project: [{ name: 'First' }, { name: 'Second' }] });
  await Resume.updateOne({ title: 'Other' }, { project: [{ name: 'Extra', description: 'Unverified' }] });
  const claims = ['First: Built React UI', 'Extra: Tested React UI'].map(text =>
    ({ category: 'Projects', text, status: 'verified', sources: ['sample.pdf'] }));
  await request(app).put('/api/profile').set('Authorization', token).send({ revision: 1, claims }).expect(200);
  matcher();
  const { body } = await run().expect(201);
  const copy = await Resume.findById(body.saved._id).lean();
  expect(copy?.project.map(p => [p.name, p.description])).toEqual([
    ['Extra', 'Tested React UI'], ['Second', undefined], ['First', 'Built React UI'],
  ]);
});

test.each([{ preferConcise: true }, { longPage: true }])('keeps verified project work in a shorter layout %j', async options => {
  const { id, token, run } = await fixture();
  const original = 'TypeScript, React, CSS, Node\nBuilt the interface.\nCovered the API with tests.';
  const repository = 'https://example.org/web';
  await Resume.updateOne({ _id: id }, { project: [{ name: 'Web', description: original, repository }] });
  const claims = [
    { category: 'Projects', text: 'Web: Deployed React with Docker.', status: 'verified', sources: ['review'] },
    { category: 'Projects', text: 'Web: Unconfirmed work.', status: 'pending', sources: ['import'] },
  ];
  await request(app).put('/api/profile').set('Authorization', token).send({ revision: 1, claims }).expect(200);
  matcher(options);
  const { body } = await run().expect(201);
  expect(body.shortened).toEqual(['Web']);
  expect(body.changes).toHaveLength(1);
  const copy = await Resume.findById(body.saved._id).lean();
  expect(copy?.project[0].description).toContain('Deployed React with Docker.');
  expect(copy?.project[0].description).not.toContain('Unconfirmed');
  expect(copy?.project[0].repository).toBe(repository);
  expect((await Resume.findById(id).lean())?.project[0].description).toBe(original);
});

test('only collapses the exact repeated count for the same project subject', () => {
  const text = 'Tested entity resolution (1,200 unique records) and failure recovery.';
  expect(removeRepeatedCount(text, 'Implemented entity resolution for 1,200 unique records.'))
    .toBe('Tested entity resolution and failure recovery.');
  for (const different of ['Checked 1,200 unique records.', 'Tested entity resolution for 11,200 unique records.',
    'Tested entity resolution for 1,200 unique records per day.']) {
    expect(removeRepeatedCount(text, different)).toBe(text);
  }
});

test('a verified project alternative replaces the description, retaining links and skipping pending variants', async () => {
  const { id, token, run } = await fixture();
  const repository = 'https://example.org/calendar';
  await Resume.updateOne({ _id: id }, { project: [{ name: 'Calendar', repository, description: 'TypeScript, React' }] });
  const claims = ['Calendar: [Delivery] Deployed and monitored builds.', 'Calendar: [Other] Unconfirmed claim.']
    .map((text, i) => ({ category: 'Projects', text, sources: ['Review'], status: i ? 'pending' : 'verified' }));
  await request(app).put('/api/profile').set('Authorization', token).send({ revision: 1, claims }).expect(200);
  matcher({ preferConcise: true });
  const { body } = await run().expect(201);
  expect(body.changes.map((item: {claim: string}) => item.claim)).toEqual([claims[0].text]);
  const copy = await Resume.findById(body.saved._id).lean();
  expect(copy?.project[0]).toMatchObject({ type: 'Delivery', description: 'Deployed and monitored builds.', repository });
  expect((await Resume.findById(id).lean())?.project[0].description).toBe('TypeScript, React');
  expect((await run().expect(200)).body.saved._id).toBe(body.saved._id);
});

test('project focus is not evidence and alternatives require relevance, verification and consistent metrics', () => {
  const entry = { category: 'Projects', text: 'Calendar: [Python] Tested retry behavior.', sources: ['Review'], status: 'verified' };
  const resume = new Resume({ project: [{ name: 'Calendar', description: 'Tested 4 routes.' }] });
  const hit = { index: 0, matches: [], rank: 1.2 };
  expect(searchText(entry)).toBe('Tested retry behavior.');
  expect(recommend(resume, [entry], [hit])).toEqual([]);
  expect(recommend(resume, [entry], [hit], true)[0].verified).toBe(true);
  expect(recommend(resume, [entry], [{ ...hit, rank: 0.8 }], true)[0].verified).toBe(false);
  expect(recommend(resume, [{ ...entry, status: 'pending' }], [hit], true)[0].verified).toBe(false);
  const conflict = { ...entry, text: 'Calendar: [Testing] Tested 9 routes.\nVerified retries.' };
  expect(recommend(resume, [conflict], [hit], true)[0].verified).toBe(false);
});
