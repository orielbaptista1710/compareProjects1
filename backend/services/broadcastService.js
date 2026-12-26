// services/broadcastService.js
//
// Messages from an admin to everyone: sending them in batches, and showing them
// in each person's bell.
import Broadcast from '../models/Broadcast.js';
import BroadcastReceipt from '../models/BroadcastReceipt.js';
import BroadcastOpen from '../models/BroadcastOpen.js';
import Device from '../models/Device.js';
import { buildCityFilter } from '../utils/cityFilter.js';
import logger from '../utils/logger.js';
import { safeErrorMeta } from '../utils/safeError.js';
import { PUSH_BATCH, sendPush } from './pushService.js';

const MAX_IN_BELL = 20;
const MAX_CITIES = 100;
const DAY_MS = 24 * 60 * 60 * 1000;
const INDIA_OFFSET_MS = 5.5 * 60 * 60 * 1000;

// Only devices that accept offers
const devicesFor = (audience, city) => ({
  offers: true,
  ...(city && { city: buildCityFilter(city) }),
  ...(audience !== 'all' && { platform: audience === 'app' ? { $in: ['android', 'ios'] } : audience }),
});

export const countDevices = async (city) => {
  const rows = await Device.aggregate([
    { $match: devicesFor('all', city) },
    { $group: { _id: '$platform', count: { $sum: 1 } } },
  ]);
  const counts = { all: 0, web: 0, app: 0, android: 0, ios: 0 };
  for (const { _id, count } of rows) {
    counts[_id] = count;
    counts.all += count;
    if (_id !== 'web') counts.app += count;
  }
  return counts;
};

/** Cities people chose, most devices first: [{ city, count }] */
export const deviceCities = async () => {
  const rows = await Device.aggregate([
    { $match: { offers: true, city: { $ne: null } } },
    { $group: { _id: { $toLower: '$city' }, city: { $first: '$city' }, count: { $sum: 1 } } },
    { $sort: { count: -1, _id: 1 } },
    { $limit: MAX_CITIES },
  ]);
  return rows.map(({ city, count }) => ({ city, count }));
};

/** Broadcasts sent or planned on the same day in India as `date`. */
export const broadcastsOnDay = (date) => {
  const start = Math.floor((date.getTime() + INDIA_OFFSET_MS) / DAY_MS) * DAY_MS - INDIA_OFFSET_MS;
  return Broadcast.find({
    status: { $ne: 'cancelled' },
    sendAt: { $gte: new Date(start), $lt: new Date(start + DAY_MS) },
  }).select('title sendAt').sort({ sendAt: 1 }).limit(5).lean();
};

/** Counts a tap on a broadcast's alert, once per device. */
export const recordOpen = async (broadcastId, deviceId) => {
  const known = await Promise.all([Broadcast.exists({ _id: broadcastId }), Device.exists({ _id: deviceId })]);
  if (!known.every(Boolean)) return;
  const { upsertedCount } = await BroadcastOpen.updateOne({ broadcastId, deviceId }, {}, { upsert: true, setDefaultsOnInsert: true });
  if (upsertedCount) await Broadcast.updateOne({ _id: broadcastId }, { $inc: { openedCount: 1 } });
};

/**
 * Sends the rest of a broadcast. The cursor moves BEFORE each batch is sent:
 * after a crash, at most one batch is missed and nobody gets the message twice.
 * It only moves from the value read here, so when two servers overlap during a
 * deploy, one of them stops.
 */
export const runBroadcast = async (id) => {
  let broadcast = await Broadcast.findById(id).lean();

  while (broadcast?.status === 'sending') {
    const { cursor, audience, city, title, body, link, image } = broadcast;
    const mine = { _id: id, status: 'sending', cursor };
    const devices = await Device.find({ ...devicesFor(audience, city), ...(cursor && { _id: { $gt: cursor } }) })
      .select('type token')
      .sort({ _id: 1 })
      .limit(PUSH_BATCH)
      .lean();

    if (!devices.length) {
      await Broadcast.updateOne(mine, { $set: { status: 'sent', finishedAt: new Date() } });
      return;
    }

    broadcast = await Broadcast.findOneAndUpdate(mine, { $set: { cursor: devices.at(-1)._id } }, { new: true }).lean();
    if (!broadcast) return; // another server took over

    const result = await sendPush(devices.map(({ _id, type, token }) => ({ type, token, title, body, link, image, open: `${id}/${_id}` })));
    await Broadcast.updateOne({ _id: id }, { $inc: { sentCount: result.sent, failedCount: result.failed } });
  }
};

