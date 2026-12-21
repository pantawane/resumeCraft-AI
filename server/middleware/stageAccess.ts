import { createHash, timingSafeEqual } from 'node:crypto';
import express from 'express';
import rateLimit from 'express-rate-limit';

// A separate invitation protects the entire rehearsal, including signup and public links.
export function stageTrafficLimit(applicationLimit: express.RequestHandler): express.RequestHandler {
  // Render probes every five seconds, exceeding the normal 100 requests per 15 minutes.
  const probes = rateLimit({ windowMs: 60_000, max: 60 });
  return (req, res, next) => {
    const limit = req.method === 'GET' && req.path === '/api/stage-ready' ? probes : applicationLimit;
    return limit(req, res, next);
  };
}

export function stageAccess(invitation: string) {
  if (!/^[a-zA-Z0-9_-]{24,128}$/.test(invitation)) throw new Error('Missing staging invitation.');
  const digest = (value: string) => createHash('sha256').update(value).digest();
  const expected = digest(invitation);
  const ticket = digest('browser:' + invitation).toString('hex');
  const router = express.Router();
  router.post('/stage-access', rateLimit({ windowMs: 60000, max: 10 }),
    express.urlencoded({ extended: false, limit: '1kb' }), (req, res) => {
      const value = req.body?.invitation;
      if (typeof value !== 'string' || !timingSafeEqual(digest(value), expected)) {
        return res.status(403).send('Invalid invitation. Go back to try again.');
      }
      res.cookie('__Host-rcstage', ticket, {
        httpOnly: true, secure: true, sameSite: 'strict', path: '/', maxAge: 8 * 3600000,
      });
      return res.redirect(303, '/');
    });
  router.use((req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    if ((req.method === 'GET' && req.path === '/api/stage-ready') ||
        req.headers.cookie?.split(/; */).includes('__Host-rcstage=' + ticket)) return next();
    if (req.path.startsWith('/api/') || req.method !== 'GET') {
      return res.status(403).json({ message: 'Staging invitation required.' });
    }
    return res.type('html').send(`<!doctype html><html lang="en"><meta charset="utf-8">
      <title>ResumeCraft AI | Staging</title><main><h1>ResumeCraft AI staging</h1>
      <p>Use synthetic test data only.</p><form method="post" action="/stage-access">
      <label>Staging invitation <input type="password" required name="invitation"></label>
      <button>Continue</button></form></main></html>`);
  });
  return router;
}
