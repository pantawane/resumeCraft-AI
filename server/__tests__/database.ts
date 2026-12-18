import { mongoUri } from '../configs/runtime.js';
import mongoose from 'mongoose';

beforeAll(async () => {
  await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 5000 });
});

afterEach(async () => {
  const { host, port, name, collections } = mongoose.connection;
  if (host !== '127.0.0.1' || String(port) !== process.env.TEST_MONGO_PORT ||
      !/^rc_test_[a-f0-9]{24}$/.test(name)) {
    throw new Error('Refusing to clear an unrecognized database');
  }
  await Promise.all(Object.values(collections).map(collection => collection.deleteMany({})));
});

afterAll(() => mongoose.disconnect());
