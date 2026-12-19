import Incident from '../models/Incident.js';
import Task from '../models/Task.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { recordEvent } from '../utils/recordEvent.js';
import { emitToIncident } from '../sockets/emitter.js';

function isIncidentMember(incidentId, userId) {
  return Incident.exists({ _id: incidentId, 'members.userId': userId });
}

function idValue(value) {
  return value == null ? null : value.toString();
}

function taskChanges(before, after, fields) {
  const changes = {};
  for (const field of fields) {
    const from = field === 'assigneeId' ? idValue(before[field]) : before[field];
    const to = field === 'assigneeId' ? idValue(after[field]) : after[field];
    if (from !== to) {
      changes[field] = { from, to };
    }
  }
  return changes;
}

export const listTasks = asyncHandler(async (req, res) => {
  const tasks = await Task.find({
    incidentId: req.incident._id,
    archivedAt: null
  }).sort({ column: 1, position: 1, createdAt: 1 });

  res.status(200).json({ tasks });
});

export const createTask = asyncHandler(async (req, res) => {
  const { assigneeId = null, column = 'investigating', position, ...taskFields } = req.body;

  if (assigneeId && !(await isIncidentMember(req.incident._id, assigneeId))) {
    return res.status(400).json({ message: 'Assignee must be an incident member' });
  }

  let taskPosition = position;
  if (taskPosition === undefined) {
    const lastTask = await Task.findOne({
      incidentId: req.incident._id,
      column,
      archivedAt: null
    })
      .sort({ position: -1 })
      .select('position');
    taskPosition = (lastTask?.position ?? -1) + 1;
  }

  const task = await Task.create({
    ...taskFields,
    incidentId: req.incident._id,
    column,
    position: taskPosition,
    assigneeId,
    createdBy: req.user._id,
    updatedBy: req.user._id
  });

  let savedTask = task;
  let assignmentRejected = false;
  if (assigneeId && !(await isIncidentMember(req.incident._id, assigneeId))) {
    assignmentRejected = true;
    savedTask = await Task.findOneAndUpdate(
      {
        _id: task._id,
        incidentId: req.incident._id,
        assigneeId,
        archivedAt: null
      },
      {
        $set: { assigneeId: null, updatedBy: req.user._id },
        $inc: { version: 1 }
      },
      { returnDocument: 'after', runValidators: true }
    );
    if (!savedTask) {
      savedTask = await Task.findById(task._id);
    }
  }

  await recordEvent({
    incidentId: req.incident._id,
    actorId: req.user._id,
    type: 'task.created',
    data: {
      taskId: savedTask._id,
      title: savedTask.title,
      column: savedTask.column,
      position: savedTask.position,
      assigneeId: savedTask.assigneeId
    }
  });

  if (assignmentRejected) {
    emitToIncident(req.incident._id, 'task:created', { task: savedTask });
    return res.status(409).json({
      message: 'Assignee is no longer an incident member',
      task: savedTask
    });
  }

  emitToIncident(req.incident._id, 'task:created', { task: savedTask });
  res.status(201).json({ task: savedTask });
});

export const updateTask = asyncHandler(async (req, res) => {
  const { version, ...updates } = req.body;
  if (
    Object.hasOwn(updates, 'assigneeId') &&
    updates.assigneeId !== null &&
    !(await isIncidentMember(req.incident._id, updates.assigneeId))
  ) {
    return res.status(400).json({ message: 'Assignee must be an incident member' });
  }

  const filter = {
    _id: req.params.taskId,
    incidentId: req.incident._id,
    version,
    archivedAt: null
  };
  const currentTask = await Task.findOne(filter);
  if (!currentTask) {
    const latestTask = await Task.findOne({
      _id: req.params.taskId,
      incidentId: req.incident._id
    });
    return res.status(409).json({
      message: 'Task was changed by another request',
      task: latestTask
    });
  }

  const nextAssigneeId = Object.hasOwn(updates, 'assigneeId')
    ? updates.assigneeId
    : currentTask.assigneeId;
  if (
    nextAssigneeId &&
    !(await isIncidentMember(req.incident._id, nextAssigneeId))
  ) {
    return res.status(409).json({
      message: 'Task assignee is no longer an incident member',
      task: currentTask
    });
  }

  const changes = {};
  for (const [field, to] of Object.entries(updates)) {
    const from = field === 'assigneeId' ? idValue(currentTask[field]) : currentTask[field];
    const normalizedTo = field === 'assigneeId' ? idValue(to) : to;
    if (from !== normalizedTo) {
      changes[field] = { from, to: normalizedTo };
    }
  }

  if (Object.keys(changes).length === 0) {
    return res.status(200).json({ task: currentTask });
  }

  const task = await Task.findOneAndUpdate(
    filter,
    { $set: { ...updates, updatedBy: req.user._id }, $inc: { version: 1 } },
    { returnDocument: 'after', runValidators: true }
  );

  if (!task) {
    const latestTask = await Task.findOne({
      _id: req.params.taskId,
      incidentId: req.incident._id
    });
    return res.status(409).json({
      message: 'Task was changed by another request',
      task: latestTask
    });
  }

  let savedTask = task;
  let assignmentRejected = false;
  if (task.assigneeId && !(await isIncidentMember(req.incident._id, task.assigneeId))) {
    assignmentRejected = true;
    savedTask = await Task.findOneAndUpdate(
      {
        _id: task._id,
        incidentId: req.incident._id,
        version: task.version,
        assigneeId: task.assigneeId,
        archivedAt: null
      },
      {
        $set: { assigneeId: null, updatedBy: req.user._id },
        $inc: { version: 1 }
      },
      { returnDocument: 'after', runValidators: true }
    );
    if (!savedTask) {
      savedTask = await Task.findOne({
        _id: task._id,
        incidentId: req.incident._id
      });
    }
  }

  const finalChanges = taskChanges(currentTask, savedTask, Object.keys(updates));
  if (Object.keys(finalChanges).length > 0) {
    await recordEvent({
      incidentId: req.incident._id,
      actorId: req.user._id,
      type: 'task.updated',
      data: { taskId: task._id, changes: finalChanges }
    });
  }

  if (assignmentRejected) {
    emitToIncident(req.incident._id, 'task:updated', { task: savedTask });
    return res.status(409).json({
      message: 'Assignee is no longer an incident member',
      task: savedTask
    });
  }

  emitToIncident(req.incident._id, 'task:updated', { task: savedTask });
  res.status(200).json({ task: savedTask });
});

export const archiveTask = asyncHandler(async (req, res) => {
  const task = await Task.findOneAndUpdate(
    {
      _id: req.params.taskId,
      incidentId: req.incident._id,
      archivedAt: null
    },
    {
      $set: { archivedAt: new Date(), updatedBy: req.user._id },
      $inc: { version: 1 }
    },
    { returnDocument: 'after', runValidators: true }
  );

  if (!task) {
    return res.status(404).json({ message: 'Active task not found' });
  }

  await recordEvent({
    incidentId: req.incident._id,
    actorId: req.user._id,
    type: 'task.archived',
    data: { taskId: task._id, version: task.version }
  });

  emitToIncident(req.incident._id, 'task:archived', {
    taskId: task._id,
    version: task.version
  });
  res.status(200).json({ task });
});
