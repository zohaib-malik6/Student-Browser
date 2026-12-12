import mongoose from "mongoose";

const SessionShareSchema = new mongoose.Schema(
  {
    shareId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    sessionId: {
      type: String,
      required: true,
      index: true,
      trim: true,
    },
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    tokenHash: {
      type: String,
      required: true,
      unique: true,
    },
    tokenHint: {
      type: String,
      required: true,
      trim: true,
    },
    label: {
      type: String,
      default: "View-only share link",
      trim: true,
      maxlength: 80,
    },
    role: {
      type: String,
      enum: ["EDITOR", "VIEWER"],
      default: "EDITOR",
    },
    requireAuth: {
      type: Boolean,
      default: false,
    },
    expiresAt: {
      type: Date,
      default: null,
    },
    revokedAt: {
      type: Date,
      default: null,
    },
    revokedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    maxUses: {
      type: Number,
      default: null,
      min: 1,
    },
    useCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastUsedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true },
);

SessionShareSchema.index({ sessionId: 1, revokedAt: 1, createdAt: -1 });

export default mongoose.models.SessionShare ||
  mongoose.model("SessionShare", SessionShareSchema);
