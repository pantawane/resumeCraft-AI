// Run inside only the disposable Compose API, after the synthetic Chrome journey.
import assert from 'node:assert/strict';

assert.equal(process.env.NODE_ENV, 'staging');
const api = 'http://127.0.0.1:5000/api/';
const headers = { 'Content-Type': 'application/json' };
function request(path, body) {
  return fetch(api + path, {
    method: body ? 'POST' : 'GET', headers, body: JSON.stringify(body),
    redirect: 'error', signal: AbortSignal.timeout(55000),
  });
}

const login = await request('users/login', { email: 'test@example.org', password: 'test-example-2026' });
assert.equal(login.status, 200);
headers.Authorization = 'Bearer ' + (await login.json()).token;
const { resumes } = await (await request('users/resumes')).json();
assert.ok(resumes.length);
const expected = process.argv[2] === 'down' ? 503 : 200;
const match = await request('matching/analyze', { mode: 'health', resumeIds: [resumes[0]._id] });
assert.equal(match.status, expected);
const render = await request('documents/render', {
  resume: { personal_info: { full_name: 'Sample Candidate' }, skills: ['Python'] },
});
assert.equal(render.status, expected);
assert.equal((await request('ai/analyze-ats', {})).status, 503);
console.log('PASS both worker routes returned', expected, 'and external AI stayed disabled');
