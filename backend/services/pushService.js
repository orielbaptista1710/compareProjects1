// services/pushService.js
//
// Sends push: browsers through Firebase Cloud Messaging, the app through Expo
// (expoPush.js). Called by
// notificationService.js and broadcastService.js; nothing else should send.
import Device from '../models/Device.js';
import logger from '../utils/logger.js';
import { safeErrorMeta } from '../utils/safeError.js';
import { checkExpoReceipts, sendExpoPush } from './expoPush.js';

export const PUSH_BATCH = 500; // FCM's maximum per call
const MAX_DEVICES = 2000;
const TTL_SECONDS = 24 * 60 * 60; // a browser that is off for longer misses it; the bell has it
const DEAD_TOKEN = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
]);

// pushes: { token, title, body, link, image?, open? }. Deletes devices Firebase no longer knows.
const sendWebPush = async (pushes) => {
  // Loaded here so code that never sends doesn't need Firebase credentials
  const { default: firebaseAdmin } = await import('../config/firebaseAdmin.js');
  let failedCount = 0;

  for (let i = 0; i < pushes.length; i += PUSH_BATCH) {
    const batch = pushes.slice(i, i + PUSH_BATCH);
    const { responses } = await firebaseAdmin.messaging().sendEach(
      batch.map(({ token, title, body, link, image, open }) => ({
        token,
        // Data only: public/push-sw.js in the frontend builds the notification
        data: { title, body: body.slice(0, 300), link, ...(image && { image }), ...(open && { open }) },
        webpush: { headers: { TTL: String(TTL_SECONDS), Urgency: 'high' } },
      }))
    );

    const failed = responses.flatMap((r, n) => (r.success ? [] : [{ token: batch[n].token, code: r.error?.code }]));
    failedCount += failed.length;
    const dead = failed.filter((f) => DEAD_TOKEN.has(f.code)).map((f) => f.token);
    if (dead.length) await Device.deleteMany({ token: { $in: dead } });
    if (failed.length > dead.length) {
      logger.warn('Push failed for some devices', {
        codes: [...new Set(failed.map((f) => f.code).filter((code) => !DEAD_TOKEN.has(code)))],
        count: failed.length - dead.length,
      });
    }
  }
  return { sent: pushes.length - failedCount, failed: failedCount };
};

/**
 * pushes: { type, token, title, body, link, image?, open? }. open: reported back
 * when the alert is tapped (broadcasts only). Never throws: if one service is
 * down, its devices count as failed and the other service still sends.
 * @returns {{ sent: number, failed: number }}
 */
export const sendPush = async (pushes) => {
  const run = async (send, mine) => {
    if (!mine.length) return { sent: 0, failed: 0 };
    try {
      return await send(mine);
    } catch (err) {
      logger.error('Push failed', safeErrorMeta(err));
      return { sent: 0, failed: mine.length };
    }
  };
  const app = pushes.filter((p) => p.type === 'expo');
  const [web, expo] = await Promise.all([
    run(sendWebPush, pushes.filter((p) => p.type === 'web')),
    run(sendExpoPush, app),
  ]);
  if (app.length) await checkExpoReceipts().catch((err) => logger.error('Expo receipts failed', safeErrorMeta(err)));
  return { sent: web.sent + expo.sent, failed: web.failed + expo.failed };
};

const personKey = (x) => `${x.recipientModel}:${x.recipientId}`;

/**
 * messages: as given to notify(). Sends each to all devices of its recipient.
 * @returns {{ sent: number, failed: number }}
 */
export const pushToRecipients = async (messages) => {
  const devices = await Device.find({
    $or: messages.map(({ recipientId, recipientModel }) => ({ recipientId, recipientModel })),
  })
    .select('type token recipientId recipientModel')
    .limit(MAX_DEVICES)
    .lean();
  if (!devices.length) return { sent: 0, failed: 0 };

  return sendPush(
    messages.flatMap((m) =>
      devices
        .filter((d) => personKey(d) === personKey(m))
        .map(({ type, token }) => ({ type, token, title: m.title, body: m.body, link: m.link, image: m.image }))
    )
  );
};
