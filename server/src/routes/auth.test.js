import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import app from '../app.js';
import User from '../models/User.js';

const account = {
  name: 'War Room User',
  email: 'member@example.com',
  password: 'secure-password-123'
};

let mongoServer;

beforeAll(async () => {
  process.env.JWT_SECRET = 'test-secret-for-auth-suite';
  process.env.JWT_EXPIRES_IN = '1h';
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
});

beforeEach(async () => {
  await User.deleteMany({});
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

describe('authentication routes', () => {
  it('registers a user without returning the password hash', async () => {
    const response = await request(app).post('/api/auth/register').send(account);

    expect(response.status).toBe(201);
    expect(response.body.token).toEqual(expect.any(String));
    expect(response.body.user).toMatchObject({
      name: account.name,
      email: account.email
    });
    expect(response.body.user.passwordHash).toBeUndefined();
  });

  it('returns 409 when registering an existing email', async () => {
    await request(app).post('/api/auth/register').send(account);
    const response = await request(app).post('/api/auth/register').send(account);

    expect(response.status).toBe(409);
  });

  it('logs in with valid credentials', async () => {
    await request(app).post('/api/auth/register').send(account);
    const response = await request(app).post('/api/auth/login').send({
      email: account.email,
      password: account.password
    });

    expect(response.status).toBe(200);
    expect(response.body.token).toEqual(expect.any(String));
    expect(response.body.user.passwordHash).toBeUndefined();
  });

  it('returns a generic 401 for a wrong password', async () => {
    await request(app).post('/api/auth/register').send(account);
    const response = await request(app).post('/api/auth/login').send({
      email: account.email,
      password: 'incorrect-password'
    });

    expect(response.status).toBe(401);
    expect(response.body.message).toBe('Invalid email or password');
  });

  it('rejects GET /me without a token', async () => {
    const response = await request(app).get('/api/auth/me');

    expect(response.status).toBe(401);
  });
});
