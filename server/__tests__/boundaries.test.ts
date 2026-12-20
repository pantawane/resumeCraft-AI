import request from 'supertest';
import app from '../server.js';

async function register(name: string) {
  const { body } = await request(app).post('/api/users/register')
    .send({ name, email: name + '@example.org', password: 'sample-password' }).expect(201);
  return { Authorization: 'Bearer ' + body.token };
}

test('private resumes stay owner-only and publishing hides owner identifiers', async () => {
  const owner = await register('owner');
  const other = await register('other');
  const { body } = await request(app).post('/api/resumes/create').set(owner)
    .send({ title: 'Draft' }).expect(201);
  const resumeId = body.resume._id;
  const publicPath = '/api/resumes/public/' + resumeId;
  await request(app).get(publicPath).expect(404);
  await request(app).get('/api/resumes/get/' + resumeId).set(other).expect(404);
  await request(app).delete('/api/resumes/delete/' + resumeId).set(other).expect(404);
  const update = { resumeId, resumeData: { title: 'Edited', public: true, userId: resumeId } };
  await request(app).put('/api/resumes/update').set(other).send(update).expect(404);
  const saved = await request(app).put('/api/resumes/update').set(owner).send(update).expect(200);
  expect(saved.body.resume.userId).toBe(body.resume.userId);
  const published = await request(app).get(publicPath).expect(200);
  expect(published.headers['cache-control']).toBe('no-store');
  expect(published.body.resume.title).toBe('Edited');
  expect(published.body.resume.userId).toBeUndefined();
});

test('job edits are scoped to owner and validated', async () => {
  const owner = await register('owner');
  const other = await register('other');
  const { body } = await request(app).post('/api/jobs/add').set(owner)
    .send({ company: 'Example', position: 'Developer' }).expect(201);
  const jobId = body.job._id;
  const edit = { jobId, status: 'offer', userId: jobId };
  await request(app).put('/api/jobs/update').set(other).send(edit).expect(404);
  await request(app).put('/api/jobs/update').set(owner).send({ jobId, status: 'unknown' }).expect(400);
  const saved = await request(app).put('/api/jobs/update').set(owner).send(edit).expect(200);
  expect(saved.body.job.userId).toBe(body.job.userId);
  await request(app).delete('/api/jobs/delete/' + jobId).set(other).expect(404);
  await request(app).delete('/api/jobs/delete/' + jobId).set(owner).expect(200);
});

test('image uploads require authentication and an allowed signature', async () => {
  const upload = () => request(app).put('/api/resumes/update')
    .field('resumeId', '012345678901234567890123')
    .field('resumeData', JSON.stringify({ personal_info: {} }))
    .attach('image', Buffer.from('invalid image'), 'photo.png');
  await upload().expect(401);
  await upload().set(await register('owner')).expect(415);
});

test('malformed JSON returns a generic client error', async () => {
  const response = await request(app).post('/api/users/login')
    .type('json').send('{invalid').expect(400);
  expect(response.body).toEqual({ message: 'Invalid request data' });
});

test('AI routes require authentication and cannot call external services in tests', async () => {
  const path = '/api/ai/analyze-ats';
  await request(app).post(path).expect(401);
  await request(app).post(path).set(await register('owner')).send({}).expect(503);
});

test('job links must use HTTP or HTTPS', async () => {
  const owner = await register('owner');
  await request(app).post('/api/jobs/add').set(owner)
    .send({ company: 'Example', position: 'Developer', jobUrl: 'file:///example' }).expect(400);
});

test('oversized photos return 413 before any provider call', async () => {
  const owner = await register('owner');
  await request(app).put('/api/resumes/update').set(owner)
    .attach('image', Buffer.alloc(5 * 1024 * 1024 + 1), 'photo.png').expect(413);
});

test('prepared applications preserve private evidence and date the first submission', async () => {
  const owner = await register('applicant');
  const other = await register('reader');
  const create = async () => (await request(app).post('/api/resumes/create').set(owner)
    .send({}).expect(201)).body.resume._id;
  const record = { company: 'Studio', position: 'Engineer', status: 'prepared', description: 'React required',
    matchScore: 0, originalResumeId: await create(), optimizedResumeId: await create(), coverLetter: 'My draft' };
  const add = (data: object) => request(app).post('/api/jobs/add').set(owner).send(data);
  await request(app).post('/api/jobs/add').set(other).send(record).expect(404);
  for (const invalid of [{ matchScore: 101 }, { matchScore: '50' }, { description: '' },
    { originalResumeId: record.optimizedResumeId }, { notes: [] }, { status: 'invalid' }]) {
    await add({ ...record, ...invalid }).expect(400);
  }
  const { body } = await add(record).expect(201);
  expect(body.job).toMatchObject({ ...record, appliedDate: null });
  const jobId = body.job._id;
  const update = async (data: object) => (await request(app).put('/api/jobs/update').set(owner)
    .send({ jobId, ...data }).expect(200)).body.job;
  const submitted = await update({ status: 'applied' });
  expect(submitted.appliedDate).toBeTruthy();
  await request(app).put('/api/jobs/update').set(owner)
    .send({ jobId, __v: body.job.__v, notes: 'Stale change' }).expect(409);
  expect(await update({ status: 'assessment' })).toMatchObject({ ...submitted, status: 'assessment',
    updatedAt: expect.any(String), __v: expect.any(Number) });
  expect((await request(app).get('/api/jobs/all').set(other)).body.jobs).toEqual([]);
  const summary = await request(app).get('/api/jobs/all?summary=true').set(owner).expect(200);
  expect(summary.body.jobs[0]).not.toHaveProperty('coverLetter');
  expect((await update({ description: 'Other role' })).matchScore).toBeNull();
});

test('a stale stage change cannot undo a newer decision', async () => {
  const owner = await register('stages');
  const { body } = await request(app).post('/api/jobs/add').set(owner)
    .send({ company: 'Team', position: 'Developer', status: 'saved' }).expect(201);
  const change = (status: string) => request(app).put('/api/jobs/update').set(owner)
    .send({ jobId: body.job._id, __v: body.job.__v, status });
  await change('interview').expect(200);
  await change('prepared').expect(409);
  const history = await request(app).get('/api/jobs/all').set(owner).expect(200);
  expect(history.body.jobs[0].status).toBe('interview');
});
