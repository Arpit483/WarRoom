import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import app from '../app.js';
import Event from '../models/Event.js';
import Incident from '../models/Incident.js';
import Task from '../models/Task.js';
import User from '../models/User.js';
import { signToken } from '../utils/jwt.js';

let mongoServer;
let owner;
let member;
let outsider;
let ownerToken;
let memberToken;
let outsiderToken;

async function createIncident(token = ownerToken) {
  const response = await request(app)
    .post('/api/incidents')
    .set('Authorization', `Bearer ${token}`)
    .send({
      title: 'Production outage',
      severity: 'high',
      environment: 'prod'
    });

  expect(response.status).toBe(201);
  return response.body.incident;
}

async function createTask(incidentId, token = ownerToken, fields = {}) {
  return request(app)
    .post(`/api/incidents/${incidentId}/tasks`)
    .set('Authorization', `Bearer ${token}`)
    .send({ title: 'Inspect service', ...fields });
}

beforeAll(async () => {
  process.env.JWT_SECRET = 'test-secret-for-incidents-suite';
  process.env.JWT_EXPIRES_IN = '1h';
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  await Promise.all([User.init(), Incident.init(), Task.init(), Event.init()]);
});

beforeEach(async () => {
  await Promise.all([
    Event.deleteMany({}),
    Task.deleteMany({}),
    Incident.deleteMany({}),
    User.deleteMany({})
  ]);
  [owner, member, outsider] = await User.create([
    { name: 'Owner', email: 'owner@example.com', passwordHash: 'not-used' },
    { name: 'Member', email: 'member@example.com', passwordHash: 'not-used' },
    { name: 'Outsider', email: 'outsider@example.com', passwordHash: 'not-used' }
  ]);
  ownerToken = signToken(owner.id);
  memberToken = signToken(member.id);
  outsiderToken = signToken(outsider.id);
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

describe('incident, task, and event routes', () => {
  it('hides incidents from non-members', async () => {
    const incident = await createIncident();
    const response = await request(app)
      .get(`/api/incidents/${incident._id}`)
      .set('Authorization', `Bearer ${outsiderToken}`);

    expect(response.status).toBe(404);
  });

  it('creates and lists active tasks for incident members', async () => {
    const incident = await createIncident();
    const created = await createTask(incident._id);
    const listed = await request(app)
      .get(`/api/incidents/${incident._id}/tasks`)
      .set('Authorization', `Bearer ${ownerToken}`);

    expect(created.status).toBe(201);
    expect(created.body.task.version).toBe(1);
    expect(listed.status).toBe(200);
    expect(listed.body.tasks).toHaveLength(1);
    expect(listed.body.tasks[0]._id).toBe(created.body.task._id);
  });

  it('returns the latest task when an update uses a stale version', async () => {
    const incident = await createIncident();
    const created = await createTask(incident._id);
    await request(app)
      .patch(`/api/incidents/${incident._id}/tasks/${created.body.task._id}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ version: 1, column: 'mitigating' });

    const stale = await request(app)
      .patch(`/api/incidents/${incident._id}/tasks/${created.body.task._id}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ version: 1, title: 'Stale update' });

    expect(stale.status).toBe(409);
    expect(stale.body.task.version).toBe(2);
    expect(stale.body.task.column).toBe('mitigating');
  });

  it('records from/to column values when a task moves', async () => {
    const incident = await createIncident();
    const created = await createTask(incident._id);
    const update = await request(app)
      .patch(`/api/incidents/${incident._id}/tasks/${created.body.task._id}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ version: 1, column: 'mitigating' });
    const timeline = await request(app)
      .get(`/api/incidents/${incident._id}/events`)
      .set('Authorization', `Bearer ${ownerToken}`);
    const taskEvent = timeline.body.events.find((event) => event.type === 'task.updated');

    expect(update.status).toBe(200);
    expect(taskEvent.data.changes.column).toEqual({
      from: 'investigating',
      to: 'mitigating'
    });
  });

  it('rejects an assignee who is not an incident member', async () => {
    const incident = await createIncident();
    const response = await createTask(incident._id, ownerToken, {
      assigneeId: outsider.id
    });

    expect(response.status).toBe(400);
    expect(response.body.message).toMatch(/assignee must be an incident member/i);
  });

  it('adds members by email and records the membership event', async () => {
    const incident = await createIncident();
    const response = await request(app)
      .post(`/api/incidents/${incident._id}/members`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ email: member.email.toUpperCase() });
    const timeline = await request(app)
      .get(`/api/incidents/${incident._id}/events`)
      .set('Authorization', `Bearer ${ownerToken}`);

    expect(response.status).toBe(200);
    expect(response.body.incident.members).toHaveLength(2);
    expect(timeline.body.events.map((event) => event.type)).toContain('member.added');
  });

  it('unassigns a removed member and records both task and membership events', async () => {
    const incident = await createIncident();
    await request(app)
      .post(`/api/incidents/${incident._id}/members`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ email: member.email });
    const task = await createTask(incident._id, ownerToken, { assigneeId: member.id });

    const response = await request(app)
      .delete(`/api/incidents/${incident._id}/members/${member.id}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    const updatedTask = await Task.findById(task.body.task._id);
    const events = await Event.find({ incidentId: incident._id }).sort({ _id: 1 });

    expect(response.status).toBe(200);
    expect(updatedTask.assigneeId).toBeNull();
    expect(updatedTask.version).toBe(2);
    expect(events.map((event) => event.type)).toEqual(
      expect.arrayContaining(['task.updated', 'member.removed'])
    );
  });

  it('sets resolvedAt and records a status change', async () => {
    const incident = await createIncident();
    const response = await request(app)
      .patch(`/api/incidents/${incident._id}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ status: 'resolved' });

    expect(response.status).toBe(200);
    expect(response.body.incident.resolvedAt).toBeTruthy();
    expect(await Event.exists({ incidentId: incident._id, type: 'incident.status_changed' })).toBeTruthy();
  });
});
