import mongoose from 'mongoose';

export const SESSION_STATUSES = [
  'PROVISIONING',
  'RUNNING',
  'DISCONNECTED',
  'IDLE',
  'STOPPED',
  'FAILED',
  'EXPIRED',
];

export const BROWSER_STATUSES = [
  'LAUNCHING',
  'READY',
  'PAGE_LOADED',
  'SESSION_EXPIRED',
  'CRASHED',
  'CLOSED',
];

export const CONNECTION_STATUSES = ['ONLINE', 'RECONNECTING', 'OFFLINE'];

const BrowserSessionSchema = new mongoose.Schema(
  {
    sessionId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    workerId: {
      type: String,
      default: '',
      trim: true,
    },
    status: {
      type: String,
      enum: SESSION_STATUSES,
      default: 'PROVISIONING',
      index: true,
    },
    browserStatus: {
      type: String,
      enum: BROWSER_STATUSES,
      default: 'LAUNCHING',
    },
    connectionStatus: {
      type: String,
      enum: CONNECTION_STATUSES,
      default: 'OFFLINE',
    },
    targetUrl: {
      type: String,
      required: true,
      trim: true,
    },
    currentUrl: {
      type: String,
      default: '',
      trim: true,
    },
    pageTitle: {
      type: String,
      default: '',
      trim: true,
    },
    statusReason: {
      type: String,
      default: '',
      trim: true,
    },
    ownerConnected: {
      type: Boolean,
      default: false,
    },
    activeViewerCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastActivityAt: {
      type: Date,
      default: Date.now,
    },
    lastHeartbeatAt: {
      type: Date,
      default: null,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true,
    },
    stoppedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

BrowserSessionSchema.index({ ownerId: 1, status: 1, createdAt: -1 });

export default mongoose.models.BrowserSession ||
  mongoose.model('BrowserSession', BrowserSessionSchema);