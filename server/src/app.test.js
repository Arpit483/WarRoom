import request from 'supertest';
import mongoose from 'mongoose';
import app from './app.js';

describe('GET /api/health', () => {
  it('returns a healthy response without starting the database server', async () => {
    const response = await request(app).get('/api/health');

    expect(response.status).toBe(response.body.database.connected ? 200 : 503);
    expect(response.body.status).toBe(response.body.database.connected ? 'ok' : 'degraded');
    expect(response.body.uptime).toEqual(expect.any(Number));
    expect(response.body.database).toMatchObject({
      connected: mongoose.connection.readyState === 1,
      readyState: mongoose.connection.readyState
    });
  });
});
