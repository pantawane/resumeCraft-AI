import { randomBytes } from 'node:crypto';

const port = process.env.TEST_MONGO_PORT;
if (process.env.NODE_ENV !== 'test' || !/^[1-9][0-9]{0,4}$/.test(port ?? '')) {
  throw new Error('Use npm test to start a disposable database.');
}
process.env.MONGODB_URI = 'mongodb://127.0.0.1:' + port + '/rc_test_' + randomBytes(12).toString('hex');
process.env.JWT_SECRET = randomBytes(32).toString('hex');
process.env.OPENAI_API_KEY = 'disabled';
process.env.OPENAI_BASE_URL = 'http://127.0.0.1:1';
process.env.IMAGEKIT_PRIVATE_KEY = 'disabled';
