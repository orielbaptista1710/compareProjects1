// routes/notificationRoutes.js
//
// The bell's API, mounted twice behind different logins: in customerRoutes.js
// (/api/customers/notifications) and authRoutes.js (/api/auth/notifications).
// recipientOf(req) is the logged-in account; every query is limited to it.
// Admin broadcasts are mixed in; their read/cleared state is in BroadcastReceipt.
// Nothing is deleted here: hidden and old messages stay stored for audit.
import { hideBeforeSchema } from '../validators/requestValidators.js';
import express from 'express';
import mongoose from 'mongoose';
import Notification from '../models/Notification.js';
import { broadcastsFor, stampBroadcasts } from '../services/broadcastService.js';

const LIST_LIMIT = 20;
const MAX_UNREAD_COUNT = 100; // the bell shows "99+"
const VISIBLE_MS = 90 * 24 * 60 * 60 * 1000;

export default function notificationRoutes(recipientOf) {
  const router = express.Router();
  const visibleSince = () => new Date(Date.now() - VISIBLE_MS);
  const visibleTo = (req) => ({
    ...recipientOf(req),
    hiddenAt: null,
    createdAt: { $gte: visibleSince() },
  });
  const visibleBroadcasts = (req) => broadcastsFor(recipientOf(req), visibleSince());

  router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  router.get('/', async (req, res) => {
    const [personal, broadcasts] = await Promise.all([
      Notification.find(visibleTo(req))
        .select('type title body link readAt createdAt')
        .sort({ createdAt: -1 })
        .limit(LIST_LIMIT)
        .lean(),
      visibleBroadcasts(req),
    ]);
    const notifications = [...personal, ...broadcasts]
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, LIST_LIMIT);
    res.json({ success: true, notifications });
  });

  router.get('/unread-count', async (req, res) => {
    const [personal, broadcasts] = await Promise.all([
      Notification.countDocuments({ ...visibleTo(req), readAt: null }).limit(MAX_UNREAD_COUNT),
      visibleBroadcasts(req),
    ]);
    res.json({ success: true, unreadCount: personal + broadcasts.filter((b) => !b.readAt).length });
  });

  router.put('/read-all', async (req, res) => {
    await Notification.updateMany({ ...recipientOf(req), readAt: null }, { $set: { readAt: new Date() } });
    const unread = (await visibleBroadcasts(req)).filter((b) => !b.readAt);
    await stampBroadcasts(recipientOf(req), unread.map((b) => b._id), 'readAt');
    res.json({ success: true });
  });

  // before: when the newest message on screen was created, so one that arrived
  // since then isn't cleared unseen
  router.put('/hide-all', async (req, res) => {
    const parsed = hideBeforeSchema.safeParse(req.body ?? {});
    if (!parsed.success) return res.status(400).json({ message: 'before must be a date' });
    const { before } = parsed.data;
    await Notification.updateMany(
      { ...recipientOf(req), hiddenAt: null, createdAt: { $lte: before } },
      { $set: { hiddenAt: new Date() } }
    );
    const shown = (await visibleBroadcasts(req)).filter((b) => b.createdAt <= before);
    await stampBroadcasts(recipientOf(req), shown.map((b) => b._id), 'hiddenAt');
    res.json({ success: true });
  });

  const stampOne = (field) => async (req, res) => {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) return res.status(404).json({ message: 'Notification not found' });

    const { matchedCount } = await Notification.updateOne(
      { ...recipientOf(req), _id: id },
      { $set: { [field]: new Date() } }
    );
    if (!matchedCount) {
      const broadcast = (await visibleBroadcasts(req)).find((b) => String(b._id) === id);
      if (!broadcast) return res.status(404).json({ message: 'Notification not found' });
      await stampBroadcasts(recipientOf(req), [broadcast._id], field);
    }
    res.json({ success: true });
  };
  router.put('/:id/read', stampOne('readAt'));
  router.put('/:id/hide', stampOne('hiddenAt'));

  return router;
}
