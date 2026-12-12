import mongoose from "mongoose";

const SessionParticipantSchema = new mongoose.Schema(
  {
    participantId: {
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
    shareId: {
      type: String,
      default: null,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    displayName: {
      type: String,
      default: "Participant",
      trim: true,
      maxlength: 80,
    },
    role: {
      type: String,
      enum: ["OWNER", "EDITOR", "VIEWER"],
      default: "EDITOR",
    },
    connectionStatus: {
      type: String,
      enum: ["CONNECTED", "DISCONNECTED"],
      default: "CONNECTED",
    },
    joinedAt: {
      type: Date,
      default: Date.now,
    },
    lastSeenAt: {
      type: Date,
      default: Date.now,
    },
    revokedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true },
);

SessionParticipantSchema.index({ sessionId: 1, role: 1, revokedAt: 1 });

export default mongoose.models.SessionParticipant ||
  mongoose.model("SessionParticipant", SessionParticipantSchema);
