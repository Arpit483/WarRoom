import 'dotenv/config';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import Event from '../models/Event.js';
import Incident from '../models/Incident.js';
import Task from '../models/Task.js';
import User from '../models/User.js';
import { connectDB } from '../config/db.js';

const demoAccounts = [
  { name: 'Demo Responder One', email: 'demo1@warroom.dev' },
  { name: 'Demo Responder Two', email: 'demo2@warroom.dev' }
];
const demoPassword = 'Demo@1234';
const incidentTitle = 'Checkout API returning 500s';
const taskDefinitions = [
  {
    title: 'Inspect checkout error traces',
    description: 'Identify the first failing request in the checkout path.',
    column: 'investigating',
    position: 0,
    assignee: 0
  },
  {
    title: 'Check payment gateway health',
    description: 'Confirm the upstream payment provider is responding.',
    column: 'investigating',
    position: 1,
    assignee: 1
  },
  {
    title: 'Roll back checkout deploy',
    description: 'Prepare a rollback if the latest deploy is the cause.',
    column: 'mitigating',
    position: 0,
    assignee: 0
  },
  {
    title: 'Verify database connection pool',
    description: 'Check for exhausted or failing database connections.',
    column: 'mitigating',
    position: 1,
    assignee: 1
  },
  {
    title: 'Confirm successful checkout flow',
    description: 'Run a test checkout and verify the resulting order.',
    column: 'resolved',
    position: 0,
    assignee: 0
  }
];

async function createEventIfMissing(incidentId, actorId, type, data, match = {}) {
  const exists = await Event.exists({ incidentId, type, ...match });
  if (!exists) {
    await Event.create({
      incidentId,
      actorId,
      type,
      data
    });
  }
}

async function resetDemoData() {
  const users = await User.find({ email: { $in: demoAccounts.map(({ email }) => email) } });
  if (users.length > 0) {
    const userIds = users.map(({ _id }) => _id);
    const incidents = await Incident.find({
      title: incidentTitle,
      $or: [
        { ownerId: { $in: userIds } },
        { 'members.userId': { $in: userIds } }
      ]
    }).select('_id');
    const incidentIds = incidents.map(({ _id }) => _id);
    if (incidentIds.length > 0) {
      await Promise.all([
        Task.deleteMany({ incidentId: { $in: incidentIds } }),
        Event.deleteMany({ incidentId: { $in: incidentIds } }),
        Incident.deleteMany({ _id: { $in: incidentIds } })
      ]);
    }
  }
  await User.deleteMany({ email: { $in: demoAccounts.map(({ email }) => email) } });
}

async function seedDemoData() {
  if (process.argv.includes('--reset')) {
    await resetDemoData();
  }

  const users = [];
  for (const account of demoAccounts) {
    const passwordHash = await bcrypt.hash(demoPassword, 12);
    const user = await User.findOneAndUpdate(
      { email: account.email },
      { $set: { ...account, passwordHash } },
      { upsert: true, returnDocument: 'after', runValidators: true }
    );
    users.push(user);
  }

  let incident = await Incident.findOne({
    title: incidentTitle,
    ownerId: users[0]._id
  });
  if (!incident) {
    incident = await Incident.create({
      title: incidentTitle,
      severity: 'high',
      environment: 'prod',
      status: 'open',
      ownerId: users[0]._id,
      members: [
        { userId: users[0]._id, role: 'owner' },
        { userId: users[1]._id, role: 'member' }
      ]
    });
  } else {
    incident.severity = 'high';
    incident.environment = 'prod';
    incident.status = 'open';
    incident.members = [
      { userId: users[0]._id, role: 'owner' },
      { userId: users[1]._id, role: 'member' }
    ];
    await incident.save();
  }

  await createEventIfMissing(
    incident._id,
    users[0]._id,
    'incident.created',
    { title: incident.title, severity: incident.severity, environment: incident.environment }
  );
  await createEventIfMissing(
    incident._id,
    users[0]._id,
    'member.added',
    { userId: users[1]._id, email: users[1].email, role: 'member' },
    { 'data.userId': users[1]._id }
  );

  for (const definition of taskDefinitions) {
    let task = await Task.findOne({ incidentId: incident._id, title: definition.title });
    if (!task) {
      task = await Task.create({
        incidentId: incident._id,
        title: definition.title,
        description: definition.description,
        column: definition.column,
        position: definition.position,
        assigneeId: users[definition.assignee]._id,
        createdBy: users[0]._id,
        updatedBy: users[0]._id
      });
    }
    await createEventIfMissing(
      incident._id,
      users[0]._id,
      'task.created',
      {
        taskId: task._id,
        title: task.title,
        column: task.column,
        position: task.position,
        assigneeId: task.assigneeId
      },
      { 'data.taskId': task._id }
    );
  }

  console.log('Demo data is ready.');
  console.log(`Email: ${demoAccounts[0].email} | Password: ${demoPassword}`);
  console.log(`Email: ${demoAccounts[1].email} | Password: ${demoPassword}`);
}

try {
  await connectDB();
  await seedDemoData();
} catch (error) {
  console.error(`Seed failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
