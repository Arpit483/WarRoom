import { Router } from 'express';
import { z } from 'zod';
import {
  addIncidentMember,
  createIncident,
  getIncident,
  listIncidents,
  removeIncidentMember,
  updateIncident
} from '../controllers/incidentController.js';
import { listEvents } from '../controllers/eventController.js';
import { archiveTask, createTask, listTasks, updateTask } from '../controllers/taskController.js';
import { requireIncidentMember, requireIncidentOwner } from '../middleware/incidentAccess.js';
import { validate } from '../middleware/validate.js';

const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i);
const taskCreateSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().max(5000).optional(),
  column: z.enum(['investigating', 'mitigating', 'resolved']).optional(),
  position: z.number().finite().min(0).optional(),
  assigneeId: objectIdSchema.nullable().optional()
}).strict();

const taskUpdateSchema = z.object({
  version: z.number().int().min(1),
  title: z.string().trim().min(1).max(200).optional(),
  description: z.string().max(5000).optional(),
  column: z.enum(['investigating', 'mitigating', 'resolved']).optional(),
  position: z.number().finite().min(0).optional(),
  assigneeId: objectIdSchema.nullable().optional()
}).strict().refine(
  (value) => Object.keys(value).some((key) => key !== 'version'),
  { message: 'At least one task field must be provided' }
);

const incidentCreateSchema = z.object({
  title: z.string().trim().min(1).max(200),
  severity: z.enum(['low', 'medium', 'high', 'critical']),
  environment: z.enum(['dev', 'staging', 'prod']),
  status: z.enum(['open', 'mitigating', 'resolved']).optional()
}).strict();

const incidentUpdateSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  severity: z.enum(['low', 'medium', 'high', 'critical']).optional(),
  environment: z.enum(['dev', 'staging', 'prod']).optional(),
  status: z.enum(['open', 'mitigating', 'resolved']).optional()
}).strict().refine((value) => Object.keys(value).length > 0, {
  message: 'At least one incident field must be provided'
});

const addMemberSchema = z.object({
  email: z.string().trim().email().toLowerCase()
}).strict();

const router = Router();

router.post('/', validate(incidentCreateSchema), createIncident);
router.get('/', listIncidents);
router.get('/:id', requireIncidentMember, getIncident);
router.patch('/:id', requireIncidentOwner, validate(incidentUpdateSchema), updateIncident);
router.post('/:id/members', requireIncidentOwner, validate(addMemberSchema), addIncidentMember);
router.delete('/:id/members/:userId', requireIncidentOwner, removeIncidentMember);
router.get('/:id/tasks', requireIncidentMember, listTasks);
router.post('/:id/tasks', requireIncidentMember, validate(taskCreateSchema), createTask);
router.patch('/:id/tasks/:taskId', requireIncidentMember, validate(taskUpdateSchema), updateTask);
router.delete('/:id/tasks/:taskId', requireIncidentMember, archiveTask);
router.get('/:id/events', requireIncidentMember, listEvents);

export default router;
