import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';

const directory = await mkdtemp(join(tmpdir(), 'resumecraft-test-'));
const mongo = spawn('mongod', ['--bind_ip', '127.0.0.1', '--port', '0', '--dbpath', directory],
  { windowsHide: true, stdio: ['ignore', 'pipe', 'inherit'] });
const stopped = once(mongo, 'close');
const timeout = setTimeout(() => mongo.kill(), 30000);

async function getPort(): Promise<number> {
  for await (const line of createInterface({ input: mongo.stdout })) {
    if (!line.startsWith('{')) continue;
    const record = JSON.parse(line);
    if (record.msg === 'Waiting for connections' && Number.isInteger(record.attr?.port)) return record.attr.port;
  }
  throw new Error('Test MongoDB failed to start. Check mongod on PATH.');
}

try {
  await once(mongo, 'spawn');
  const port = await getPort();
  clearTimeout(timeout);
  mongo.stdout.resume();
  const tests = spawn(process.execPath, [
    '--experimental-vm-modules', 'node_modules/jest/bin/jest.js', '--runInBand',
    '--detectOpenHandles', ...process.argv.slice(2)
  ], {
    stdio: 'inherit',
    env: { ...process.env, NODE_ENV: 'test', TEST_MONGO_PORT: String(port) }
  });
  const [code] = await once(tests, 'close');
  process.exitCode = code ?? 1;
} finally {
  clearTimeout(timeout);
  mongo.kill();
  await stopped.catch(() => {});
  await rm(directory, { recursive: true, force: true, maxRetries: 4 });
}
