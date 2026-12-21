import { atlasStageUri } from '../configs/atlasStage.js';

const password = 'a'.repeat(64);
const host = 'rc-v2-stage.abc123.mongodb.net';

test('pins the staging namespace, user and TLS options', () => {
  const uri = new URL(atlasStageUri(host, password));
  expect(uri.protocol).toBe('mongodb+srv:');
  expect(uri.hostname).toBe(host);
  expect(uri.username).toBe('rc_stage');
  expect(uri.pathname).toBe('/resumecraft_stage');
  expect(uri.searchParams.get('tls')).toBe('true');
  expect(uri.searchParams.get('authSource')).toBe('admin');
});

test.each(['', 'localhost', 'production.abc123.mongodb.net', host + '.example.org',
  host + '/other', host + '?tls=false', 'admin@' + host, host + ':27017'])(
  'rejects an invalid staging host %s', value => {
    expect(() => atlasStageUri(value, password)).toThrow('Invalid staging');
  });

test('rejects invalid credentials without disclosing the value', () => {
  expect(() => atlasStageUri(host, 'unsafe@host')).toThrow(/^Invalid staging Atlas host or password\.$/);
});
