// routes/customerRoutes.js
import { firebaseTokenSchema } from '../validators/requestValidators.js';
import express from 'express';
import mongoose from 'mongoose';
const router = express.Router();

import Customer from '../models/Customer.js';
import prisma from '../config/prisma.js';
import protectCustomer from '../middleware/protectCustomer.js';
import customerAdminFire from '../config/firebaseAdmin.js';
import { customerAuthLimiter, customerActionLimiter, deviceLimiter, leadLimiter, leadPhoneLimiter, notificationLimiter } from '../middleware/rateLimiters.js';
import logger from '../utils/logger.js';
import { safeErrorMeta } from '../utils/safeError.js';
import { agentApplicationSchema } from '../validators/agentApplicationValidator.js';
import { customerProfileSchema, customerSignupSchema } from '../validators/customerSignupValidator.js';
import { AGENT_STATUS, LISTED_BY, OWNER_MODEL } from '../constants/roles.js';
import { CONSENT_VERSION_BUYER } from '../services/leadIngestService.js';
import notificationRoutes from './notificationRoutes.js';
import { registerDevice } from '../controllers/deviceController.js';
import { createAppCustomerLead } from '../controllers/leadController.js';
import requireFirebaseUser from '../middleware/requireFirebaseUser.js';
import { recordSourceOf } from '../utils/recordSource.js';

// Any Firebase token problem (expired, revoked, malformed, wrong project) is the
// client's to fix by signing in again — a 401, not a 500. Mongo errors also have
// a .code, but it's a number (e.g. 11000), so check the type first.
const isFirebaseAuthError = (err) =>
  typeof err.code === 'string' && err.code.startsWith('auth/');

// The one customer shape signup, login and GET /me return (API_CONTRACT.md).
// Whitelisted so internal fields (firebaseUid, shortlists, agent.reviewedBy)
// never reach the client.
const customerResponse = (c) => ({
  _id: c._id,
  customerName: c.customerName,
  customerEmail: c.customerEmail,
  customerPhone: c.customerPhone,
  emailVerified: c.emailVerified,
  createdAt: c.createdAt,
  isActive: c.isActive !== false,
  agent: {
    status: c.agent?.status ?? AGENT_STATUS.NONE,
    agencyName: c.agent?.agencyName ?? null,
    reraAgentId: c.agent?.reraAgentId ?? null,
    rejectionReason: c.agent?.rejectionReason ?? null,
  },
});

// ─── SIGNUP ──────────────────────────────────────────────────
// /agent-signup sends agentApplication too. Agent status can only be set here,
// on a brand-new account — an existing customer can never turn into an agent.
router.post('/firebase-signup', customerAuthLimiter, async (req, res) => {
  try {
    const { agentApplication } = req.body ?? {};
    const signIn = firebaseTokenSchema.safeParse(req.body);

    const profile = customerSignupSchema.safeParse(req.body);
    if (!signIn.success || !profile.success) {
      return res.status(400).json({ message: 'Token and name are required' });
    }
    const { token } = signIn.data;
    const { customerName, customerPhone } = profile.data;

    let application;
    if (agentApplication !== undefined) {
      const parsed = agentApplicationSchema.safeParse(agentApplication);
      if (!parsed.success) {
        return res.status(400).json({ message: 'Please enter your agency name and RERA agent registration number.' });
      }
      application = parsed.data;
    }

    // Verify Firebase token server-side — cannot be faked. checkRevoked: these
    // two routes (signup, login) are the only ones that create a Customer, so a
    // token from a deleted or signed-out-everywhere account can't recreate it.
    // Other routes skip the extra Firebase call: no Customer record → 401.
    const decoded = await customerAdminFire.auth().verifyIdToken(token, true);

    const existing = await Customer.findOne({ firebaseUid: decoded.uid }).select('isActive').lean();
    // Same rule as login and protectCustomer: a suspended account can't update
    // its profile through signup either.
    if (existing?.isActive === false) {
      return res.status(403).json({ message: 'Your account has been suspended. Contact support.' });
    }
    if (application && existing) {
      return res.status(409).json({
        message: 'This account already exists as a customer account. Use a different email to sign up as an agent.',
      });
    }

    // Phone priority: form input > Firebase token (form is more reliable for email signups)
    const resolvedPhone = customerPhone?.trim() || decoded.phone_number || undefined;

    const updateData = {
      firebaseUid: decoded.uid,
      customerName: customerName.trim(),
      emailVerified: decoded.email_verified === true,
      // only set these if they exist in the token
      ...(decoded.email && { customerEmail: decoded.email }),
      ...(resolvedPhone && { customerPhone: resolvedPhone })
    };

    // upsert = create if not exists, update if exists — no race condition.
    // $setOnInsert: the source and agent application only ever land on a new record.
    const customer = await Customer.findOneAndUpdate(
      { firebaseUid: decoded.uid },
      {
        $set: updateData,
        $setOnInsert: {
          source: recordSourceOf(req),
          ...(application && {
            'agent.status': AGENT_STATUS.PENDING,
            'agent.agencyName': application.agencyName,
            'agent.reraAgentId': application.reraAgentId,
            'agent.appliedAt': new Date(),
          }),
        },
      },
      { upsert: true, new: true, runValidators: true }
    );

    // The exists() check above can race a concurrent plain signup for the same
    // uid; if that one created the record, $setOnInsert was skipped — say so.
    if (application && customer.agent?.status !== AGENT_STATUS.PENDING) {
      return res.status(409).json({
        message: 'This account already exists as a customer account. Use a different email to sign up as an agent.',
      });
    }

    res.status(200).json({ customer: customerResponse(customer) });

  } catch (err) {
    logger.error('firebase-signup error', safeErrorMeta(err));

    if (isFirebaseAuthError(err)) {
      return res.status(401).json({ message: 'Invalid or expired Firebase token' });
    }
    if (err.name === 'ValidationError') {
      const messages = Object.values(err.errors).map(e => e.message);
      return res.status(400).json({ message: messages.join(', ') });
    }
    // Don't name the field: that would confirm which email/phone is registered.
    if (err.code === 11000) {
      return res.status(400).json({ message: 'That account already exists.' });
    }

    res.status(500).json({ message: 'Server error' });
  }
});




