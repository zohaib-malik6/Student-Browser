import mongoose from "mongoose";

export const ADMIN_AUDIT_TARGET_TYPES = [
  "USER",
  "APPLICATION",
  "PAYMENT",
  "BROWSER_SESSION",
  "LEGACY_SESSION",
  "PARTICIPANT",
  "SESSION_SHARE",
  "SUPPORT_TICKET",
];

const AdminAuditLogSchema = new mongoose.Schema(
  {
    adminId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    adminEmail: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    adminName: {
      type: String,
      default: "",
      trim: true,
      maxlength: 120,
    },
    action: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
      index: true,
    },
    targetType: {
      type: String,
      enum: ADMIN_AUDIT_TARGET_TYPES,
      required: true,
      index: true,
    },
    targetId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    targetLabel: {
      type: String,
      default: "",
      trim: true,
      maxlength: 180,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    ipAddress: {
      type: String,
      default: "",
      trim: true,
      maxlength: 80,
    },
  },
  { timestamps: true }
);

AdminAuditLogSchema.index({ createdAt: -1 });
AdminAuditLogSchema.index({ targetType: 1, targetId: 1, createdAt: -1 });

export default mongoose.models.AdminAuditLog ||
  mongoose.model("AdminAuditLog", AdminAuditLogSchema);