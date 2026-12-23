import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, minlength: 6, select: false },
    googleId: { type: String, index: true, sparse: true },
    authProvider: { type: String, enum: ['local', 'google'], default: 'local' },
    jobTitle: { type: String, default: 'Product Builder', trim: true, maxlength: 80 },
    bio: { type: String, default: '', maxlength: 300 },
    avatarColor: { type: String, default: '#4F46E5' },
    avatarUrl: { type: String, default: '' },
    notificationPrefs: {
      taskAssigned: { type: Boolean, default: true },
      comments: { type: Boolean, default: true },
      deadlines: { type: Boolean, default: true },
      statusChanges: { type: Boolean, default: true },
    },
    resetOtpHash: { type: String, select: false },
    resetOtpExpires: { type: Date, select: false },
    resetOtpAttempts: { type: Number, default: 0, select: false },
    resetTokenHash: { type: String, select: false },
    resetTokenExpires: { type: Date, select: false },
  },
  { timestamps: true }
);

userSchema.pre('save', async function hashPassword(next) {
  if (!this.isModified('password') || !this.password) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

userSchema.methods.comparePassword = function comparePassword(candidate) {
  if (!this.password) return Promise.resolve(false);
  return bcrypt.compare(candidate, this.password);
};

userSchema.methods.toSafeJSON = function toSafeJSON() {
  return {
    _id: this._id,
    name: this.name,
    email: this.email,
    jobTitle: this.jobTitle,
    bio: this.bio,
    avatarColor: this.avatarColor,
    avatarUrl: this.avatarUrl,
    notificationPrefs: this.notificationPrefs,
    createdAt: this.createdAt,
  };
};

export const User = mongoose.model('User', userSchema);
