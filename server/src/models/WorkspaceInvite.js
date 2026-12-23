import mongoose from 'mongoose';

const workspaceInviteSchema = new mongoose.Schema(
  {
    workspace: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', required: true, index: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    role: { type: String, enum: ['admin', 'member', 'viewer'], default: 'member' },
    token: { type: String, required: true, unique: true, index: true },
    invitedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);

workspaceInviteSchema.index({ workspace: 1, email: 1 }, { unique: true });

export const WorkspaceInvite = mongoose.model('WorkspaceInvite', workspaceInviteSchema);
