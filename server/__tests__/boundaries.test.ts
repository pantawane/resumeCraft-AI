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
