import mongoose from 'mongoose';
import { z } from 'zod';
import Event from '../models/Event.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const eventQuerySchema = z.object({
  cursor: z.string().regex(/^[a-f\d]{24}$/i).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20)
}).strict();

export const listEvents = asyncHandler(async (req, res) => {
  const { cursor, limit } = eventQuerySchema.parse(req.query);
  const filter = { incidentId: req.incident._id };
  if (cursor) {
    filter._id = { $lt: new mongoose.Types.ObjectId(cursor) };
  }

  const events = await Event.find(filter)
    .sort({ _id: -1 })
    .limit(limit)
    .populate('actorId', 'name email');

  res.status(200).json({
    events,
    nextCursor: events.length === limit ? events[events.length - 1]._id.toString() : null
  });
});