// ─── LOGIN ───────────────────────────────────────────────────
router.post('/firebase-login', customerAuthLimiter, async (req, res) => {
  try {
    const signIn = firebaseTokenSchema.safeParse(req.body);
    if (!signIn.success) return res.status(400).json({ message: 'Token is required' });
    const { token } = signIn.data;

    // checkRevoked: see firebase-signup above.
    const decoded = await customerAdminFire.auth().verifyIdToken(token, true);

    // Login never creates a profile: only signup does. A Firebase account whose
    // signup was cut off (e.g. an agent signup) is sent back to finish it, so
    // /agent-signup still works for it.
    const customer = await Customer.findOne({ firebaseUid: decoded.uid });
    if (!customer) {
      return res.status(404).json({
        code: 'PROFILE_NOT_FOUND',
        message: 'We could not find your profile. Please finish signing up.',
      });
    }

    // Same rule as protectCustomer — refuse here too, so the login page can
    // tell a suspended customer why instead of bouncing them back to login.
    if (customer.isActive === false) {
      return res.status(403).json({ message: 'Your account has been suspended. Contact support.' });
    }

    // Refreshed on every login: the user may click the email link after signup.
    // updateOne, not save(), for the same reason as in protectCustomer.
    const emailVerified = decoded.email_verified === true;
    if (customer.emailVerified !== emailVerified) {
      await Customer.updateOne({ _id: customer._id }, { $set: { emailVerified } });
      customer.emailVerified = emailVerified;
    }

    res.json({ customer: customerResponse(customer) });

  } catch (err) {
    logger.error('firebase-login error', safeErrorMeta(err));
    if (isFirebaseAuthError(err)) {
      return res.status(401).json({ message: 'Invalid or expired Firebase token' });
    }
    res.status(500).json({ message: 'Server error' });
  }
});

// ─── ME (protected) ──────────────────────────────────────────
router.get('/me', customerActionLimiter, protectCustomer, async (req, res) => {
  try {
    res.json({ success: true, customer: customerResponse(req.customer) });
  } catch (err) {
    logger.error('Customer /me error', safeErrorMeta(err));
    res.status(500).json({ message: 'Server error' });
  }
});

// Name and phone, from the Settings page. The email belongs to the sign-in, so it
// isn't changed here; nor is the phone of someone who signs in with it.
router.put('/me', customerActionLimiter, protectCustomer, async (req, res, next) => {
  try {
    const parsed = customerProfileSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      const errors = {};
      for (const { path, message } of parsed.error.issues) errors[path[0] ?? 'body'] ??= message;
      return res.status(400).json({ message: Object.values(errors)[0], errors });
    }
    const { customerName, customerPhone } = parsed.data;
    if (req.signInPhone && customerPhone && customerPhone !== req.signInPhone) {
      const reason = 'You sign in with this number, so it can\'t be changed here.';
      return res.status(400).json({ message: reason, errors: { customerPhone: reason } });
    }

    const customer = await Customer.findByIdAndUpdate(
      req.customer._id,
      { $set: { customerName, ...(customerPhone && { customerPhone }) } },
      { new: true, runValidators: true }
    );
    res.json({ success: true, customer: customerResponse(customer) });
  } catch (err) {
    next(err);
  }
});

// ─── MY ENQUIRIES (protected) ────────────────────────────────
// The lead inbox for owners and agents: buyer enquiries on listings this
// customer posted. Read-only against Postgres (compare-crm owns the schema).
// `select` is a whitelist: ip, userAgent and the CRM's lead stage / assignee are
// never fetched. rawPayload is fetched only to read the name and email this
// buyer typed on THIS enquiry (the Lead row keeps whoever enquired first, which
// can be another enquiry's email); it is never returned. Developer enquiries are
// excluded by listerType, and listerId must be this customer's own id.
// Only enquiries stamped with the buyer-form consent version are shown: that
// wording tells the buyer their details go to the property poster; v1 did not.
// When the consent wording is bumped, update CONSENT_VERSION_BUYER together.
const ENQUIRIES_DEFAULT_LIMIT = 20;
const ENQUIRIES_MAX_LIMIT = 50;
const ENQUIRIES_MAX_PAGE = 500;
const ENQUIRY_LISTER_TYPES = [LISTED_BY.OWNER, LISTED_BY.AGENT];

