import request from 'supertest';
import app from '../server.js';

async function account(email: string) {
  const res = await request(app).post('/api/users/register')
    .send({ name: 'Example', email, password: 'example-testing' }).expect(201);
  return 'Bearer ' + res.body.token;
}

const path = '/api/profile';
const claim = { category: 'Technical skills', text: 'TypeScript', sources: ['sample.pdf'], status: 'pending' };

test('profile needs an authenticated account', async () => {
  await request(app).get(path).expect(401);
  await request(app).put(path).send({ claims: [] }).expect(401);
});

test('the profile stays private and supports review, conflict detection and deletion', async () => {
  const first = await account('first@example.org');
  const second = await account('second@example.org');
  const save = (revision: number, claims: unknown[]) => request(app).put(path)
    .set('Authorization', first).send({ revision, claims });
  await save(0, [claim]).expect(200, { revision: 1, claims: [claim] });
  await save(0, []).expect(409);
  const other = await request(app).get(path).set('Authorization', second).expect(200);
  expect(other.body).toEqual({ revision: 0, claims: [] });
  const verified = { ...claim, status: 'verified' };
  await save(1, [verified]).expect(200);
  await save(1, []).expect(409);
  await request(app).get(path).set('Authorization', first)
    .expect('Cache-Control', /no-store/).expect(200, { revision: 2, claims: [verified] });
  await save(2, []).expect(200, { revision: 3, claims: [] });
});

test('invalid claims never enter a profile', async () => {
  const token = await account('validation@example.org');
  for (const change of [{ sources: [] }, { status: 'automatic' }, { text: ' ' }, { category: 'unknown' }]) {
    await request(app).put(path).set('Authorization', token)
      .send({ revision: 0, claims: [{ ...claim, ...change }] }).expect(400);
  }
});

test('normalized duplicates and duplicate sources are rejected without advancing the revision', async () => {
  const token = await account('duplicates@example.org');
  const save = (claims: unknown[]) => request(app).put(path)
    .set('Authorization', token).send({ revision: 0, claims });
  await save([claim, { ...claim, text: '  TYPESCRIPT ' }]).expect(400);
  await save([{ ...claim, sources: ['a.pdf', 'a.pdf'] }]).expect(400);
  await save([claim, { ...claim, category: 'Projects' }]).expect(200);
});

test('two concurrent saves at the same revision allow exactly one writer', async () => {
  const token = await account('race@example.org');
  const save = (text: string) => request(app).put(path)
    .set('Authorization', token).send({ revision: 0, claims: [{ ...claim, text }] });
  const results = await Promise.all([save('First'), save('Second')]);
  expect(results.map(result => result.status).sort()).toEqual([200, 409]);
  const latest = await request(app).get(path).set('Authorization', token).expect(200);
  expect(latest.body).toEqual(results.find(result => result.status === 200)?.body);
});
