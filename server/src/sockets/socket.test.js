import { createServer } from 'node:http';
import { io as createClient } from 'socket.io-client';
import mongoose from 'mongoose';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import app from '../app.js';
import Event from '../models/Event.js';
import Incident from '../models/Incident.js';
import Task from '../models/Task.js';
import User from '../models/User.js';
import { initSockets } from './index.js';
import { signToken } from '../utils/jwt.js';

let mongoServer;
let httpServer;
let ioServer;
let baseUrl;
let owner;
let member;
let outsider;
let ownerToken;
let memberToken;
let outsiderToken;
let incident;
const clients = new Set();

function connectClient(token) {
  const client = createClient(baseUrl, {
    auth: token ? { token } : {},
    transports: ['websocket'],
    reconnection: false,
    timeout: 3000
  });
  clients.add(client);
  return client;
}

function waitForConnection(client) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Socket connection timed out')), 3000);
    client.once('connect', () => {
      clearTimeout(timer);
      resolve();
    });
    client.once('connect_error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
}

function emitAck(client, eventName, payload) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${eventName} acknowledgement timed out`)), 3000);
    client.emit(eventName, payload, (response) => {
      clearTimeout(timer);
      resolve(response);
    });
  });
}

function waitForEvent(client, eventName, predicate = () => true) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      client.off(eventName, handler);
      reject(new Error(`Timed out waiting for ${eventName}`));
    }, 3000);
    const handler = (payload) => {
      if (!predicate(payload)) {
        return;
      }
      clearTimeout(timer);
      client.off(eventName, handler);
      resolve(payload);
    };
    client.on(eventName, handler);
  });
}

function isSocketInRoom(client, incidentId) {
  return ioServer.sockets.adapter.rooms
    .get(`incident:${incidentId}`)
    ?.has(client.id) || false;
}

async function join(client) {
  const response = await emitAck(client, 'incident:join', { incidentId: incident.id });
  expect(response.ok).toBe(true);
  return response;
}

beforeAll(async () => {
  process.env.JWT_SECRET = 'test-secret-for-socket-suite';
  process.env.JWT_EXPIRES_IN = '1h';
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  httpServer = createServer(app);
  ioServer = initSockets(httpServer);
  await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${httpServer.address().port}`;
});

beforeEach(async () => {
  for (const client of clients) {
    client.disconnect();
  }
  clients.clear();
  await Promise.all([
    Event.deleteMany({}),
    Task.deleteMany({}),
    Incident.deleteMany({}),
    User.deleteMany({})
  ]);
  [owner, member, outsider] = await User.create([
    { name: 'Owner', email: 'socket-owner@example.com', passwordHash: 'not-used' },
    { name: 'Member', email: 'socket-member@example.com', passwordHash: 'not-used' },
    { name: 'Outsider', email: 'socket-outsider@example.com', passwordHash: 'not-used' }
  ]);
  ownerToken = signToken(owner.id);
  memberToken = signToken(member.id);
  outsiderToken = signToken(outsider.id);
  incident = await Incident.create({
    title: 'Socket incident',
    severity: 'high',
    environment: 'prod',
    ownerId: owner._id,
    members: [
      { userId: owner._id, role: 'owner' },
      { userId: member._id, role: 'member' }
    ]
  });
});

afterAll(async () => {
  for (const client of clients) {
    client.disconnect();
  }
  await new Promise((resolve) => ioServer.close(resolve));
  await mongoose.disconnect();
  await mongoServer.stop();
});

