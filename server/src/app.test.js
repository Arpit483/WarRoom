import request from 'supertest';
import app from './app.js';

describe('GET /api/health', () => {
  it('returns a healthy response without starting the database server', async () => {
    const response = await request(app).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });
});
