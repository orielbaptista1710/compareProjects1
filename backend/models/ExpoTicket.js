// models/ExpoTicket.js
import mongoose from 'mongoose';

// Expo answers a push with a ticket, and says only later (in the "receipt")
// whether the phone still exists. Expo keeps receipts for a day, so do we.
const expoTicketSchema = new mongoose.Schema({
  ticketId: { type: String, required: true },
  token: { type: String, required: true },
  createdAt: { type: Date, default: Date.now, expires: 24 * 60 * 60 },
});

export default mongoose.model('ExpoTicket', expoTicketSchema);
