import { jest } from '@jest/globals';
import request from 'supertest';
import app from '../server.js';

const path = '/api/documents/';
const resume = {
  personal_info: { full_name: 'Riley', image: 'private image' }, skills: ['Web: React, Python, Vue', 'React'],
  project: [{ name: 'Maps', description: 'Built React forms.', repository: 'https://example.org/project' }],
};
async function account(email: string) {
  const res = await request(app).post('/api/users/register')
    .send({ name: 'Sample', email, password: 'long-example' }).expect(201);
  return 'Bearer ' + res.body.token;
}

afterEach(() => { jest.restoreAllMocks(); });

test('letters use an owned saved version and ignore invented input and ATS values', async () => {
  const owner = await account('writer@example.org');
  const other = await account('reader@example.org');
  const created = await request(app).post('/api/resumes/create').set('Authorization', owner).send({}).expect(201);
  const resumeId = created.body.resume._id;
  const body = { resumeId, role: 'Frontend Developer', company: 'Example', description: 'React and Kubernetes',
    skills: ['Kubernetes'], experience: 'Improved speed by 99%', score: 100 };
  const post = (token: string, data = body) => request(app).post(path + 'letter').set('Authorization', token).send(data);
  await request(app).post(path + 'letter').send(body).expect(401);
  await post(other).expect(404);
  await post(owner, { ...body, company: '' }).expect(400);
  await post(owner).expect(422);
  await request(app).put('/api/resumes/update').set('Authorization', owner).send({ resumeId, resumeData: resume }).expect(200);
  const response = await post(owner).expect(200);
  expect(response.body.skills).toEqual(['React']);
  expect(response.body.text).toContain('Riley');
  expect(response.body.text).toContain('Maps');
  expect(response.body.text).not.toMatch(/Kubernetes|99%|100|Python/);
  expect(response.body.sources[0].text).toBe('Built React forms.');
  expect((await post(owner, { ...body, score: 5 })).body).toEqual(response.body);
});

test('rendering limits inputs, strips photos, validates replies and reports service failures', async () => {
  const token = await account('print@example.org');
  const post = (data: object) => request(app).post(path + 'render').set('Authorization', token).send(data);
  const mock = jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));
  await request(app).post(path + 'render').send({ resume }).expect(401);
  await post({ tex: 'arbitrary' }).expect(400);
  await post({ resume: { ...resume, professional_summary: 'x'.repeat(65000) } }).expect(413);
  expect(mock).not.toHaveBeenCalled();
  await post({ resume }).expect(503);
  expect(mock.mock.calls[0][0]).toBe('http://127.0.0.1:8014/render');
  expect(String(mock.mock.calls[0][1]?.body)).not.toContain('private image');
  mock.mockResolvedValueOnce(Response.json({ detail: 'Shorten content' }, { status: 422 }));
  await post({ resume }).expect(422);
  mock.mockResolvedValueOnce(Response.json({ invalid: true }));
  await post({ resume }).expect(502);
  mock.mockResolvedValueOnce(Response.json({ pdf: 'JVBERi0=', preview: 'iVBORw==', tex: 'source', fill: 95 }));
  await post({ resume }).expect(200).expect('Cache-Control', 'private, no-store');
});
