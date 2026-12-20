import { isStage, stageSecret, workersEnabled } from './runtime.js';

const tokens = isStage ? {
  matcher: stageSecret('matcher_token'),
  renderer: stageSecret('renderer_token'),
} : null;

export function workerTarget(path: 'score' | 'retrieve' | 'render') {
  if (!workersEnabled) throw new Error('Workers disabled.');
  const host = path === 'render' ? 'renderer' : 'matcher';
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (tokens) headers.Authorization = 'Bearer ' + tokens[host];
  else headers['X-ResumeCraft'] = 'local-v1';
  return { url: 'http://' + (tokens ? host : '127.0.0.1') + ':8014/' + path, headers };
}
