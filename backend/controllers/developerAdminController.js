// controllers/developerAdminController.js
//
// /api/admin/developers — admins create developer accounts, give out a new
// password, and deactivate or reactivate an account. Developers only: admin
// accounts are still made with scripts/createUser.js.
import mongoose from 'mongoose';
import asyncHandler from 'express-async-handler';
import * as accounts from '../services/developerAccountService.js';
import { activeSchema, newDeveloperSchema } from '../validators/requestValidators.js';
import { invalidatePropertyCaches } from '../utils/propertyCache.js';
import logger from '../utils/logger.js';

const TAKEN = {
  username: 'This username is already taken',
  email: 'Another account already has this email',
  phone: 'Another account already has this phone number',
};

const developerId = (req, res) => {
  if (mongoose.isValidObjectId(req.params.id)) return req.params.id;
  res.status(400);
  throw new Error('Invalid developer id');
};

const orNotFound = (result, res) => {
  if (result) return result;
  res.status(404);
  throw new Error('Developer not found');
};

const audit = (message, req, user, extra) =>
  logger.info(message, { adminId: String(req.user._id), developerId: String(user._id), ...extra });

// The only time the password is ever readable: never cached, never logged.
const sendPassword = (res, status, { user, password }) =>
  res.status(status).set('Cache-Control', 'no-store').json({ success: true, username: user.username, displayName: user.displayName, password });

// GET /api/admin/developers?status=active|inactive&search=&page=1&limit=20
export const getDevelopers = asyncHandler(async (req, res) => {
  const page = Math.min(Math.max(parseInt(req.query.page, 10) || 1, 1), 1000);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);
  const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 50) : '';

  const { data, total } = await accounts.listDevelopers({ active: req.query.status !== 'inactive', search, page, limit });
  res.json({ success: true, data, total, page, limit });
});

// POST /api/admin/developers
export const addDeveloper = asyncHandler(async (req, res) => {
  const parsed = newDeveloperSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    const errors = {};
    for (const { path, message } of parsed.error.issues) errors[path[0] ?? 'body'] ??= message;
    return res.status(400).json({ success: false, message: Object.values(errors)[0], errors });
  }

  const created = await accounts.createDeveloper(parsed.data);
  if (created.taken) {
    return res.status(409).json({ success: false, message: TAKEN[created.taken], errors: { [created.taken]: TAKEN[created.taken] } });
  }
  audit('Developer account created', req, created.user);
  sendPassword(res, 201, created);
});

// POST /api/admin/developers/:id/password
export const resetPassword = asyncHandler(async (req, res) => {
  const reset = orNotFound(await accounts.resetDeveloperPassword(developerId(req, res)), res);
  audit('Developer password reset', req, reset.user);
  sendPassword(res, 200, reset);
});

// PUT /api/admin/developers/:id/active   { active: boolean }
export const setActive = asyncHandler(async (req, res) => {
  const id = developerId(req, res);
  const parsed = activeSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400);
    throw new Error('Say whether the account is active');
  }
  const { active } = parsed.data;
  const { user, listings } = orNotFound(await accounts.setDeveloperActive(id, active), res);
  if (listings) invalidatePropertyCaches();
  audit(active ? 'Developer reactivated' : 'Developer deactivated', req, user, { listings });
  res.json({ success: true, listings });
});
