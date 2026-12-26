// models/BroadcastOpen.js
import mongoose from 'mongoose';

// A device whose owner tapped a broadcast's alert. Only here so a second tap isn't
// counted: the total is Broadcast.openedCount, so these can go after a while.
const broadcastOpenSchema = new mongoose.Schema({
  broadcastId: { type: mongoose.Schema.Types.ObjectId, required: true },
  deviceId: { type: mongoose.Schema.Types.ObjectId, required: true },
  createdAt: { type: Date, default: Date.now, expires: 90 * 24 * 60 * 60 },
});

broadcastOpenSchema.index({ broadcastId: 1, deviceId: 1 }, { unique: true });

export default mongoose.model('BroadcastOpen', broadcastOpenSchema);
