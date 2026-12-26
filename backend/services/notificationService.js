// services/notificationService.js
//
// The only code that creates notifications: saved for the bell, then pushed to
// the person's browsers (docs/proposals/NOTIFICATIONS_PLAN.md).
//
// Texts may end up on a lock screen: no names, phone numbers or messages of
// enquirers, and no rejection reasons.
import Notification from '../models/Notification.js';
import { LISTING_STATUS, OWNER_MODEL } from '../constants/roles.js';
import logger from '../utils/logger.js';
import { safeErrorMeta } from '../utils/safeError.js';
import { pushToRecipients } from './pushService.js';

const LISTINGS_LINK = {
  [OWNER_MODEL.USER]: '/dashboard?tab=properties',
  [OWNER_MODEL.CUSTOMER]: '/customer-profile?tab=listings',
};

/**
 * Saves notifications: { recipientId, recipientModel, type, title, body, link }
 * plus, for audit, actorId (admin) and propertyIds.
 * Never throws: a failed notification must not fail the approval or enquiry
 * that caused it.
 */
export const notify = async (messages) => {
  try {
    // One bad message doesn't stop the others, but is still logged
    await Notification.insertMany(messages, { ordered: false, throwOnValidationError: true });
  } catch (err) {
    logger.error('Notification failed', safeErrorMeta(err));
    return;
  }
  // Not awaited: the approval or enquiry doesn't wait for Firebase
  pushToRecipients(messages).catch((err) => logger.error('Push failed', safeErrorMeta(err)));
};

const reviewText = (listings, status) => {
  const one = listings.length === 1;
  const what = one ? `"${listings[0].title}"` : `${listings.length} listings`;

  if (status === LISTING_STATUS.REJECTED) {
    return {
      type: 'listing_rejected',
      title: one ? 'Listing not approved' : 'Listings not approved',
      body: `${what} ${one ? 'was' : 'were'} not approved. Open your listings to see what to change.`,
    };
  }
  // Approved but kept hidden: the owner's account is suspended or deactivated.
  // That depends on the owner, so it's the same for all their listings here.
  const hidden = listings[0].status === LISTING_STATUS.SUSPENDED;
  return {
    type: 'listing_approved',
    title: one ? 'Listing approved' : 'Listings approved',
    body: hidden
      ? `${what} ${one ? 'was' : 'were'} approved, but will stay hidden until your account is active again.`
      : `${what} ${one ? 'is' : 'are'} now live.`,
  };
};

/**
 * One notification per owner, however many of their listings were reviewed.
 * listings: the reviewed listings as stored (_id, title, status, userId, ownerModel).
 */
export const notifyListingsReviewed = async (listings, status, adminId) => {
  const byOwner = new Map();
  for (const listing of listings) {
    // Listings saved before ownerModel existed are developer listings
    const recipientModel = listing.ownerModel ?? OWNER_MODEL.USER;
    const key = `${recipientModel}:${listing.userId}`;
    if (!byOwner.has(key)) byOwner.set(key, { recipientId: listing.userId, recipientModel, owned: [] });
    byOwner.get(key).owned.push(listing);
  }

  await notify(
    [...byOwner.values()].map(({ recipientId, recipientModel, owned }) => ({
      recipientId,
      recipientModel,
      link: LISTINGS_LINK[recipientModel],
      actorId: adminId,
      propertyIds: owned.map((listing) => listing._id),
      ...reviewText(owned, status),
    }))
  );
};

const AGENT_TEXT = {
  approve: {
    type: 'agent_approved',
    title: 'Agent account approved',
    body: 'Your agent account is approved. You can post listings now.',
  },
  reject: {
    type: 'agent_rejected',
    title: 'Agent application not approved',
    body: 'Your agent application was not approved. Open your profile to update your details and apply again.',
  },
  suspend: {
    type: 'agent_suspended',
    title: 'Agent account suspended',
    body: 'Your agent account is suspended and your listings are hidden. Please contact support.',
  },
};

export const notifyAgentReviewed = (customerId, action, adminId) =>
  notify([{
    recipientId: customerId,
    recipientModel: OWNER_MODEL.CUSTOMER,
    link: '/customer-profile',
    actorId: adminId,
    ...AGENT_TEXT[action],
  }]);

// Owners and agents only: developers don't receive enquiries.
export const notifyNewEnquiry = async ({ ownerId, ownerModel, title, propertyId }) => {
  if (ownerModel !== OWNER_MODEL.CUSTOMER) return;
  await notify([{
    recipientId: ownerId,
    recipientModel: ownerModel,
    type: 'new_enquiry',
    title: 'New enquiry',
    body: `Someone enquired about "${title}".`,
    link: '/customer-profile?tab=enquiries',
    propertyIds: propertyId ? [propertyId] : [],
  }]);
};
