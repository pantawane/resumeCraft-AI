// Synthetic private-network probe. This process never reads account or database settings.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const token = (await readFile('/run/secrets/matcher_token', 'utf8')).trim();
const description = 'Required: Python and SQL. Responsibilities: Build reliable data pipelines and test APIs.';
const resume = {
  id: 'sample', title: 'Data developer', summary: 'Developer', hasName: true, hasContact: true,
  experience: [], education: ['B.Tech'], evidence: ['Built Python data pipelines with SQL.'],
  skills: ['Python', 'SQL'],
};

async function post(path, body, expected = 200, credential = token) {
  const response = await fetch('http://matcher:8014/' + path, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
    headers: { Authorization: 'Bearer ' + credential, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  assert.equal(response.status, expected, path + ' response status');
  return response.json();
}

await post('score', {}, 401, 'invalid');
await post('render', {}, 404);
const request = {
  description, mode: 'rank', asOf: '2026-12',
  resumes: [resume, { ...resume, id: 'other', title: 'Other', skills: ['CSS'], evidence: ['Designed web layouts.'] }],
};
const result = await post('score', request);
assert.equal(result.reports.length, 2);
assert.equal(result.reports[0].id, resume.id);
assert.ok(result.reports[0].score > result.reports[1].score);
assert.deepEqual(await post('score', request), result);
const evidence = await post('retrieve', { description, claims: resume.evidence });
assert.equal(evidence.semantic, true);
assert.equal(evidence.rows[0].index, 0);
console.log('PASS private Node-to-Python authentication, ranking, repeatability and retrieval');