const textOrNull = (v) => (typeof v === 'string' && v ? v : null);

const clampInt = (value, fallback, min, max) => {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) ? Math.min(Math.max(n, min), max) : fallback;
};

router.get('/enquiries', customerActionLimiter, protectCustomer, async (req, res, next) => {
  try {
    const limit = clampInt(req.query.limit, ENQUIRIES_DEFAULT_LIMIT, 1, ENQUIRIES_MAX_LIMIT);
    const page = clampInt(req.query.page, 1, 1, ENQUIRIES_MAX_PAGE);

    const where = {
      listerId: String(req.customer._id),
      listerType: { in: ENQUIRY_LISTER_TYPES },
      consentVersion: CONSENT_VERSION_BUYER,
    };
    if (req.query.propertyId !== undefined) {
      const { propertyId } = req.query;
      if (typeof propertyId !== 'string' || !mongoose.isValidObjectId(propertyId)) {
        return res.status(400).json({ message: 'Invalid propertyId' });
      }
      where.propertyId = propertyId;
    }

    const [rows, total] = await Promise.all([
      prisma.enquiry.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          message: true,
          loanInterest: true,
          propertyId: true,
          propertyTitle: true,
          createdAt: true,
          rawPayload: true,
          lead: { select: { phone: true } },
        },
      }),
      prisma.enquiry.count({ where }),
    ]);

    // Buyer contact details: never let a shared cache keep them.
    res.set('Cache-Control', 'no-store');
    res.json({
      success: true,
      enquiries: rows.map((e) => ({
        id: e.id,
        buyerName: textOrNull(e.rawPayload?.customerName),
        buyerPhone: e.lead?.phone ?? null,
        buyerEmail: textOrNull(e.rawPayload?.customerEmail),
        message: e.message,
        loanInterest: e.loanInterest,
        propertyId: e.propertyId,
        propertyTitle: e.propertyTitle,
        createdAt: e.createdAt,
      })),
      page,
      limit,
      total,
    });
  } catch (err) {
    next(err);
  }
});

// ─── SEND AN ENQUIRY (mobile app) ────────────────────────────
// Same lead as POST /api/leads/customer. A phone app can't show the Turnstile
// check, so a Firebase sign-in takes its place; the lead limits still apply.
router.post('/leads', leadLimiter, requireFirebaseUser, leadPhoneLimiter, createAppCustomerLead);

// ─── NOTIFICATIONS (protected) ───────────────────────────────
const recipientOf = (req) => ({
  recipientId: req.customer._id,
  recipientModel: OWNER_MODEL.CUSTOMER,
});
router.use('/notifications', notificationLimiter, protectCustomer, notificationRoutes(recipientOf));
router.post('/devices', deviceLimiter, protectCustomer, registerDevice(recipientOf));

// ─── AGENT RE-APPLICATION (protected) ────────────────────────
// The first application is made at /agent-signup (firebase-signup above). This
// route only lets a REJECTED agent fix their details and apply again; a
// customer account (status 'none') can never become an agent.
router.post('/agent-application', customerActionLimiter, protectCustomer, async (req, res) => {
  if ((req.customer.agent?.status ?? AGENT_STATUS.NONE) === AGENT_STATUS.NONE) {
    return res.status(403).json({
      message: 'Agent applications are only for accounts created through agent signup.',
    });
  }

  const parsed = agentApplicationSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Please enter your agency name and RERA agent registration number.' });
  }

  try {
    // Status check and update in one atomic step, so a double-submit can't
    // overwrite an application that's already pending or decided.
    const customer = await Customer.findOneAndUpdate(
      {
        _id: req.customer._id,
        'agent.status': AGENT_STATUS.REJECTED,
      },
      {
        $set: {
          'agent.status': AGENT_STATUS.PENDING,
          'agent.agencyName': parsed.data.agencyName,
          'agent.reraAgentId': parsed.data.reraAgentId,
          'agent.appliedAt': new Date(),
        },
        $unset: { 'agent.rejectionReason': '' },
      },
      { new: true, runValidators: true }
    );

    if (!customer) {
      return res.status(409).json({
        message: `You can't apply right now — your agent status is "${req.customer.agent?.status}".`,
      });
    }

    res.json({
      success: true,
      agent: {
        status: customer.agent.status,
        agencyName: customer.agent.agencyName,
        reraAgentId: customer.agent.reraAgentId,
      },
    });
  } catch (err) {
    logger.error('agent-application error', safeErrorMeta(err));
    res.status(500).json({ message: 'Server error' });
  }
});

export default router;