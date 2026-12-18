import 'dotenv/config';
import { randomBytes } from 'node:crypto';

const environment = process.env.NODE_ENV ?? 'development';
export const isTest = environment === 'test';
export const isLocal = environment === 'development';
export const hosted = process.env.VERCEL === '1';

if (isLocal) {
  const localUri = 'mongodb://127.0.0.1:27017/resumecraft_v2_dev';
  if (process.env.MONGODB_URI && process.env.MONGODB_URI !== localUri) {
    throw new Error('Development requires the dedicated loopback database.');
  }
  process.env.MONGODB_URI = localUri;
  process.env.JWT_SECRET ||= randomBytes(32).toString('hex');
} else if (isTest) {
  if (!/^mongodb:\/\/127\.0\.0\.1:\d+\/rc_test_[a-f0-9]{24}$/.test(process.env.MONGODB_URI)) {
    throw new Error('Tests require a disposable database.');
  }
} else if (environment !== 'production' || !process.env.MONGODB_URI || !process.env.JWT_SECRET) {
  throw new Error('Check server environment, MongoDB and JWT settings.');
}

export const providersDisabled = isTest || (isLocal && process.env.ENABLE_PROVIDERS !== 'true');
if (providersDisabled) {
  process.env.OPENAI_API_KEY = 'disabled';
  process.env.OPENAI_BASE_URL = 'http://127.0.0.1:1';
  process.env.IMAGEKIT_PRIVATE_KEY = 'disabled';
}
