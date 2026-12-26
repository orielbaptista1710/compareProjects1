// models/Notification.js
import mongoose from 'mongoose';
import { OWNER_MODEL } from '../constants/roles.js';
import { SITE_PATH } from '../constants/notifications.js';

// One personal message, shown in the bell. The recipient is an id plus a model
// (like Property.userId + ownerModel): a User and a Customer are different people
// even if their ids matched.
const notificationSchema = new mongoose.Schema(
  {
    recipientId: { type: mongoose.Schema.Types.ObjectId, refPath: 'recipientModel', required: true },
    recipientModel: { type: String, enum: Object.values(OWNER_MODEL), required: true },
    type: { type: String, required: true },
    title: { type: String, required: true },
    body: { type: String, required: true },
    link: { type: String, required: true, match: SITE_PATH },
    readAt: { type: Date, default: null },
    // Set when the person clears it from their bell. Records are never deleted:
    // they are the audit trail.
    hiddenAt: { type: Date, default: null },
    // For audit: the admin whose decision caused it (none for an enquiry) and
    // the listings it is about (several for a bulk review)
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    propertyIds: [mongoose.Schema.Types.ObjectId],
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

notificationSchema.index({ recipientId: 1, recipientModel: 1, createdAt: -1 }); // the bell's list
notificationSchema.index({ recipientId: 1, recipientModel: 1, readAt: 1 }); // unread count, mark all
notificationSchema.index({ createdAt: -1 }); // the admin's audit list

export default mongoose.model('Notification', notificationSchema);
