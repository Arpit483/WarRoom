import mongoose from 'mongoose';

const eventSchema = new mongoose.Schema(
  {
    incidentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Incident',
      required: true
    },
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    type: {
      type: String,
      required: true,
      enum: [
        'incident.created',
        'incident.status_changed',
        'member.added',
        'member.removed',
        'task.created',
        'task.updated',
        'task.archived'
      ]
    },
    data: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
      validate: {
        validator: (value) => value !== null && typeof value === 'object' && !Array.isArray(value),
        message: 'Event data must be an object'
      }
    }
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

eventSchema.index({ incidentId: 1, createdAt: 1, _id: 1 });

export default mongoose.model('Event', eventSchema);
