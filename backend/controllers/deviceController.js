// controllers/deviceController.js
//
// Browsers and phones that allowed notifications. Knowing the token is what
// allows changing a device: only that device and the push service have it.
import mongoose from 'mongoose';
import Device from '../models/Device.js';
import { broadcastsForDevice, recordOpen } from '../services/broadcastService.js';
import { deviceSchema, deviceTokenSchema, expoTokenSchema } from '../validators/requestValidators.js';

const NOBODY = () => ({ recipientId: null, recipientModel: null });

// recipientOf(req): the logged-in account, never anything from the body.
// Without it the device is stored for nobody, which is also how logout unlinks it.
export const registerDevice = (recipientOf = NOBODY) => async (req, res) => {
  const parsed = deviceSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Invalid device' });
  const { token, ...device } = parsed.data;
  await Device.updateOne(
    { token },
    { $set: { ...device, type: device.platform === 'web' ? 'web' : 'expo', lastSeenAt: new Date(), ...recipientOf(req) } },
    { upsert: true, setDefaultsOnInsert: true }
  );
  res.json({ success: true });
};

// Someone tapped a broadcast's alert. Same answer whether it counted or not.
export const openBroadcast = async (req, res) => {
  const { broadcastId, deviceId } = req.params;
  if ([broadcastId, deviceId].every((id) => mongoose.isValidObjectId(id))) await recordOpen(broadcastId, deviceId);
  res.status(204).end();
};

// The app's list of admin messages. POST, so the token stays out of the address and logs.
export const getDeviceMessages = async (req, res) => {
  const parsed = expoTokenSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Invalid device' });
  res.json({ success: true, items: await broadcastsForDevice(parsed.data.token) });
};

export const removeDevice = async (req, res) => {
  const parsed = deviceTokenSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Invalid device' });
  await Device.deleteOne({ token: parsed.data.token });
  res.json({ success: true });
};
