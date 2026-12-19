import mongoose from 'mongoose';
import Incident from '../models/Incident.js';
import Task from '../models/Task.js';
import User from '../models/User.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { recordEvent } from '../utils/recordEvent.js';
import { removeUserFromIncident } from '../sockets/emitter.js';
import { withIncidentPresenceLock } from '../sockets/presence.js';

export const createIncident = asyncHandler(async (req, res) => {
  const incident = await Incident.create({
    ...req.body,
    ownerId: req.user._id,
    members: [{ userId: req.user._id, role: 'owner' }],
    resolvedAt: req.body.status === 'resolved' ? new Date() : null
  });

  await recordEvent({
    incidentId: incident._id,
    actorId: req.user._id,
    type: 'incident.created',
    data: {
      title: incident.title,
      severity: incident.severity,
      environment: incident.environment,
      status: incident.status
    }
  });

  await incident.populate([
    { path: 'ownerId', select: 'name email' },
    { path: 'members.userId', select: 'name email' }
  ]);
  res.status(201).json({ incident });
});

export const listIncidents = asyncHandler(async (req, res) => {
  const incidents = await Incident.find({ 'members.userId': req.user._id })
    .sort({ updatedAt: -1 })
    .populate('ownerId', 'name email')
    .populate('members.userId', 'name email');

  res.status(200).json({ incidents });
});

export const getIncident = asyncHandler(async (req, res) => {
  await req.incident.populate([
    { path: 'ownerId', select: 'name email' },
    { path: 'members.userId', select: 'name email' }
  ]);
  res.status(200).json({ incident: req.incident });
});

export const updateIncident = asyncHandler(async (req, res) => {
  const updates = { ...req.body };
  const previousStatus = req.incident.status;

  if (Object.hasOwn(updates, 'status')) {
    if (updates.status === 'resolved' && previousStatus !== 'resolved') {
      updates.resolvedAt = new Date();
    } else if (updates.status !== 'resolved') {
      updates.resolvedAt = null;
    }
  }

  const incident = await Incident.findByIdAndUpdate(
    req.incident._id,
    { $set: updates },
    { returnDocument: 'after', runValidators: true }
  );

  if (updates.status !== undefined && updates.status !== previousStatus) {
    await recordEvent({
      incidentId: incident._id,
      actorId: req.user._id,
      type: 'incident.status_changed',
      data: { from: previousStatus, to: incident.status }
    });
  }

  await incident.populate([
    { path: 'ownerId', select: 'name email' },
    { path: 'members.userId', select: 'name email' }
  ]);
  res.status(200).json({ incident });
});

export const addIncidentMember = asyncHandler(async (req, res) => {
  const user = await User.findOne({ email: req.body.email });
  if (!user) {
    return res.status(404).json({ message: 'User not found' });
  }

  const incident = await Incident.findOneAndUpdate(
    {
      _id: req.incident._id,
      'members.userId': { $ne: user._id }
    },
    { $push: { members: { userId: user._id, role: 'member' } } },
    { returnDocument: 'after', runValidators: true }
  );
  if (!incident) {
    return res.status(409).json({ message: 'User is already an incident member' });
  }

  await recordEvent({
    incidentId: incident._id,
    actorId: req.user._id,
    type: 'member.added',
    data: { userId: user._id, email: user.email, role: 'member' }
  });

  await incident.populate([
    { path: 'ownerId', select: 'name email' },
    { path: 'members.userId', select: 'name email' }
  ]);
  res.status(200).json({ incident });
});

export const removeIncidentMember = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.userId)) {
    return res.status(404).json({ message: 'Incident member not found' });
  }

  const userId = new mongoose.Types.ObjectId(req.params.userId);
  const member = req.incident.members.find(({ userId: memberId }) => memberId.equals(userId));
  if (!member) {
    return res.status(404).json({ message: 'Incident member not found' });
  }
  if (member.role === 'owner') {
    return res.status(409).json({ message: 'The incident owner cannot be removed' });
  }

  const incident = await withIncidentPresenceLock(req.incident._id, async () => {
    const updatedIncident = await Incident.findOneAndUpdate(
      {
        _id: req.incident._id,
        members: { $elemMatch: { userId, role: 'member' } }
      },
      { $pull: { members: { userId } } },
      { returnDocument: 'after', runValidators: true }
    );
    if (updatedIncident) {
      removeUserFromIncident(updatedIncident._id, userId);
    }
    return updatedIncident;
  });
  if (!incident) {
    return res.status(404).json({ message: 'Incident member not found' });
  }

  const assignedTasks = await Task.find({
    incidentId: incident._id,
    assigneeId: userId,
    archivedAt: null
  });
  const taskEvents = [];
  for (const task of assignedTasks) {
    const updatedTask = await Task.findOneAndUpdate(
      {
        _id: task._id,
        incidentId: incident._id,
        assigneeId: userId,
        archivedAt: null
      },
      {
        $set: { assigneeId: null, updatedBy: req.user._id },
        $inc: { version: 1 }
      },
      { returnDocument: 'after', runValidators: true }
    );
    if (!updatedTask) {
      continue;
    }

    taskEvents.push({
      incidentId: incident._id,
      actorId: req.user._id,
      type: 'task.updated',
      data: {
        taskId: updatedTask._id,
        changes: { assigneeId: { from: userId, to: null } }
      }
    });
  }

  let eventError;
  for (const event of taskEvents) {
    try {
      await recordEvent(event);
    } catch (error) {
      eventError ||= error;
    }
  }
  try {
    await recordEvent({
      incidentId: incident._id,
      actorId: req.user._id,
      type: 'member.removed',
      data: { userId }
    });
  } catch (error) {
    eventError ||= error;
  }
  if (eventError) {
    throw eventError;
  }

  res.status(200).json({ incident });
});
