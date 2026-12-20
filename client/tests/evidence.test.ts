import assert from 'node:assert/strict'
import test from 'node:test'
import { conflicts, extractClaims, mergeClaims, type Claim } from '../src/utils/evidence.ts'

function entry(text: string): Claim {
  return { category: 'Personal details', text, sources: ['first.pdf'], status: 'pending' }
}

test('section parsing keeps sources, punctuation and review state', () => {
  const claims = extractClaims('Test User\nTechnical Skills\nLanguages: C++, C#, Go\nProjects\nTest project', 'sample.pdf')
  assert.deepEqual(claims.map(c => c.text), ['Test User', 'C++', 'C#', 'Go', 'Test project'])
  assert.equal(claims[3].category, 'Technical skills')
  assert.equal(claims[4].category, 'Projects')
  assert.ok(claims.every(c => c.status === 'pending' && c.sources[0] === 'sample.pdf'))
})

test('duplicates retain prior decisions and distinct sources without mutating the original', () => {
  const first: Claim = { ...entry('Jane Doe'), status: 'verified' }
  const second = { ...entry('  JANE   Doe'), sources: ['second.pdf'] }
  const result = mergeClaims([first], [second, second, { ...second, category: 'Projects' }])
  assert.equal(result.length, 2)
  assert.deepEqual(result[0], { ...first, sources: ['first.pdf', 'second.pdf'] })
  assert.deepEqual(first.sources, ['first.pdf'])
})

test('competing contact details stop conflicting when excluded', () => {
  const first = entry('one@example.org')
  const second = entry('two@example.org')
  assert.equal(conflicts([first, second]).size, 2)
  assert.equal(conflicts([first, { ...second, status: 'excluded' }]).size, 0)
})

test('different numeric claims are flagged instead of merged', () => {
  const claims = ['15', '25'].map(n => entry('Reduced API latency by ' + n + ' percent'))
  assert.equal(mergeClaims([], claims).length, 2)
  assert.equal(conflicts(claims).size, 2)
})

test('limit errors leave the original review intact', () => {
  const first = entry('Example')
  assert.throws(() => mergeClaims([first], [entry('a'.repeat(2001))]))
  assert.equal(first.text, 'Example')
})

test('a shared email does not hide conflicting phone numbers', () => {
  const items = [entry('me@example.org 1234567890'), entry('me@example.org 9876543210')]
  assert.equal(conflicts(items).size, 2)
})

test('bullets ending in a section name remain evidence', () => {
  const rows = extractClaims('Experience\n• Led three projects\n• Improved user experience', 'work.pdf')
  assert.deepEqual(rows.map(row => row.text), ['Led three projects', 'Improved user experience'])
})

test('PDF line wraps retain one summary, skill phrases, parenthetical lists and project attribution', () => {
  const rows = extractClaims('Summary\nWeb engineer building\naccessible tools.\nTechnical Skills\nTools: Prompt\nEngineering, Testing (Jest, Vitest)\nProjects\nDemo — Web tool GitHub\n• Built React\ninterfaces.\n• Added tests.\nEducation\nDegree', 'sample.pdf')
  assert.deepEqual(rows.map(r => r.text), ['Web engineer building accessible tools.', 'Prompt Engineering',
    'Testing (Jest, Vitest)', 'Demo — Web tool GitHub', 'Demo: Built React interfaces.', 'Demo: Added tests.', 'Degree'])
  assert.ok(rows.every(row => row.status === 'pending'))
})

test('no automatic assignment to a project after a different unrecognized title', () => {
  const rows = extractClaims('Projects\nDemo — Web app GitHub\n• Built a form.\nOther — Service\n• Added tests.', 'sample.pdf')
  assert.equal(rows.at(-1)?.text, 'Added tests.')
})

test('import preserves ordering and skill labels independently for shared claims', () => {
  const a = extractClaims('Technical Skills\nLanguages: SQL, Python', 'one.pdf', new Map())
  const b = extractClaims('Technical Skills\nData: Python, SQL', 'two.pdf', new Map())
  const sql = mergeClaims(a, b).find(row => row.text === 'SQL')
  assert.deepEqual(sql?.layout?.map(row => [row.source, row.order, row.group]),
    [['one.pdf', 0, 'Languages'], ['two.pdf', 1, 'Data']])
})
