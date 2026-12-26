// controllers/deviceController.js
//
// Browsers and phones that allowed notifications. Knowing the token is what
// allows changing a device: only that device and the push service have it.
import mongoose from 'mongoose';
import Device from '../models/Device.js';
import { broadcastsForDevice, recordOpen } from '../services/broadcastService.js';

const WEB_TOKEN = /^[\w:.-]{20,4096}$/;
const EXPO_TOKEN = /^Expo(nent)?PushToken\[[\w-]{10,200}\]$/;

const readToken = (req, pattern) => {
  const token = req.body?.token;
  return typeof token === 'string' && pattern.test(token) ? token : null;
};

// What the body may set, or null when it isn't valid
const readDevice = (req) => {
  const { platform, offers } = req.body ?? {};
  if (platform === 'web') return readToken(req, WEB_TOKEN) && { type: 'web', platform };
  if (!['android', 'ios'].includes(platform) || !readToken(req, EXPO_TOKEN)) return null;
  // The app asks about offers separately (Apple guideline 4.5.4), so it must say
  return typeof offers === 'boolean' ? { type: 'expo', platform, offers } : null;
};

const CITY = /^[\p{L}\p{M}][\p{L}\p{M} .'()-]{1,59}$/u;
// Left as stored when the device doesn't say; a city we can't read is no city
const readCity = ({ city }) => {
  if (city === undefined) return {};
  return { city: typeof city === 'string' && CITY.test(city.trim()) ? city.trim() : null };
};

const NOBODY = () => ({ recipientId: null, recipientModel: null });

// recipientOf(req): the logged-in account, never anything from the body.
// Without it the device is stored for nobody, which is also how logout unlinks it.
export const registerDevice = (recipientOf = NOBODY) => async (req, res) => {
  const device = readDevice(req);
  if (!device) return res.status(400).json({ message: 'Invalid device' });
  await Device.updateOne(
    { token: req.body.token },
    { $set: { ...device, ...readCity(req.body), lastSeenAt: new Date(), ...recipientOf(req) } },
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
  const token = readToken(req, EXPO_TOKEN);
  if (!token) return res.status(400).json({ message: 'Invalid device' });
  res.json({ success: true, items: await broadcastsForDevice(token) });
};

export const removeDevice = async (req, res) => {
  const token = readToken(req, WEB_TOKEN) ?? readToken(req, EXPO_TOKEN);
  if (!token) return res.status(400).json({ message: 'Invalid device' });
  await Device.deleteOne({ token });
  res.json({ success: true });
};
