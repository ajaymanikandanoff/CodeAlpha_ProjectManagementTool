import mongoose from 'mongoose';

const projectSchema = new mongoose.Schema(
  {
    workspace: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    key: { type: String, required: true, uppercase: true, trim: true, maxlength: 8 },
    description: { type: String, default: '', maxlength: 1000 },
    status: {
      type: String,
      enum: ['planning', 'active', 'on_hold', 'completed'],
      default: 'active',
    },
    color: { type: String, default: '#6366F1' },
    deadline: { type: Date, default: null },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    members: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    taskCounter: { type: Number, default: 0 },
  },
  { timestamps: true }
);

projectSchema.index({ workspace: 1, key: 1 }, { unique: true });

export const Project = mongoose.model('Project', projectSchema);
