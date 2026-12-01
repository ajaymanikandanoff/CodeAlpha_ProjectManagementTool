import mongoose from 'mongoose';

const activitySchema = new mongoose.Schema(
  {
    workspace: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', required: true, index: true },
    project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', default: null },
    task: { type: mongoose.Schema.Types.ObjectId, ref: 'Task', default: null },
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    action: { type: String, required: true },
    targetType: {
      type: String,
      enum: ['workspace', 'project', 'task', 'comment', 'member', 'attachment'],
      required: true,
    },
    targetTitle: { type: String, required: true },
    details: { type: String, default: '' },
  },
  { timestamps: true }
);

activitySchema.index({ workspace: 1, createdAt: -1 });

export const Activity = mongoose.model('Activity', activitySchema);
