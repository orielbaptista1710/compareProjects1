// services/developerAccountService.js
//
// Developer accounts, for the admin's Developers tab and the account scripts.
// There is no public signup: our team verifies the company, creates the account
// and hands over the credentials.
//
// Deactivating an account also takes its live listings off the public site;
// reactivating puts exactly those back. Same idea as an agent suspension
// (agentAdminService.js): approved ⇄ suspended, other statuses untouched.
import User from '../models/User.js';
import Property from '../models/Property.js';
import { LISTING_STATUS, OWNER_MODEL, USER_ROLES } from '../constants/roles.js';
import { generatePassword } from '../utils/passwords.js';

const setActive = async (filter, isActive) => {
  const user = await User.findOneAndUpdate(filter, { isActive }, { new: true });
  if (!user) return null;

  const [from, to] = isActive
    ? [LISTING_STATUS.SUSPENDED, LISTING_STATUS.APPROVED]
    : [LISTING_STATUS.APPROVED, LISTING_STATUS.SUSPENDED];
  const { modifiedCount } = await Property.updateMany(
    { userId: user._id, ownerModel: OWNER_MODEL.USER, status: from },
    { $set: { status: to } }
  );
  return { user, listings: modifiedCount };
};

/** @returns {Promise<null | { user, listings: number }>} null when no such user */
export const deactivateDeveloper = (username) => setActive({ username }, false);

/** @returns {Promise<null | { user, listings: number }>} null when no such user */
export const reactivateDeveloper = (username) => setActive({ username }, true);

// ── Admin's Developers tab. Never matches an admin account. ──
const developerRole = { $in: [USER_ROLES.DEVELOPER, USER_ROLES.LEGACY_DEVELOPER] };
const DEVELOPER_LIST_FIELDS = 'username displayName companyName email phone isActive createdAt';

export const listDevelopers = async ({ active, search, page, limit }) => {
  const filter = { role: developerRole, isActive: active ? true : { $ne: true } };
  if (search) {
    const startsWith = new RegExp(`^${search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i');
    filter.$or = ['username', 'displayName', 'companyName'].map((field) => ({ [field]: startsWith }));
  }
  const [data, total] = await Promise.all([
    User.find(filter).select(DEVELOPER_LIST_FIELDS).sort({ createdAt: -1, _id: 1 }).skip((page - 1) * limit).limit(limit).lean(),
    User.countDocuments(filter),
  ]);
  return { data, total };
};

/** @returns {Promise<{ user, password: string } | { taken: string }>} taken: the field another account has */
export const createDeveloper = async (details) => {
  const unique = ['username', 'email', 'phone'].filter((field) => details[field]);
  const other = await User.findOne({ $or: unique.map((field) => ({ [field]: details[field] })) }).select(unique).lean();
  if (other) return { taken: unique.find((field) => other[field] === details[field]) };

  const password = generatePassword();
  try {
    const user = await User.create({ ...details, password, role: USER_ROLES.DEVELOPER, migrationSource: 'manual' });
    return { user, password };
  } catch (err) {
    // Two admins at the same moment
    if (err.code === 11000) return { taken: Object.keys(err.keyPattern ?? {})[0] ?? 'username' };
    throw err;
  }
};

/** @returns {Promise<null | { user, password: string }>} null when no such developer */
export const resetDeveloperPassword = async (id) => {
  const user = await User.findOne({ _id: id, role: developerRole });
  if (!user) return null;
  const password = generatePassword();
  user.password = password; // save(), not an update: the hook in User.js hashes it
  await user.save();
  return { user, password };
};

/** @returns {Promise<null | { user, listings: number }>} null when no such developer */
export const setDeveloperActive = (id, isActive) => setActive({ _id: id, role: developerRole }, isActive);
