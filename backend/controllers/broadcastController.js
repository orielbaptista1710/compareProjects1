// controllers/broadcastController.js
//
// /api/admin/broadcasts (messages to everyone) and /api/admin/notifications
// (audit view of personal messages). Admin only.
import mongoose from 'mongoose';
import Broadcast from '../models/Broadcast.js';
import Notification from '../models/Notification.js';
import Property from '../models/Property.js';
import { LISTING_STATUS, OWNER_MODEL } from '../constants/roles.js';
import { runDueBroadcasts } from '../services/broadcastSchedule.js';
import { broadcastsOnDay, countDevices, deviceCities, startBroadcast } from '../services/broadcastService.js';
import { pushToRecipients } from '../services/pushService.js';
import { broadcastMessageSchema, broadcastSchema } from '../validators/broadcastValidator.js';

const PAGE_SIZE = 20;

const readPage = (req) => Math.min(Math.max(parseInt(req.query.page, 10) || 1, 1), 1000);

const invalid = (res, error) => res.status(400).json({ message: 'Check the message', errors: error.flatten().fieldErrors });

const sendPage = async (res, model, query, page) => {
  const [data, total] = await Promise.all([
    query.sort({ createdAt: -1, _id: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).lean(),
    model.estimatedDocumentCount(),
  ]);
  res.set('Cache-Control', 'no-store');
  res.json({ success: true, data, total, page, limit: PAGE_SIZE });
};

const PROJECT_PAGE = /^\/property\/([a-f\d]{24})$/i;

// The message with its picture's address looked up here, never taken from the request.
// error: why there is no picture.
const withPhoto = async ({ showPhoto, ...message }) => {
  if (!showPhoto) return { message };
  const id = message.link.match(PROJECT_PAGE)?.[1];
  const listing = id && (await Property.findOne({ _id: id, status: LISTING_STATUS.APPROVED }).select('coverImage.url').lean());
  const url = listing?.coverImage?.url;
  if (!url) return { error: 'This page has no project photo. Turn the photo off or choose another project.' };
  // Phones and browsers download it themselves
  if (!url.startsWith('https://')) return { error: "This photo is only on a development computer, so phones can't load it. Turn the photo off." };
  // Cloudinary originals can be many MB
  const image = url.includes('res.cloudinary.com') ? url.replace('/image/upload/', '/image/upload/c_fill,w_800,h_400,q_auto,f_jpg/') : url;
  return { message: { ...message, image } };
};

export const getBroadcasts = (req, res) =>
  sendPage(
    res,
    Broadcast,
    Broadcast.find()
      .select('title body link audience city image status sendAt sentCount failedCount openedCount createdAt sentBy')
      .populate('sentBy', 'displayName'),
    readPage(req)
  );

export const getAudience = async (req, res) => {
  const city = typeof req.query.city === 'string' ? req.query.city.slice(0, 60) : undefined;
  const at = new Date(typeof req.query.at === 'string' ? req.query.at : Date.now());
  const [devices, cities, sameDay] = await Promise.all([
    countDevices(city),
    deviceCities(),
    broadcastsOnDay(Number.isNaN(at.getTime()) ? new Date() : at),
  ]);
  res.set('Cache-Control', 'no-store');
  res.json({ success: true, devices, cities, sameDay });
};

export const createBroadcast = async (req, res) => {
  const parsed = broadcastSchema.safeParse(req.body);
  if (!parsed.success) return invalid(res, parsed.error);

  const { audience, city, sendAt } = parsed.data;
  // 'all' and 'web' without a city also show in the bell, so they make sense
  // without devices; so does a later time, when there may be some
  const needsDevices = !sendAt && (city || !['all', 'web'].includes(audience));
  if (needsDevices && !(await countDevices(city))[audience]) {
    return res.status(409).json({ message: 'No devices of this kind are registered yet.' });
  }
  const { message, error } = await withPhoto(parsed.data);
  if (error) return res.status(400).json({ message: error });

  const broadcast = await startBroadcast(message, req.user._id);
  if (sendAt) await runDueBroadcasts(); // sets the timer
  res.status(202).json({ success: true, id: broadcast._id });
};

export const cancelBroadcast = async (req, res) => {
  const { id } = req.params;
  const { modifiedCount } = mongoose.isValidObjectId(id)
    ? await Broadcast.updateOne({ _id: id, status: 'scheduled' }, { $set: { status: 'cancelled', cancelledBy: req.user._id } })
    : { modifiedCount: 0 };
  if (!modifiedCount) return res.status(409).json({ message: "It can't be cancelled any more." });
  res.json({ success: true });
};

// Only to the devices of the admin who asks
export const sendTest = async (req, res) => {
  const parsed = broadcastMessageSchema.safeParse(req.body);
  if (!parsed.success) return invalid(res, parsed.error);

  const { message, error } = await withPhoto(parsed.data);
  if (error) return res.status(400).json({ message: error });

  const { sent, failed } = await pushToRecipients([
    { ...message, recipientId: req.user._id, recipientModel: OWNER_MODEL.USER },
  ]);
  if (!sent) {
    return res.status(409).json({
      message: failed
        ? "The test couldn't be delivered. Turn alerts off and on again, then retry."
        : 'Turn on alerts in this browser first, then send the test again.',
    });
  }
  res.json({ success: true, sent });
};

export const getPersonalNotifications = (req, res) =>
  sendPage(
    res,
    Notification,
    Notification.find()
      .select('recipientId recipientModel type title body actorId readAt hiddenAt createdAt')
      .populate('recipientId', 'displayName customerName')
      .populate('actorId', 'displayName'),
    readPage(req)
  );
