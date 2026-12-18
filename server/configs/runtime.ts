import 'dotenv/config';
import { randomBytes } from 'node:crypto';

const environment = process.env.NODE_ENV ?? 'development';
export const isTest = environment === 'test';
export const isLocal = environment === 'development';
export const hosted = process.env.VERCEL === '1';

// Preview credentials must be explicitly scoped, never inherited from production.
if (process.env.VERCEL_ENV === 'preview') {
  if (!process.env.PREVIEW_MONGODB_URI || !process.env.PREVIEW_JWT_SECRET ||
      process.env.PREVIEW_MONGODB_URI === process.env.MONGODB_URI ||
      process.env.PREVIEW_JWT_SECRET === process.env.JWT_SECRET) {
    throw new Error('Preview requires separate MongoDB and JWT configuration.');
  }
  process.env.MONGODB_URI = process.env.PREVIEW_MONGODB_URI;
  process.env.JWT_SECRET = process.env.PREVIEW_JWT_SECRET;
}

if (isLocal) {
  const localUri = 'mongodb://127.0.0.1:27182/resumecraft_v2_dev';
  if (process.env.MONGODB_URI && process.env.MONGODB_URI !== localUri) {
    throw new Error('Development requires the dedicated loopback database.');
  }
  process.env.MONGODB_URI = localUri;
  process.env.JWT_SECRET ||= randomBytes(32).toString('hex');
} else if (isTest) {
  if (!/^mongodb:\/\/127\.0\.0\.1:\d+\/rc_test_[a-f0-9]{24}$/.test(process.env.MONGODB_URI ?? '')) {
    throw new Error('Tests require a disposable database.');
  }
} else if (environment !== 'production' || !process.env.CLIENT_ORIGIN || !process.env.MONGODB_URI || !process.env.JWT_SECRET) {
  throw new Error('Check server environment, client origin, MongoDB and JWT settings.');
}

export const providersDisabled = isTest || process.env.VERCEL_ENV === 'preview' || (isLocal && process.env.ENABLE_PROVIDERS !== 'true');
if (providersDisabled) {
  process.env.OPENAI_API_KEY = 'disabled';
  process.env.OPENAI_BASE_URL = 'http://127.0.0.1:1';
  process.env.IMAGEKIT_PRIVATE_KEY = 'disabled';
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error('Missing configuration: ' + name);
  return value;
}

export const mongoUri = required('MONGODB_URI');
export const jwtSecret = required('JWT_SECRET');
