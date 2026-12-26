// models/Device.js
import mongoose from 'mongoose';
import { OWNER_MODEL } from '../constants/roles.js';

// One browser or phone that allowed notifications. The recipient is
// empty while nobody is logged in on it.
const deviceSchema = new mongoose.Schema({
  token: { type: String, required: true, unique: true },
  type: { type: String, enum: ['web', 'expo'], required: true },
  platform: { type: String, enum: ['web', 'android', 'ios'], required: true },
  // Admin broadcasts. In the app it is a separate choice; on the site the question
  // before the browser's own already mentions offers.
  offers: { type: Boolean, default: true },
  recipientId: { type: mongoose.Schema.Types.ObjectId, default: null },
  recipientModel: { type: String, enum: [...Object.values(OWNER_MODEL), null], default: null },
  // The city chosen in the header (site) or location screen (app)
  city: { type: String, default: null },
  lastSeenAt: { type: Date, default: Date.now },
});

deviceSchema.index({ recipientId: 1, recipientModel: 1 });

export default mongoose.model('Device', deviceSchema);
