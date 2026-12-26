// models/Broadcast.js
import mongoose from 'mongoose';
import { AUDIENCES, SITE_PATH } from '../constants/notifications.js';

// One message from an admin to everyone. Kept forever, as the audit record.
const broadcastSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    body: { type: String, required: true },
    link: { type: String, required: true, match: SITE_PATH },
    audience: { type: String, enum: AUDIENCES, required: true },
    // null: every city
    city: { type: String, default: null },
    // Photo of the linked project
    image: { type: String, default: null },
    sendAt: { type: Date, default: Date.now },
    sentBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // Made by the admin's page for each composed message, so a double click or a
    // repeated request can't send it twice
    requestId: { type: String, required: true, unique: true },
    status: { type: String, enum: ['scheduled', 'sending', 'sent', 'cancelled'], default: 'sending' },
    // The last device handed to a batch; sending continues after it
    cursor: { type: mongoose.Schema.Types.ObjectId, default: null },
    sentCount: { type: Number, default: 0 },
    failedCount: { type: Number, default: 0 },
    openedCount: { type: Number, default: 0 }, // devices that tapped the alert
    finishedAt: Date,
    cancelledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

broadcastSchema.index({ createdAt: -1 });
broadcastSchema.index({ status: 1, sendAt: 1 }); // unfinished and scheduled ones
broadcastSchema.index({ sendAt: -1 }); // the bell, and the same-day warning

export default mongoose.model('Broadcast', broadcastSchema);
