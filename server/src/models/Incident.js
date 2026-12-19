import mongoose from 'mongoose';

const memberSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    role: {
      type: String,
      enum: ['owner', 'member'],
      required: true
    }
  },
  { _id: false }
);

const incidentSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true
    },
    severity: {
      type: String,
      enum: ['low', 'medium', 'high', 'critical'],
      required: true
    },
    environment: {
      type: String,
      enum: ['dev', 'staging', 'prod'],
      required: true
    },
    status: {
      type: String,
      enum: ['open', 'mitigating', 'resolved'],
      default: 'open'
    },
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    members: {
      type: [memberSchema],
      default: []
    },
    resolvedAt: {
      type: Date,
      default: null
    }
  },
  { timestamps: true }
);

incidentSchema.index({ 'members.userId': 1 });

export default mongoose.model('Incident', incidentSchema);
