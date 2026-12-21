import express from 'express';
import request from 'supertest';
import { stageAccess, stageTrafficLimit } from '../middleware/stageAccess.js';

const invite = 'test'.repeat(10);
const app = express().use(stageAccess(invite)).use((_req, res) => res.sendStatus(204));

test('cloud rehearsal requires a separate invitation before registration', async () => {
  expect(() => stageAccess('')).toThrow();
  await request(app).get('/').expect(/synthetic test data/);
  await request(app).post('/api/users/register').expect(403);
  await request(app).post('/stage-access').type('form').send({ invitation: 'invalid' }).expect(403);
  await request(app).get('/api/stage-ready').expect(204);
  await request(app).post('/api/stage-ready').expect(403);
});

test('only GET readiness probes have a separate bounded request budget', async () => {
  const limited = express().use(stageTrafficLimit((_req, res) => res.sendStatus(429)))
    .use((_req, res) => res.sendStatus(204));
  await request(limited).get('/api/users/data').expect(429);
  await request(limited).post('/api/stage-ready').expect(429);
  for (let i = 0; i < 60; i++) await request(limited).get('/api/stage-ready').expect(204);
  await request(limited).get('/api/stage-ready').expect(429);
});

test('staging issues a secure cookie without exposing the invitation', async () => {
  const response = await request(app).post('/stage-access').type('form').send({ invitation: invite }).expect(303);
  const cookie = response.get('Set-Cookie')![0];
  expect(cookie).toContain('HttpOnly');
  expect(cookie).toContain('Secure');
  expect(cookie).not.toContain(invite);
  await request(app).get('/api/users/data').set('Cookie', cookie.split(';')[0]).expect(204);
});
