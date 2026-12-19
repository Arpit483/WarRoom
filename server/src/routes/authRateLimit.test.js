import request from 'supertest';

describe('authentication rate limiting', () => {
  it('returns 429 after the configured request limit', async () => {
    const previousEnv = process.env.NODE_ENV;
    const previousLimit = process.env.AUTH_RATE_LIMIT_MAX;
    const previousWindow = process.env.AUTH_RATE_LIMIT_WINDOW_MS;

    process.env.NODE_ENV = 'development';
    process.env.AUTH_RATE_LIMIT_MAX = '1';
    process.env.AUTH_RATE_LIMIT_WINDOW_MS = '60000';

    try {
      const { default: app } = await import('../app.js');
      const first = await request(app).post('/api/auth/login').send({});
      const second = await request(app).post('/api/auth/login').send({});

      expect(first.status).toBe(400);
      expect(second.status).toBe(429);
      expect(second.body.message).toMatch(/too many authentication attempts/i);
    } finally {
      if (previousEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = previousEnv;
      if (previousLimit === undefined) delete process.env.AUTH_RATE_LIMIT_MAX;
      else process.env.AUTH_RATE_LIMIT_MAX = previousLimit;
      if (previousWindow === undefined) delete process.env.AUTH_RATE_LIMIT_WINDOW_MS;
      else process.env.AUTH_RATE_LIMIT_WINDOW_MS = previousWindow;
    }
  });
});
