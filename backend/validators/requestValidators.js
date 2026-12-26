// validators/requestValidators.js
// Zod rules for the small request bodies: login, tokens, device registration,
// compare list, notifications and admin reviews. Bigger forms have a file each.
import mongoose from 'mongoose';
import { z } from 'zod';
import { readReason } from '../utils/readReason.js';
import { readVersion } from '../utils/contentVersion.js';
import { toPlainText } from '../utils/sanitizeInput.js';

const isId = (value) => mongoose.Types.ObjectId.isValid(value);

// Cut, not refused, so a long value fails as a wrong login
export const loginSchema = z.object({
  username: z.string().trim().toLowerCase().min(1).transform((value) => value.slice(0, 50)),
  password: z.string().trim().min(1).transform((value) => value.slice(0, 128)),
});

export const firebaseTokenSchema = z.object({ token: z.string().min(1).max(10_000) });

// At most 4, and only real ids: the rest is dropped, not refused
export const compareListSchema = z.object({
  propertyIds: z.array(z.unknown()).transform((ids) => ids.filter((id) => typeof id === 'string' && isId(id)).slice(0, 4)),
});

export const hideBeforeSchema = z.object({
  before: z.string().transform((value) => new Date(value)).refine((date) => !Number.isNaN(date.getTime())),
});

// ── Devices ──
const webToken = z.string().regex(/^[\w:.-]{20,4096}$/);
const expoToken = z.string().regex(/^Expo(nent)?PushToken\[[\w-]{10,200}\]$/);
export const expoTokenSchema = z.object({ token: expoToken });
export const deviceTokenSchema = z.object({ token: z.union([webToken, expoToken]) });
// Left as stored when the device doesn't say; a city we can't read is no city
const city = z.string().trim().regex(/^[\p{L}\p{M}][\p{L}\p{M} .'()-]{1,59}$/u).nullable().catch(null);
export const deviceSchema = z.discriminatedUnion('platform', [
  z.object({ platform: z.literal('web'), token: webToken, city: city.optional() }),
  // The app asks about offers separately (Apple guideline 4.5.4), so it must say
  z.object({ platform: z.enum(['android', 'ios']), token: expoToken, offers: z.boolean(), city: city.optional() }),
]);

// ── Admin reviews ──
const version = z.unknown().optional().transform(readVersion);
export const versionSchema = z.object({ version: version.refine((value) => value !== null) });
export const verifiedSchema = z.object({ verified: z.boolean() });

// ── Developer accounts, created by an admin ──
const optionalText = (schema) => z.union([z.literal('').transform(() => undefined), schema]).optional();
export const newDeveloperSchema = z.object({
  displayName: z.string().transform(toPlainText).pipe(z.string().min(2, 'Enter a name of 2 to 100 characters').max(100, 'Enter a name of 2 to 100 characters')),
  username: z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{3,50}$/, 'Use 3 to 50 letters, numbers, dots, dashes or underscores'),
  companyName: optionalText(z.string().transform(toPlainText).pipe(z.string().max(200, 'Company name is too long'))),
  email: optionalText(z.string().trim().toLowerCase().max(254).pipe(z.email('Enter a valid email address'))),
  phone: optionalText(z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a 10-digit mobile number').transform((digits) => `+91${digits}`)),
});
export const activeSchema = z.object({ active: z.boolean() });

export const reasonSchema = z.object({ rejectionReason: z.unknown().optional().transform(readReason) });
// Bulk: { [id]: version }. Anything malformed is dropped, so that listing is
// skipped as "changed" rather than decided blind.
export const bulkReviewSchema = z.object({
  ids: z.array(z.unknown()).min(1),
  versions: z.record(z.string(), version).catch({})
    .transform((all) => Object.fromEntries(Object.entries(all).slice(0, 100).filter(([id, value]) => isId(id) && value !== null))),
});
