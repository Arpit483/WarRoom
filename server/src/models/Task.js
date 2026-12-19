import mongoose from 'mongoose';

const taskSchema = new mongoose.Schema(
  {
    incidentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Incident',
      required: true
    },
    title: {
      type: String,
      required: true,
      trim: true
    },
    description: {
      type: String,
      default: ''
    },
    column: {
      type: String,
      enum: ['investigating', 'mitigating', 'resolved'],
      default: 'investigating'
    },
    position: {
      type: Number,
      default: 0,
      min: 0
    },
    assigneeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    version: {
      type: Number,
      default: 1,
      min: 1
    },
    archivedAt: {
      type: Date,
      default: null
    }
  },
  { timestamps: true }
);

taskSchema.index({ incidentId: 1, column: 1, position: 1 });

export default mongoose.model('Task', taskSchema);
