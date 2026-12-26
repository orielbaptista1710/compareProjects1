import { z } from 'zod';
import { AUDIENCES, SITE_PATH } from '../constants/notifications.js';
import { toPlainText } from '../utils/sanitizeInput.js';

// Limits follow what a phone shows before it cuts the text off
const text = (max) =>
  z.string().max(max * 2).transform(toPlainText).pipe(z.string().min(1).max(max));

export const broadcastMessageSchema = z.object({
  title: text(65),
  body: text(240),
  link: z.string().trim().max(300).regex(SITE_PATH, 'Use a page on this site, starting with /'),
  showPhoto: z.boolean().default(false), // the linked project's cover photo
});

const MAX_AHEAD_MS = 60 * 24 * 60 * 60 * 1000;
const sendAt = z.iso.datetime().transform((value) => new Date(value))
  .refine((date) => date > new Date(), 'Choose a time in the future')
  .refine((date) => date - Date.now() < MAX_AHEAD_MS, 'Choose a time within 60 days');

export const broadcastSchema = broadcastMessageSchema.extend({
  audience: z.enum(AUDIENCES),
  city: z.string().trim().min(2).max(60).optional(),
  sendAt: sendAt.optional(), // left out: now
  requestId: z.string().min(10).max(100),
});
