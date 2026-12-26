// services/expoPush.js
//
// Sends push to the Android and iPhone app through Expo. Used by pushService.js.
import { Expo } from 'expo-server-sdk';
import Device from '../models/Device.js';
import ExpoTicket from '../models/ExpoTicket.js';
import logger from '../utils/logger.js';

const CHUNK = 100; // Expo's maximum per call
const RECEIPT_CHUNK = 300;
const RECEIPT_READY_MS = 15 * 60 * 1000; // Expo's advice
const TTL_SECONDS = 24 * 60 * 60;
const GONE = 'DeviceNotRegistered';

let client;
// The access token is optional until "enhanced security" is switched on in Expo
const expo = () => (client ??= new Expo({ accessToken: process.env.EXPO_ACCESS_TOKEN || undefined }));

const forget = (tokens) => tokens.length && Device.deleteMany({ token: { $in: tokens } });

/** pushes: { token, title, body, link, image?, open? }. @returns {{ sent: number, failed: number }} */
export const sendExpoPush = async (pushes) => {
  let sent = 0;
  for (let i = 0; i < pushes.length; i += CHUNK) {
    const chunk = pushes.slice(i, i + CHUNK);
    const tickets = await expo().sendPushNotificationsAsync(
      chunk.map(({ token, title, body, link, image, open }) => ({
        to: token, title, body, data: { link, ...(open && { open }) }, ...(image && { richContent: { image } }), sound: 'default', channelId: 'default', priority: 'high', ttl: TTL_SECONDS,
      }))
    );
    const withToken = tickets.map((ticket, n) => ({ ...ticket, token: chunk[n].token }));
    const ok = withToken.filter((t) => t.status === 'ok');
    const errors = withToken.filter((t) => t.status !== 'ok');
    sent += ok.length;

    await ExpoTicket.insertMany(ok.map((t) => ({ ticketId: t.id, token: t.token })));
    await forget(errors.filter((t) => t.details?.error === GONE).map((t) => t.token));
    if (errors.length) {
      logger.warn('Expo push failed for some devices', {
        codes: [...new Set(errors.map((t) => t.details?.error ?? 'unknown'))],
        count: errors.length,
      });
    }
  }
  return { sent, failed: pushes.length - sent };
};

/**
 * Deletes phones that uninstalled the app, from earlier pushes' receipts. Runs
 * with the next push instead of on a timer, so nothing is lost on a restart.
 */
export const checkExpoReceipts = async () => {
  const tickets = await ExpoTicket.find({ createdAt: { $lte: new Date(Date.now() - RECEIPT_READY_MS) } })
    .sort({ createdAt: 1 })
    .limit(RECEIPT_CHUNK)
    .lean();
  if (!tickets.length) return;

  const receipts = await expo().getPushNotificationReceiptsAsync(tickets.map((t) => t.ticketId));
  const errorOf = (t) => receipts[t.ticketId]?.details?.error;
  await forget(tickets.filter((t) => errorOf(t) === GONE).map((t) => t.token));
  const others = [...new Set(tickets.map(errorOf).filter((code) => code && code !== GONE))];
  if (others.length) logger.warn('Expo receipts report errors', { codes: others });
  await ExpoTicket.deleteMany({ _id: { $in: tickets.map((t) => t._id) } });
};