export const runInBackground = (id) =>
  runBroadcast(id).catch((err) => logger.error('Broadcast stopped', { broadcastId: String(id), ...safeErrorMeta(err) }));

/**
 * With a sendAt it is only stored; services/broadcastSchedule.js starts it.
 * @returns the broadcast; the same one when requestId was already used
 */
export const startBroadcast = async (fields, adminId) => {
  let broadcast;
  try {
    broadcast = await Broadcast.create({ ...fields, status: fields.sendAt ? 'scheduled' : 'sending', sentBy: adminId });
  } catch (err) {
    if (err?.code !== 11000) throw err;
    return Broadcast.findOne({ requestId: fields.requestId });
  }
  logger.info(fields.sendAt ? 'Broadcast scheduled' : 'Broadcast started', { broadcastId: String(broadcast._id), adminId: String(adminId), audience: broadcast.audience });
  if (!fields.sendAt) runInBackground(broadcast._id); // the admin's page follows the progress
  return broadcast;
};

/** At startup: finish what a restart interrupted. */
export const resumeBroadcasts = async () => {
  const unfinished = await Broadcast.find({ status: 'sending' }).select('_id').limit(20).lean();
  await Promise.all(unfinished.map(({ _id }) => runInBackground(_id)));
};

/** The broadcasts this person sees in their bell, newest first. since: a Date. */
export const broadcastsFor = async (recipient, since) => {
  // Nothing from before the account existed
  const joined = recipient.recipientId.getTimestamp();
  const broadcasts = await Broadcast.find({
    audience: { $in: ['all', 'web'] },
    city: null, // the bell doesn't know a person's city
    status: { $in: ['sending', 'sent'] },
    sendAt: { $gte: joined > since ? joined : since },
  })
    .select('title body link sendAt')
    .sort({ sendAt: -1 })
    .limit(MAX_IN_BELL)
    .lean();
  if (!broadcasts.length) return [];

  const receipts = await BroadcastReceipt.find({ ...recipient, broadcastId: { $in: broadcasts.map((b) => b._id) } }).lean();
  const receiptOf = new Map(receipts.map((r) => [String(r.broadcastId), r]));
  return broadcasts
    .filter((b) => !receiptOf.get(String(b._id))?.hiddenAt)
    .map(({ sendAt, ...b }) => ({ ...b, createdAt: sendAt, type: 'broadcast', readAt: receiptOf.get(String(b._id))?.readAt ?? null }));
};

/** The broadcasts meant for this phone since it registered, newest first, for the app's list. */
export const broadcastsForDevice = async (token) => {
  const device = await Device.findOne({ token, type: 'expo', offers: true }).select('platform city').lean();
  if (!device) return [];
  const broadcasts = await Broadcast.find({
    audience: { $in: ['all', 'app', device.platform] },
    status: { $in: ['sending', 'sent'] },
    sendAt: { $gte: device._id.getTimestamp() },
  })
    .select('title body link city sendAt')
    .sort({ sendAt: -1 })
    .limit(MAX_IN_BELL)
    .lean();
  return broadcasts
    .filter(({ city }) => !city || buildCityFilter(city).$regex.test(device.city ?? ''))
    .map(({ _id, title, body, link, sendAt }) => ({ _id, title, body, link, createdAt: sendAt }));
};

/** field: 'readAt' | 'hiddenAt' */
export const stampBroadcasts = async (recipient, broadcastIds, field) => {
  if (!broadcastIds.length) return;
  await BroadcastReceipt.bulkWrite(
    broadcastIds.map((broadcastId) => ({
      updateOne: {
        filter: { ...recipient, broadcastId },
        update: { $set: { [field]: new Date() } },
        upsert: true,
      },
    }))
  );
};
