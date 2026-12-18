import type { Request, Response, NextFunction } from 'express';
// Never send database, provider or parser messages back to the browser.
export function errorHandler(error: Error & { code?: number | string; type?: string }, req: Request, res: Response, next: NextFunction) {
  if (res.headersSent) return next(error);
  const fail = (status: number, message: string) => res.status(status).json({ message });
  if (error.type === 'entity.too.large' || error.code === 'LIMIT_FILE_SIZE') {
    return fail(413, 'Request exceeds the size limit');
  }
  if (error.code === 11000) return fail(409, 'Record already exists');
  if (error.name === 'MulterError' || error.type === 'entity.parse.failed' ||
      error.name === 'ValidationError' || error.name === 'CastError') {
    return fail(400, 'Invalid request data');
  }
  console.error('Request failed', req.method, req.route?.path, error.name);
  return fail(500, 'Internal server error');
}

export function notFound(req: Request, res: Response) {
  return res.status(404).json({ message: 'Route not found' });
}
