import { cloudStage, isStage, stageSecret, workersEnabled } from './runtime.js';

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
  const address = tokens && !cloudStage ? host : '127.0.0.1';
  const port = cloudStage && host === 'renderer' ? 8015 : 8014;
  return { url: `http://${address}:${port}/${path}`, headers };
}
