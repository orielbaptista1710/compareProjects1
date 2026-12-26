// models/BroadcastReceipt.js
import mongoose from 'mongoose';
import { OWNER_MODEL } from '../constants/roles.js';

// Written only when a person reads or clears a broadcast in their bell, so a
// broadcast isn't copied to every account.
const broadcastReceiptSchema = new mongoose.Schema({
  recipientId: { type: mongoose.Schema.Types.ObjectId, required: true },
  recipientModel: { type: String, enum: Object.values(OWNER_MODEL), required: true },
  broadcastId: { type: mongoose.Schema.Types.ObjectId, ref: 'Broadcast', required: true },
  readAt: { type: Date, default: null },
  hiddenAt: { type: Date, default: null },
});

broadcastReceiptSchema.index({ recipientId: 1, recipientModel: 1, broadcastId: 1 }, { unique: true });

export default mongoose.model('BroadcastReceipt', broadcastReceiptSchema);