describe('Socket.io incident rooms', () => {
  it('rejects a connection without a token', async () => {
    const client = connectClient();
    await expect(waitForConnection(client)).rejects.toThrow(/authentication|required/i);
  });

  it('rejects a non-member room join without joining', async () => {
    const client = connectClient(outsiderToken);
    await waitForConnection(client);

    const response = await emitAck(client, 'incident:join', { incidentId: incident.id });

    expect(response).toEqual({ ok: false, error: 'Incident not found' });
    expect(isSocketInRoom(client, incident.id)).toBe(false);
  });

  it('allows a member to join and returns the online user ids', async () => {
    const client = connectClient(memberToken);
    await waitForConnection(client);

    const response = await join(client);

    expect(response.onlineMembers).toContain(member.id);
    expect(isSocketInRoom(client, incident.id)).toBe(true);
  });

  it('broadcasts a REST-created task to other room members', async () => {
    const clientA = connectClient(ownerToken);
    const clientB = connectClient(memberToken);
    await Promise.all([waitForConnection(clientA), waitForConnection(clientB)]);
    await Promise.all([join(clientA), join(clientB)]);
    const received = waitForEvent(clientB, 'task:created');
    const recordedEvent = waitForEvent(
      clientB,
      'event:created',
      ({ event }) => event.type === 'task.created'
    );

    const response = await request(baseUrl)
      .post(`/api/incidents/${incident.id}/tasks`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ title: 'Check failing service' });

    expect(response.status).toBe(201);
    expect((await received).task._id).toBe(response.body.task._id);
    expect((await recordedEvent).event.data.taskId).toBe(response.body.task._id);
  });

  it('broadcasts task updates and archives after the REST writes', async () => {
    const ownerClient = connectClient(ownerToken);
    const memberClient = connectClient(memberToken);
    await Promise.all([waitForConnection(ownerClient), waitForConnection(memberClient)]);
    await Promise.all([join(ownerClient), join(memberClient)]);

    const created = await request(baseUrl)
      .post(`/api/incidents/${incident.id}/tasks`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ title: 'Update then archive' });
    const updateBroadcast = waitForEvent(memberClient, 'task:updated');
    const updated = await request(baseUrl)
      .patch(`/api/incidents/${incident.id}/tasks/${created.body.task._id}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ version: 1, column: 'mitigating' });
    expect(updated.status).toBe(200);
    expect((await updateBroadcast).task.version).toBe(2);

    const archiveBroadcast = waitForEvent(memberClient, 'task:archived');
    const archived = await request(baseUrl)
      .delete(`/api/incidents/${incident.id}/tasks/${created.body.task._id}`)
      .set('Authorization', `Bearer ${ownerToken}`);

    expect(archived.status).toBe(200);
    expect(await archiveBroadcast).toMatchObject({
      taskId: created.body.task._id,
      version: 3
    });
  });

  it('removes a removed member socket so it receives no subsequent task events', async () => {
    const memberClient = connectClient(memberToken);
    await waitForConnection(memberClient);
    await join(memberClient);

    const removed = await request(baseUrl)
      .delete(`/api/incidents/${incident.id}/members/${member.id}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(removed.status).toBe(200);
    expect(isSocketInRoom(memberClient, incident.id)).toBe(false);

    let taskReceived = false;
    memberClient.once('task:created', () => {
      taskReceived = true;
    });
    const response = await request(baseUrl)
      .post(`/api/incidents/${incident.id}/tasks`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ title: 'A later task' });

    expect(response.status).toBe(201);
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(taskReceived).toBe(false);
  });

  it('keeps a user online until their last socket leaves', async () => {
    const observer = connectClient(ownerToken);
    const first = connectClient(memberToken);
    const second = connectClient(memberToken);
    await Promise.all([waitForConnection(observer), waitForConnection(first), waitForConnection(second)]);
    await join(observer);
    await join(first);
    await join(second);

    let wentOffline = false;
    observer.on('presence:changed', ({ userId, online }) => {
      if (userId === member.id && online === false) {
        wentOffline = true;
      }
    });
    first.disconnect();
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(wentOffline).toBe(false);

    const offline = waitForEvent(
      observer,
      'presence:changed',
      ({ userId, online }) => userId === member.id && online === false
    );
    second.disconnect();
    expect((await offline).online).toBe(false);
  });

  it('returns only events newer than afterEventId, oldest first', async () => {
    const [older, cursor, newer] = await Event.create([
      { incidentId: incident._id, actorId: owner._id, type: 'incident.created', data: { n: 1 } },
      { incidentId: incident._id, actorId: owner._id, type: 'incident.created', data: { n: 2 } },
      { incidentId: incident._id, actorId: owner._id, type: 'incident.created', data: { n: 3 } }
    ]);
    const client = connectClient(ownerToken);
    await waitForConnection(client);

    const response = await emitAck(client, 'incident:join', {
      incidentId: incident.id,
      afterEventId: cursor.id
    });

    expect(response.ok).toBe(true);
    expect(response.missedEvents.map((event) => event._id)).toEqual([newer.id]);
    expect(response.missedEvents.map((event) => event._id)).not.toContain(older.id);
  });
});
