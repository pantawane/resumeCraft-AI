import { validResult } from '../controllers/matchingResults.js';
import { jest } from '@jest/globals';
import request from 'supertest';
import app from '../server.js';

const path = '/api/matching/analyze';
async function account(email: string) {
  const user = await request(app).post('/api/users/register')
    .send({ email, name: 'Sample', password: 'long-example' }).expect(201);
  return 'Bearer ' + user.body.token;
}

afterEach(() => { jest.restoreAllMocks(); });

test('matching requires login, valid modes, distinct IDs and owned resumes', async () => {
  await request(app).post(path).send({}).expect(401);
  const owner = await account('owner@example.org');
  const other = await account('other@example.org');
  const created = await request(app).post('/api/resumes/create').set('Authorization', owner)
    .send({ title: 'Private' }).expect(201);
  const id = created.body.resume._id;
  const call = jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Unexpected request'));
  for (const body of [{ mode: 'invalid', resumeIds: [id] }, { mode: 'match', resumeIds: ['bad'] },
    { mode: 'compare', resumeIds: [id,id] }, { mode: 'rank', resumeIds: [id] },
    { mode: 'match', resumeIds: [id], description: 'x'.repeat(20001) }]) {
    await request(app).post(path).set('Authorization', owner).send(body).expect(400);
  }
  await request(app).post(path).set('Authorization', other)
    .send({ mode: 'health', resumeIds: [id] }).expect(404);
  expect(call).not.toHaveBeenCalled();
});

test('the proxy keeps version order, omits contact fields and never falls back to a generative provider', async () => {
  const token = await account('review@example.org');
  const ids: string[] = [];
  for (const title of ['After', 'Before']) {
    const created = await request(app).post('/api/resumes/create').set('Authorization', token)
      .send({ title }).expect(201);
    ids.unshift(created.body.resume._id);
  }
  await request(app).put('/api/resumes/update').set('Authorization', token)
    .send({ resumeId: ids[0], resumeData: { personal_info: { full_name: 'Private Person', email: 'private@example.org' } } }).expect(200);
  const call = jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));
  const run = () => request(app).post(path).set('Authorization', token)
    .send({ mode: 'compare', resumeIds: ids, description: 'Test job' });
  await run().expect(503);
  expect(call.mock.calls[0][0]).toEqual('http://127.0.0.1:8014/score');
  const body = String(call.mock.calls[0][1]?.body);
  expect(body).not.toContain('private@example.org');
  expect(body).not.toContain('Private Person');
  expect(JSON.parse(body).resumes[0]).toMatchObject({ title: 'Before', hasName: true, hasContact: true });
  call.mockResolvedValueOnce(Response.json({ reports: null }));
  await run().expect(502);
  call.mockResolvedValueOnce(new Response('', { status: 429 }));
  await run().expect(429);
});

test('only ranking may reorder results and malformed evidence cannot reach the UI', () => {
  const row = {
    id: 'a', title: 'Sample', reason: '', recommendation: 'Review', score: 0, quality: 50,
    eligibility: [], advice: [], matched: [], missing: [], preferredMatched: [], preferredMissing: [],
    factors: [], evidence: [], responsibilities: [],
  };
  const result = {
    mode: 'rank', model: 'Rules only', version: '1.0', asOf: '2026-12', delta: null,
    tasks: [], warnings: [], reports: [row, { ...row, id: 'b' }],
  };
  const ids = ['b', 'a'];
  expect(validResult(result, 'rank', ids)).toBe(true);
  expect(validResult({ ...result, mode: 'compare' }, 'compare', ids)).toBe(false);
  expect(validResult({ ...result, reports: [row, row] }, 'rank', ids)).toBe(false);
  expect(validResult({ ...result, reports: [{ ...row, responsibilities: [{}] }, result.reports[1]] }, 'rank', ids)).toBe(false);
});
