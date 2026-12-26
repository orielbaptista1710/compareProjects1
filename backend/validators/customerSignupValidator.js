// validators/customerSignupValidator.js
import { z } from 'zod';
import { toPlainText } from '../utils/sanitizeInput.js';

// POST /api/customers/firebase-signup (the token and agentApplication are
// checked separately). The name is shown to admins, so it's stored as plain
// text; the Customer model still enforces min length and phone format.
export const customerSignupSchema = z.object({
  customerName: z.string().trim().min(1).max(100).transform(toPlainText),
  customerPhone: z.string().trim().max(20).optional(),
});

// PUT /api/customers/me: the customer's own Settings page. The phone may be typed
// as 98765 43210, 098765 43210 or +91 98765 43210; it is stored as +919876543210.
export const customerProfileSchema = z.object({
  customerName: z.string().max(200).transform(toPlainText)
    .pipe(z.string().min(2, 'Enter your full name (at least 2 characters)').max(100, 'Name is too long')),
  customerPhone: z.string().max(20).transform((value) => value.replace(/[\s-]/g, ''))
    .pipe(z.string().regex(/^(\+?91|0)?[6-9]\d{9}$/, 'Enter a valid 10-digit mobile number'))
    .transform((value) => `+91${value.slice(-10)}`).optional(),
});
